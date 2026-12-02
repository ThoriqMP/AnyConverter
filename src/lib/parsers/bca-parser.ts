import Decimal from "decimal.js";
import type { AccountClassification, MappingRule } from "@/types/database";

export interface PdfTextToken {
  str: string;
  x: number;
  y: number;
  width: number;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  width: number;
  height: number;
  tokens: PdfTextToken[];
}

export interface ParsedTransaction {
  row_number: number;
  transaction_date: string; // YYYY-MM-DD
  description: string;
  debit: string | null; // Fixed 2 decimal string, e.g. "100000000.00"
  credit: string | null;
  running_balance: string; // Calculated via Decimal.js
  pdf_balance: string | null; // Raw balance printed on PDF row if present
  account_classification: AccountClassification | null;
  note: string | null;
}

export interface ParsedBcaStatement {
  account_number: string | null;
  account_holder_name: string | null;
  period_month: number | null;
  period_year: number | null;
  currency: string;
  opening_balance: string;
  closing_balance_pdf: string | null;
  closing_balance_calculated: string;
  is_balanced: boolean;
  reconciliation_diff: string;
  total_debit: string;
  total_credit: string;
  transactions: ParsedTransaction[];
}

interface VisualLine {
  y: number;
  tokens: PdfTextToken[];
  text: string;
}

interface ColumnLayout {
  dateMaxX: number;
  descMinX: number;
  cbgMinX: number;
  mutasiMinX: number;
  saldoMinX: number;
}

const MONTH_MAP: Record<string, number> = {
  JANUARI: 1,
  JANUARY: 1,
  JAN: 1,
  FEBRUARI: 2,
  FEBRUARY: 2,
  FEB: 2,
  MARET: 3,
  MARCH: 3,
  MAR: 3,
  APRIL: 4,
  APR: 4,
  MEI: 5,
  MAY: 5,
  JUNI: 6,
  JUNE: 6,
  JUN: 6,
  JULI: 7,
  JULY: 7,
  JUL: 7,
  AGUSTUS: 8,
  AUGUST: 8,
  AGT: 8,
  AGU: 8,
  AUG: 8,
  SEPTEMBER: 9,
  SEP: 9,
  OKTOBER: 10,
  OCTOBER: 10,
  OKT: 10,
  OCT: 10,
  NOVEMBER: 11,
  NOPEMBER: 11,
  NOV: 11,
  DESEMBER: 12,
  DECEMBER: 12,
  DES: 12,
  DEC: 12,
};

const AMOUNT_REGEX = /(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+\.\d{2})/;
const DATE_PREFIX_REGEX = /^(\d{2})\/(\d{2})$/;

const FOOTER_NOISE_PATTERNS: RegExp[] = [
  /^BERSAMBUNG\s+KE\s+HALAMAN/i,
  /^SALDO\s+AWAL\s*:/i,
  /^MUTASI\s+CR\s*:/i,
  /^MUTASI\s+DB\s*:/i,
  /^SALDO\s+AKHIR\s*:/i,
  /^APABILA\s+NASABAH/i,
  /^BCA\s+BERHAK/i,
  /^CATATAN\s*:/i,
  /^REKENING\s+(GIRO|TAHAPAN)/i,
  /^LAPORAN\s+MUTASI/i,
  /^HALAMAN\s*:/i,
];

/**
 * Extracts positioned text tokens from every page of a PDF buffer using pdfjs-dist (Node.js legacy build).
 */
export async function extractPdfPages(
  pdfBuffer: Uint8Array | Buffer
): Promise<ExtractedPdfPage[]> {
  // Pre-load pdf.worker.mjs into globalThis.pdfjsWorker so pdfjs-dist works in
  // Vercel Serverless Functions without dynamic worker file resolution failures.
  const workerMod = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const data =
    pdfBuffer instanceof Uint8Array
      ? new Uint8Array(pdfBuffer)
      : new Uint8Array(pdfBuffer);

  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
  });

  const pdfDoc = await loadingTask.promise;
  const pages: ExtractedPdfPage[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const textContent = await page.getTextContent();

      const tokens: PdfTextToken[] = [];
      for (const item of textContent.items) {
        if (!("str" in item)) continue;
        const text = item.str.replace(/\u00A0/g, " ").trim();
        if (!text) continue;
        const transform = item.transform as number[];
        tokens.push({
          str: text,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: item.width ?? 0,
        });
      }

      pages.push({
        pageNumber: pageNum,
        width: viewport.width,
        height: viewport.height,
        tokens,
      });
    }
  } finally {
    await pdfDoc.destroy();
  }

  return pages;
}

