import Decimal from "decimal.js";
import ExcelJS from "exceljs";
import type { MappingRule } from "@/types/database";
import type {
  ParsedBcaStatement,
  ParsedTransaction,
} from "@/lib/parsers/bca-parser";

type RuleInput = Pick<
  MappingRule,
  "keyword" | "account_classification" | "default_note" | "priority"
>;

function stripApostrophe(val: string): string {
  return val.trim().replace(/^'+/, "").trim();
}

function parseFlexibleNumber(raw: string | null | undefined): Decimal | null {
  if (!raw) return null;
  let s = stripApostrophe(raw).replace(/\s+/g, "");
  if (!s || s === "-") return null;

  // Remove currency prefixes
  s = s.replace(/^(IDR|RP\.?|USD)/i, "");

  // Handle both 1,234,567.89 and 1.234.567,89
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      // Indonesian format: 1.234.567,89
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // US/KlikBCA format: 1,234,567.89
      s = s.replace(/,/g, "");
    }
  } else if (hasComma && !hasDot) {
    // Check if comma is decimal separator (e.g. 150000,00) or thousands
    const parts = s.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      s = `${parts[0]}.${parts[1]}`;
    } else {
      s = s.replace(/,/g, "");
    }
  }

  // Keep only digits, dot, minus
  s = s.replace(/[^0-9.-]/g, "");
  if (!s || s === "-" || s === ".") return null;
  try {
    return new Decimal(s);
  } catch {
    return null;
  }
}

function parseFlexibleDate(raw: string): string | null {
  const s = stripApostrophe(raw);
  // YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${month}-${day}`;
  }
  return null;
}

function applyMappingRules(
  description: string,
  rules: RuleInput[]
): {
  account_classification: ParsedTransaction["account_classification"];
  note: string | null;
} {
  const upper = description.toUpperCase();
  const sorted = [...rules].sort((a, b) => b.priority - a.priority);
  for (const r of sorted) {
    if (r.keyword && upper.includes(r.keyword.toUpperCase())) {
      return {
        account_classification: r.account_classification,
        note: r.default_note ?? null,
      };
    }
  }
  return { account_classification: null, note: null };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function extractCellString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    const d = String(val.getDate()).padStart(2, "0");
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const y = val.getFullYear();
    return `${d}/${m}/${y}`;
  }
  if (typeof val === "object") {
    if ("result" in val && val.result !== undefined) {
      return extractCellString(val.result as ExcelJS.CellValue);
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("");
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text;
    }
  }
  return String(val);
}

async function extractRowsFromFile(
  buffer: Uint8Array,
  filename: string
): Promise<string[][]> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(buffer) as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new Error("File Excel tidak memiliki worksheet.");

    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        while (cells.length < colNumber - 1) cells.push("");
        cells.push(extractCellString(cell.value).trim());
      });
      // Trim trailing empties
      while (cells.length > 0 && !cells[cells.length - 1]) {
        cells.pop();
      }
      if (cells.length === 0) return;

      // Messy Excel where entire CSV line was pasted into column A
      if (cells.length === 1 && (cells[0].includes(",") || cells[0].includes(";"))) {
        const delim =
          cells[0].split(";").length > cells[0].split(",").length ? ";" : ",";
        rows.push(splitDelimitedLine(cells[0], delim).map((c) => c.trim()));
      } else {
        rows.push(cells);
      }
    });
    return rows;
  }

  // CSV / TXT
  let text = new TextDecoder("utf-8").decode(buffer);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  // Detect delimiter from lines (prefer comma for KlikBCA)
  const sample = lines.slice(0, 10).join("\n");
  const commaCount = (sample.match(/,/g) ?? []).length;
  const semiCount = (sample.match(/;/g) ?? []).length;
  const tabCount = (sample.match(/\t/g) ?? []).length;
  let delim = ",";
  if (tabCount > commaCount && tabCount > semiCount) delim = "\t";
  else if (semiCount > commaCount) delim = ";";

  return lines.map((line) =>
    splitDelimitedLine(line, delim).map((c) => c.trim())
  );
}