/**
 * Groups positioned PDF text tokens into visual lines sorted top-to-bottom (descending Y),
 * and left-to-right (ascending X) within each line.
 */
function groupTokensIntoLines(
  tokens: PdfTextToken[],
  yTolerance = 2.5
): VisualLine[] {
  const sorted = [...tokens].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTolerance) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const lines: VisualLine[] = [];
  for (const token of sorted) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine.y - token.y) <= yTolerance) {
      lastLine.tokens.push(token);
    } else {
      lines.push({
        y: token.y,
        tokens: [token],
        text: "",
      });
    }
  }

  for (const line of lines) {
    line.tokens.sort((a, b) => a.x - b.x);
    line.text = line.tokens.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim();
  }

  return lines;
}

/**
 * Parses a BCA formatted number like "2,545,780,154.07" into a Decimal.
 */
function parseBcaAmount(raw: string): Decimal | null {
  const match = AMOUNT_REGEX.exec(raw);
  if (!match) return null;
  const cleaned = match[1].replace(/,/g, "");
  try {
    return new Decimal(cleaned);
  } catch {
    return null;
  }
}

/**
 * Resolves DD/MM against the statement period (month/year), handling Dec/Jan year rollover.
 */
function resolveTransactionDate(
  dayStr: string,
  monthStr: string,
  periodMonth: number | null,
  periodYear: number | null
): string {
  const day = Number(dayStr);
  const month = Number(monthStr);
  let year = periodYear ?? new Date().getFullYear();

  if (periodMonth === 1 && month === 12) {
    year -= 1;
  } else if (periodMonth === 12 && month === 1) {
    year += 1;
  }

  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Extracts statement metadata (account number, account holder, period, currency) from page 1 header lines.
 */
function extractHeaderMetadata(
  firstPageLines: VisualLine[],
  pageWidth: number
): {
  account_number: string | null;
  account_holder_name: string | null;
  period_month: number | null;
  period_year: number | null;
  currency: string;
} {
  let accountNumber: string | null = null;
  let accountHolderName: string | null = null;
  let periodMonth: number | null = null;
  let periodYear: number | null = null;
  let currency = "IDR";

  const midX = pageWidth * 0.48;
  const leftHeaderCandidates: string[] = [];

  for (const line of firstPageLines) {
    const upper = line.text.toUpperCase();

    // Stop scanning header once we reach the CATATAN box or table header
    if (
      upper.startsWith("CATATAN") ||
      (upper.includes("TANGGAL") && upper.includes("KETERANGAN") && upper.includes("MUTASI"))
    ) {
      break;
    }

    // Account number
    const acctMatch = /NO\.?\s*REKENING\s*[:\s]+([0-9\-\s]{6,20})/i.exec(line.text);
    if (acctMatch && !accountNumber) {
      accountNumber = acctMatch[1].replace(/\s+/g, "").trim();
    }

    // Period (e.g. "PERIODE : NOVEMBER 2026" or "PERIODE : NOV 2026")
    const periodMatch = /PERIODE\s*[:\s]+([A-Z]+)\s+(\d{4})/i.exec(line.text);
    if (periodMatch && !periodMonth) {
      const mKey = periodMatch[1].toUpperCase();
      periodMonth = MONTH_MAP[mKey] ?? null;
      periodYear = Number(periodMatch[2]);
    }

    // Currency
    const currMatch = /MATA\s+UANG\s*[:\s]+([A-Z]{3})/i.exec(line.text);
    if (currMatch) {
      currency = currMatch[1].toUpperCase();
    }

    // Collect left-side tokens (Account holder info box sits on the left half)
    const leftText = line.tokens
      .filter((t) => t.x < midX)
      .map((t) => t.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    const compactLeft = leftText.replace(/\s+/g, "").toUpperCase();

    if (
      leftText &&
      compactLeft !== "BCA" &&
      !compactLeft.includes("REKENINGGIRO") &&
      !compactLeft.includes("REKENINGTAHAPAN") &&
      !compactLeft.startsWith("KCU") &&
      !compactLeft.startsWith("KCP") &&
      !compactLeft.startsWith("CABANG") &&
      !compactLeft.startsWith("GRUPBCA") &&
      !compactLeft.startsWith("NOREKENING") &&
      !compactLeft.startsWith("NO.REKENING") &&
      !compactLeft.startsWith("HALAMAN") &&
      !compactLeft.startsWith("PERIODE") &&
      !compactLeft.startsWith("MATAUANG")
    ) {
      leftHeaderCandidates.push(leftText);
    }
  }

  if (leftHeaderCandidates.length > 0) {
    accountHolderName = leftHeaderCandidates[0];
  }

  return {
    account_number: accountNumber,
    account_holder_name: accountHolderName,
    period_month: periodMonth,
    period_year: periodYear,
    currency,
  };
}

/**
 * Finds the table header row ("TANGGAL | KETERANGAN | CBG | MUTASI | SALDO") and computes column X boundaries.
 */
function detectTableHeader(
  lines: VisualLine[],
  pageWidth: number
): { headerIndex: number; layout: ColumnLayout } | null {
  for (let i = 0; i < lines.length; i++) {
    const upper = lines[i].text.toUpperCase();
    if (
      upper.includes("TANGGAL") &&
      upper.includes("KETERANGAN") &&
      upper.includes("MUTASI") &&
      upper.includes("SALDO")
    ) {
      const tokens = lines[i].tokens;
      const tgl = tokens.find((t) => /TANGGAL/i.test(t.str));
      const ket = tokens.find((t) => /KETERANGAN/i.test(t.str));
      const cbg = tokens.find((t) => /^CBG$/i.test(t.str));
      const mut = tokens.find((t) => /MUTASI/i.test(t.str));
      const sal = tokens.find((t) => /SALDO/i.test(t.str));

      const dateMaxX = tgl
        ? tgl.x + Math.max(tgl.width, 35) + 12
        : pageWidth * 0.14;
      const cbgMinX = cbg ? cbg.x - 16 : pageWidth * 0.49;
      // Right-aligned MUTASI and SALDO columns extend to the left of their centered header labels
      const mutasiMinX = mut
        ? Math.min(mut.x - 55, cbg ? cbg.x + 28 : pageWidth * 0.56)
        : pageWidth * 0.57;
      const saldoMinX = sal
        ? sal.x - 55
        : mut
          ? mut.x + 85
          : pageWidth * 0.78;
      const descMinX = ket ? Math.min(ket.x, dateMaxX) : dateMaxX;

      return {
        headerIndex: i,
        layout: {
          dateMaxX,
          descMinX,
          cbgMinX,
          mutasiMinX,
          saldoMinX,
        },
      };
    }
  }
  return null;
}

/**
 * Matches a transaction description against workspace mapping rules (highest priority first).
 */
export function applyAutoClassification(
  description: string,
  rules: Pick<
    MappingRule,
    "keyword" | "account_classification" | "default_note" | "priority"
  >[]
): {
  account_classification: AccountClassification | null;
  note: string | null;
} {
  if (!rules.length) {
    return { account_classification: null, note: null };
  }

  const ordered = [...rules].sort((a, b) => b.priority - a.priority);
  const haystack = description.toUpperCase();

  for (const rule of ordered) {
    const needle = rule.keyword.trim().toUpperCase();
    if (!needle) continue;
    if (haystack.includes(needle)) {
      return {
        account_classification: rule.account_classification,
        note: rule.default_note ?? null,
      };
    }
  }

  return { account_classification: null, note: null };
}

/**
 * Pure BCA e-Statement parser operating on extracted PDF pages.
 * Handles multi-page statements, multi-line description merging, DB/CR separation,
 * Decimal.js running balance calculation, reconciliation, and auto-classification.
 */
export function parseBcaPages(
  pages: ExtractedPdfPage[],
  mappingRules: Pick<
    MappingRule,
    "keyword" | "account_classification" | "default_note" | "priority"
  >[] = []
): ParsedBcaStatement {
  if (pages.length === 0) {
    throw new Error("PDF tidak memiliki halaman yang dapat dibaca.");
  }

  const firstPageLines = groupTokensIntoLines(pages[0].tokens);
  const metadata = extractHeaderMetadata(firstPageLines, pages[0].width);

  let openingBalance: Decimal | null = null;
  let closingBalancePdf: Decimal | null = null;
  let lastRowPdfBalance: Decimal | null = null;

  interface RawTx {
    dateStr: string;
    descParts: string[];
    debit: Decimal | null;
    credit: Decimal | null;
    pdfBalance: Decimal | null;
  }

  const rawTransactions: RawTx[] = [];
  let currentTx: RawTx | null = null;

  for (const page of pages) {
    const lines = groupTokensIntoLines(page.tokens);
    const headerInfo = detectTableHeader(lines, page.width);

    if (!headerInfo) {
      // Check if summary SALDO AKHIR appears on a page without a table header
      for (const line of lines) {
        const closingMatch = /SALDO\s+AKHIR\s*[:\s]+([\d,]+\.\d{2})/i.exec(line.text);
        if (closingMatch) {
          closingBalancePdf = parseBcaAmount(closingMatch[1]);
        }
      }
      continue;
    }

    const { headerIndex, layout } = headerInfo;

    for (let i = headerIndex + 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line.text) continue;

      // Detect summary lines at end of statement (e.g. "SALDO AKHIR : 3,024,327,694.07")
      const closingMatch = /SALDO\s+AKHIR\s*[:\s]+([\d,]+\.\d{2})/i.exec(line.text);
      if (closingMatch) {
        closingBalancePdf = parseBcaAmount(closingMatch[1]);
        currentTx = null;
        continue;
      }

      // Skip page footers / summary noise
      if (FOOTER_NOISE_PATTERNS.some((pattern) => pattern.test(line.text))) {
        currentTx = null;
        continue;
      }

      // Partition tokens by column X coordinates
      const dateTokens: PdfTextToken[] = [];
      const descTokens: PdfTextToken[] = [];
      const mutasiTokens: PdfTextToken[] = [];
      const saldoTokens: PdfTextToken[] = [];

      for (const token of line.tokens) {
        if (token.x < layout.dateMaxX) {
          dateTokens.push(token);
        } else if (token.x < layout.cbgMinX) {
          descTokens.push(token);
        } else if (token.x < layout.mutasiMinX) {
          // CBG column (4-digit branch code, e.g., 0421) — ignored in accounting description
          // unless it is non-branch text overflowing from KETERANGAN
          if (!/^\d{3,4}$/.test(token.str)) {
            descTokens.push(token);
          }
        } else if (token.x < layout.saldoMinX) {
          mutasiTokens.push(token);
        } else {
          saldoTokens.push(token);
        }
      }

      const dateText = dateTokens.map((t) => t.str).join("").trim();
      const descText = descTokens.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim();
      const mutasiText = mutasiTokens.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim();
      const saldoText = saldoTokens.map((t) => t.str).join(" ").replace(/\s+/g, " ").trim();

      // Detect SALDO AWAL row inside the transaction table
      if (/^SALDO\s+AWAL$/i.test(descText) || /\bSALDO\s+AWAL\b/i.test(descText)) {
        const parsedOpening = parseBcaAmount(saldoText) ?? parseBcaAmount(line.text);
        if (parsedOpening && openingBalance === null) {
          openingBalance = parsedOpening;
        }
        currentTx = null;
        continue;
      }

      const dateMatch = DATE_PREFIX_REGEX.exec(dateText);

      if (dateMatch) {
        // Start of a new transaction row
        const isoDate = resolveTransactionDate(
          dateMatch[1],
          dateMatch[2],
          metadata.period_month,
          metadata.period_year
        );

        let debit: Decimal | null = null;
        let credit: Decimal | null = null;

        if (mutasiText) {
          const amount = parseBcaAmount(mutasiText);
          if (amount) {
            const isDebit = /\bDB\b/i.test(mutasiText);
            if (isDebit) {
              debit = amount;
            } else {
              credit = amount;
            }
          }
        }

        const pdfBalance = saldoText ? parseBcaAmount(saldoText) : null;
        if (pdfBalance) {
          lastRowPdfBalance = pdfBalance;
        }

        currentTx = {
          dateStr: isoDate,
          descParts: descText ? [descText] : [],
          debit,
          credit,
          pdfBalance,
        };
        rawTransactions.push(currentTx);
      } else if (currentTx) {
        // Continuation line belonging to the current transaction
        if (descText) {
          currentTx.descParts.push(descText);
        }
        // Handle edge case where mutasi or saldo was placed on a continuation line
        if (!currentTx.debit && !currentTx.credit && mutasiText) {
          const amount = parseBcaAmount(mutasiText);
          if (amount) {
            if (/\bDB\b/i.test(mutasiText)) {
              currentTx.debit = amount;
            } else {
              currentTx.credit = amount;
            }
          }
        }
        if (!currentTx.pdfBalance && saldoText) {
          const pdfBal = parseBcaAmount(saldoText);
          if (pdfBal) {
            currentTx.pdfBalance = pdfBal;
            lastRowPdfBalance = pdfBal;
          }
        }
      }
    }
  }

  if (openingBalance === null) {
    throw new Error(
      "Baris 'SALDO AWAL' tidak ditemukan pada PDF. Pastikan file adalah e-Statement Rekening Giro/Tahapan BCA resmi."
    );
  }

  // Compute running balances & auto-classification using Decimal.js
  let running = openingBalance;
  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);
  let allRowBalancesMatch = true;

  const transactions: ParsedTransaction[] = rawTransactions.map((tx, idx) => {
    const debitDec = tx.debit ?? new Decimal(0);
    const creditDec = tx.credit ?? new Decimal(0);

    totalDebit = totalDebit.plus(debitDec);
    totalCredit = totalCredit.plus(creditDec);
    running = running.minus(debitDec).plus(creditDec);

    if (tx.pdfBalance && !running.equals(tx.pdfBalance)) {
      allRowBalancesMatch = false;
    }

    const mergedDescription = tx.descParts
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    const classified = applyAutoClassification(mergedDescription, mappingRules);

    return {
      row_number: idx + 1,
      transaction_date: tx.dateStr,
      description: mergedDescription,
      debit: tx.debit ? tx.debit.toFixed(2) : null,
      credit: tx.credit ? tx.credit.toFixed(2) : null,
      running_balance: running.toFixed(2),
      pdf_balance: tx.pdfBalance ? tx.pdfBalance.toFixed(2) : null,
      account_classification: classified.account_classification,
      note: classified.note,
    };
  });

  const referenceClosing = closingBalancePdf ?? lastRowPdfBalance;
  const diff = referenceClosing
    ? running.minus(referenceClosing)
    : new Decimal(0);
  const isBalanced =
    allRowBalancesMatch && (referenceClosing ? diff.isZero() : true);

  return {
    account_number: metadata.account_number,
    account_holder_name: metadata.account_holder_name,
    period_month: metadata.period_month,
    period_year: metadata.period_year,
    currency: metadata.currency,
    opening_balance: openingBalance.toFixed(2),
    closing_balance_pdf: referenceClosing ? referenceClosing.toFixed(2) : null,
    closing_balance_calculated: running.toFixed(2),
    is_balanced: isBalanced,
    reconciliation_diff: diff.toFixed(2),
    total_debit: totalDebit.toFixed(2),
    total_credit: totalCredit.toFixed(2),
    transactions,
  };
}

/**
 * Convenience entrypoint: parses a raw PDF Buffer into a structured BCA statement.
 */
export async function parseBcaStatementPdf(
  pdfBuffer: Uint8Array | Buffer,
  mappingRules: Pick<
    MappingRule,
    "keyword" | "account_classification" | "default_note" | "priority"
  >[] = []
): Promise<ParsedBcaStatement> {
  const pages = await extractPdfPages(pdfBuffer);
  return parseBcaPages(pages, mappingRules);
}