function tryParseKlikBcaRow(cells: string[]): {
  date: string;
  description: string;
  debit: Decimal | null;
  credit: Decimal | null;
  balance: Decimal | null;
} | null {
  if (cells.length < 4) return null;
  const date = parseFlexibleDate(cells[0]);
  if (!date) return null;

  // KlikBCA ends with: [..., Branch?, Amount, CR/DB, Balance]
  const last = cells[cells.length - 1];
  const secondLast = cells[cells.length - 2]?.toUpperCase();
  const thirdLast = cells[cells.length - 3];

  const isCrDb =
    secondLast === "CR" ||
    secondLast === "DB" ||
    secondLast === "K" ||
    secondLast === "D";

  if (!isCrDb) return null;

  const amount = parseFlexibleNumber(thirdLast);
  const balance = parseFlexibleNumber(last);
  if (!amount) return null;

  // Check if cell before amount is a branch code (e.g. '0000, '0231, 6750)
  let descEndIdx = cells.length - 3;
  if (descEndIdx > 1) {
    const possibleBranch = stripApostrophe(cells[descEndIdx - 1]);
    if (/^\d{3,5}$/.test(possibleBranch)) {
      descEndIdx -= 1;
    }
  }

  const description = cells
    .slice(1, descEndIdx)
    .join(", ")
    .replace(/\s{2,}/g, " ")
    .trim();

  const isCredit = secondLast === "CR" || secondLast === "K";
  return {
    date,
    description: description || "-",
    debit: isCredit ? null : amount,
    credit: isCredit ? amount : null,
    balance,
  };
}

export async function parseBankSpreadsheet(
  buffer: Uint8Array,
  filename: string,
  rules: RuleInput[]
): Promise<ParsedBcaStatement> {
  const rows = await extractRowsFromFile(buffer, filename);
  if (rows.length === 0) {
    throw new Error("File CSV/XLSX kosong atau tidak dapat dibaca.");
  }

  let accountNumber: string | null = null;
  let accountHolderName: string | null = null;
  let currency = "IDR";
  let openingBalanceMeta: Decimal | null = null;
  let closingBalanceMeta: Decimal | null = null;

  const rawTxs: Array<{
    date: string;
    description: string;
    debit: Decimal | null;
    credit: Decimal | null;
    balance: Decimal | null;
  }> = [];

  // Generic header mapping fallback
  let genericColMap: {
    date: number;
    desc: number;
    debit: number;
    credit: number;
    amount: number;
    type: number;
    balance: number;
  } | null = null;

  for (const cells of rows) {
    const firstLower = stripApostrophe(cells[0] ?? "").toLowerCase();

    // Parse metadata key-value rows (e.g. Account No.,=,'8721549500 or Name,=,ANGGIA CHRISANTI, S.PSI)
    if (firstLower.startsWith("account no")) {
      const val = cells
        .slice(1)
        .filter((c) => c !== "=")
        .join(" ");
      accountNumber = stripApostrophe(val) || null;
      continue;
    }
    if (firstLower === "name" || firstLower === "nama") {
      const afterEq =
        cells[1] === "=" ? cells.slice(2).join(", ") : cells.slice(1).join(", ");
      accountHolderName = stripApostrophe(afterEq) || null;
      continue;
    }
    if (firstLower === "currency" || firstLower === "mata uang") {
      const val = cells
        .slice(1)
        .filter((c) => c !== "=")
        .join(" ");
      currency = stripApostrophe(val) || "IDR";
      continue;
    }
    if (
      firstLower === "starting balance" ||
      firstLower === "saldo awal" ||
      firstLower === "opening balance"
    ) {
      const val = cells.slice(1).find((c) => c !== "=" && parseFlexibleNumber(c));
      openingBalanceMeta = parseFlexibleNumber(val);
      continue;
    }
    if (
      firstLower === "ending balance" ||
      firstLower === "saldo akhir" ||
      firstLower === "closing balance"
    ) {
      const val = cells.slice(1).find((c) => c !== "=" && parseFlexibleNumber(c));
      closingBalanceMeta = parseFlexibleNumber(val);
      continue;
    }
    if (
      firstLower === "credit" ||
      firstLower === "debet" ||
      firstLower === "debit"
    ) {
      // Footer summary row like Credit,=,2188697.13
      if (cells[1] === "=") continue;
    }

    // Try KlikBCA transaction row
    const klikTx = tryParseKlikBcaRow(cells);
    if (klikTx) {
      rawTxs.push(klikTx);
      continue;
    }

    // Detect generic table header row
    if (!genericColMap) {
      const lowerCells = cells.map((c) => c.toLowerCase());
      const dateIdx = lowerCells.findIndex((c) =>
        /^(date|tanggal|tgl)$/.test(c)
      );
      const descIdx = lowerCells.findIndex((c) =>
        /(description|keterangan|uraian|berita|remark)/.test(c)
      );
      if (dateIdx >= 0 && descIdx >= 0) {
        genericColMap = {
          date: dateIdx,
          desc: descIdx,
          debit: lowerCells.findIndex((c) => /(debit|debet|keluar)/.test(c)),
          credit: lowerCells.findIndex((c) => /(credit|kredit|masuk)/.test(c)),
          amount: lowerCells.findIndex((c) => /(amount|nominal|jumlah|nilai)/.test(c)),
          type: lowerCells.findIndex((c) => /(type|jenis|mutasi|db\/cr)/.test(c)),
          balance: lowerCells.findIndex((c) => /(balance|saldo)/.test(c)),
        };
        continue;
      }
    }

    // Parse generic table row if header was found
    if (genericColMap) {
      const date = parseFlexibleDate(cells[genericColMap.date] ?? "");
      if (!date) continue;
      const description =
        (cells[genericColMap.desc] ?? "").replace(/\s{2,}/g, " ").trim() || "-";
      const balance =
        genericColMap.balance >= 0
          ? parseFlexibleNumber(cells[genericColMap.balance])
          : null;

      let debit: Decimal | null = null;
      let credit: Decimal | null = null;

      if (genericColMap.debit >= 0 || genericColMap.credit >= 0) {
        debit =
          genericColMap.debit >= 0
            ? parseFlexibleNumber(cells[genericColMap.debit])
            : null;
        credit =
          genericColMap.credit >= 0
            ? parseFlexibleNumber(cells[genericColMap.credit])
            : null;
        if (debit && debit.isZero()) debit = null;
        if (credit && credit.isZero()) credit = null;
      } else if (genericColMap.amount >= 0) {
        const amt = parseFlexibleNumber(cells[genericColMap.amount]);
        const typeStr = (
          genericColMap.type >= 0 ? cells[genericColMap.type] ?? "" : ""
        ).toUpperCase();
        if (amt) {
          if (typeStr === "CR" || typeStr === "K" || typeStr.includes("MASUK")) {
            credit = amt.abs();
          } else if (
            typeStr === "DB" ||
            typeStr === "D" ||
            typeStr.includes("KELUAR")
          ) {
            debit = amt.abs();
          } else if (amt.isNegative()) {
            debit = amt.abs();
          } else {
            credit = amt;
          }
        }
      }

      if (debit || credit) {
        rawTxs.push({ date, description, debit, credit, balance });
      }
    }
  }

  if (rawTxs.length === 0) {
    throw new Error(
      "Tidak ditemukan baris transaksi mutasi yang valid di dalam file CSV/XLSX ini."
    );
  }

  // Infer opening balance if not present in metadata
  let opening = openingBalanceMeta;
  if (!opening && rawTxs[0].balance) {
    const first = rawTxs[0];
    opening = first.balance!
      .minus(first.credit ?? 0)
      .plus(first.debit ?? 0);
  }
  if (!opening) opening = new Decimal(0);

  let running = opening;
  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);

  const transactions: ParsedTransaction[] = rawTxs.map((tx, idx) => {
    if (tx.debit) {
      running = running.minus(tx.debit);
      totalDebit = totalDebit.plus(tx.debit);
    }
    if (tx.credit) {
      running = running.plus(tx.credit);
      totalCredit = totalCredit.plus(tx.credit);
    }
    const matched = applyMappingRules(tx.description, rules);
    return {
      row_number: idx + 1,
      transaction_date: tx.date,
      description: tx.description,
      debit: tx.debit ? tx.debit.toFixed(2) : null,
      credit: tx.credit ? tx.credit.toFixed(2) : null,
      running_balance: running.toFixed(2),
      pdf_balance: tx.balance ? tx.balance.toFixed(2) : null,
      account_classification: matched.account_classification,
      note: matched.note,
    };
  });

  const lastBalanceFromRows =
    rawTxs[rawTxs.length - 1].balance ?? null;
  const closingRef = closingBalanceMeta ?? lastBalanceFromRows;
  const diff = closingRef ? running.minus(closingRef).abs() : new Decimal(0);
  const isBalanced = closingRef ? diff.lte(0.01) : true;

  const firstDateMatch = /^(\d{4})-(\d{2})-\d{2}$/.exec(rawTxs[0].date);
  const periodYear = firstDateMatch ? Number(firstDateMatch[1]) : null;
  const periodMonth = firstDateMatch ? Number(firstDateMatch[2]) : null;

  return {
    account_number: accountNumber,
    account_holder_name: accountHolderName,
    period_month: periodMonth,
    period_year: periodYear,
    currency,
    opening_balance: opening.toFixed(2),
    closing_balance_pdf: closingRef ? closingRef.toFixed(2) : null,
    closing_balance_calculated: running.toFixed(2),
    is_balanced: isBalanced,
    reconciliation_diff: diff.toFixed(2),
    total_debit: totalDebit.toFixed(2),
    total_credit: totalCredit.toFixed(2),
    transactions,
  };
}
