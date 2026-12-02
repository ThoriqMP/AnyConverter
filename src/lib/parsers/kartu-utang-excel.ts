import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import type {
  DebtDocumentType,
  DebtTaxType,
  DebtTransaction,
  DebtVendor,
} from "@/types/database";
import { computeDebtTransactionFields } from "@/lib/kartu-utang/analytics";

export interface ParsedExcelVendor
  extends Omit<DebtVendor, "id" | "branch_id" | "created_at" | "updated_at"> {}

export interface ParsedExcelTransaction {
  vendorIndex: number;
  tx: Omit<
    DebtTransaction,
    "id" | "branch_id" | "vendor_id" | "created_at" | "updated_at"
  >;
}

export interface ParsedKartuUtangWorkbook {
  vendors: ParsedExcelVendor[];
  transactions: ParsedExcelTransaction[];
  skippedSheets: string[];
}

function getCellPrimitive(cell: ExcelJS.Cell): unknown {
  const v = cell.value;
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in v && v.result !== undefined) {
      return v.result;
    }
    if ("richText" in v && Array.isArray(v.richText)) {
      return v.richText.map((t) => t.text).join("");
    }
    if ("text" in v && typeof v.text === "string") {
      return v.text;
    }
    return null;
  }
  return v;
}

function asCleanString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).trim().replace(/\s+/g, " ");
}

function asIsoDate(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const d = String(val.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "number" && val > 20000 && val < 80000) {
    // Excel serial date
    const epoch = Date.UTC(1899, 11, 30);
    const dt = new Date(epoch + val * 86400000);
    return dt.toISOString().slice(0, 10);
  }
  const str = asCleanString(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  // DD-MM-YY or DD/MM/YYYY
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const mon = dmy[2].padStart(2, "0");
    let yr = dmy[3];
    if (yr.length === 2) yr = Number(yr) >= 70 ? `19${yr}` : `20${yr}`;
    return `${yr}-${mon}-${day}`;
  }
  return null;
}

function asNumberString(val: unknown): string {
  if (val === null || val === undefined || val === "") return "0";
  if (typeof val === "number") {
    return Number.isFinite(val) ? new Decimal(val).toFixed(2) : "0";
  }
  const cleaned = asCleanString(val).replace(/[^\d.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return "0";
  try {
    return new Decimal(cleaned).toFixed(2);
  } catch {
    return "0";
  }
}

function inferCategory(vendorName: string, products: string[]): string {
  const hay = `${vendorName} ${products.slice(0, 10).join(" ")}`.toUpperCase();
  if (
    /GAS|SAMATOR|AIR PRODUCT|LIQUIDE|CRYOGENIC|LPG|PROPANE|NITROGEN|N2|SF6|OXYGEN|INDOGAS|ULTRA GAS/.test(
      hay
    )
  ) {
    return "Gas & Cryogenic";
  }
  if (
    /LOGISTIC|EXPEDISI|TRUCK|TANTO|COURIER|SAPX|HANDLING|SHIPPING|CONTAINER|FREIGHT|KIRIM/.test(
      hay
    )
  ) {
    return "Logistik & Ekspedisi";
  }
  if (/HINO|ASTRA|AUTOMOBIL|BANINDO|OTTO|TANGKI|KIR|SPAREPART|BAN/.test(hay)) {
    return "Otomotif & Armada";
  }
  if (/SEWA|RENTAL|FORKLIFT|CRANE|JASA|SURVEY|INSPEKSI|SIAPTEK/.test(hay)) {
    return "Jasa & Sewa Alat";
  }
  if (/BAJA|METAL|HARDWARE|KAWAN LAMA|PERLIT|TEKNIK/.test(hay)) {
    return "Material & Teknik";
  }
  return "Umum";
}

interface ColumnMap {
  headerRow: number;
  rowNo?: number;
  invoiceNo?: number;
  invoiceDate?: number;
  invoiceDate2?: number;
  qty?: number;
  unit?: number;
  product?: number;
  unitPrice?: number;
  amount?: number;
  ppn?: number;
  pph?: number;
  pphLabel?: string;
  otherFee?: number;
  bankAdmin?: number;
  total?: number;
  payDate?: number;
  payAmount?: number;
  saldo?: number;
  arrivalDate?: number;
  dueDate?: number;
  shiftTo?: number;
  notes?: number;
}

function detectColumns(ws: ExcelJS.Worksheet): ColumnMap | null {
  let subHeaderRow = -1;
  let parentHeaderRow = -1;

  for (let r = 1; r <= Math.min(12, ws.rowCount); r++) {
    const row = ws.getRow(r);
    const texts: string[] = [];
    for (let c = 1; c <= Math.min(25, ws.columnCount); c++) {
      texts.push(asCleanString(getCellPrimitive(row.getCell(c))).toUpperCase());
    }
    const joined = texts.join(" | ");
    if (
      (joined.includes("PRODUK") ||
        joined.includes("UNIT PRICE") ||
        joined.includes("LPG / PROPANE") ||
        joined.includes("JUMLAH")) &&
      (joined.includes("TANGGAL") || joined.includes("INVOICE"))
    ) {
      subHeaderRow = r;
      if (r > 1) parentHeaderRow = r - 1;
      break;
    }
  }

  if (subHeaderRow === -1) return null;

  const map: ColumnMap = { headerRow: subHeaderRow };
  const sub = ws.getRow(subHeaderRow);
  const parent = parentHeaderRow > 0 ? ws.getRow(parentHeaderRow) : null;

  for (let c = 1; c <= Math.min(25, ws.columnCount); c++) {
    const s = asCleanString(getCellPrimitive(sub.getCell(c))).toUpperCase();
    const p = parent
      ? asCleanString(getCellPrimitive(parent.getCell(c))).toUpperCase()
      : "";

    if (!s && !p) continue;

    if (s === "NO." && p === "NO." && !map.rowNo) {
      map.rowNo = c;
    } else if (
      (s === "NO." || s === "NO INVOICE") &&
      (p.includes("INVOICE") || map.rowNo || c >= 2)
    ) {
      if (!map.invoiceNo) map.invoiceNo = c;
    } else if (s === "TANGGAL" && p.includes("INVOICE")) {
      if (!map.invoiceDate) map.invoiceDate = c;
      else if (!map.invoiceDate2) map.invoiceDate2 = c;
    } else if (s === "TANGGAL" && p.includes("PEMBAYARAN")) {
      map.payDate = c;
    } else if (s === "QTY" || (s === "JUMLAH" && p.includes("NAMA BARANG"))) {
      map.qty = c;
    } else if (s === "SAT") {
      map.unit = c;
    } else if (
      s.includes("PRODUK") ||
      s.includes("LPG") ||
      (p.includes("NAMA BARANG") && !map.qty && s !== "QTY")
    ) {
      map.product = c;
    } else if (s.includes("UNIT PRICE") || (s === "SAT" && p.includes("HARGA"))) {
      map.unitPrice = c;
    } else if (s === "AMOUNT") {
      map.amount = c;
    } else if (s.includes("PPN")) {
      map.ppn = c;
    } else if (s.includes("PPH")) {
      map.pph = c;
      map.pphLabel = s;
    } else if (s.includes("LAINNYA")) {
      map.otherFee = c;
    } else if (s.includes("ADMIN BANK")) {
      map.bankAdmin = c;
    } else if (
      s === "TOTAL" ||
      (s === "TAGIHAN" && p.includes("JUMLAH")) ||
      s === "JUMLAH TAGIHAN"
    ) {
      map.total = c;
    } else if (s === "JUMLAH" && p.includes("PEMBAYARAN")) {
      map.payAmount = c;
    } else if (s.includes("SALDO") || s === "HUTANG") {
      map.saldo = c;
    } else if (s.includes("TGL TIBA")) {
      map.arrivalDate = c;
    } else if (s.includes("JATUH TEMPO") || s.includes("JADWAL PEMBAYARAN")) {
      map.dueDate = c;
    } else if (s === "TO" || p.includes("SHIFT")) {
      map.shiftTo = c;
    } else if (s === "KET" || s.includes("KETERANGAN")) {
      map.notes = c;
    }
  }

  // Require at least product or total or invoiceNo
  if (!map.product && !map.total && !map.invoiceNo) return null;
  return map;
}

/**
 * Parses an Excel workbook (such as `Kartu Utang PT SAS update November 2026.xlsx`)
 * into normalized vendors and transactions.
 */
export async function parseKartuUtangWorkbook(
  buffer: Buffer | ArrayBuffer
): Promise<ParsedKartuUtangWorkbook> {
  const wb = new ExcelJS.Workbook();
  const nodeBuf = Buffer.isBuffer(buffer)
    ? buffer
    : Buffer.from(new Uint8Array(buffer));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await wb.xlsx.load(nodeBuf as any);

  const vendors: ParsedExcelVendor[] = [];
  const transactions: ParsedExcelTransaction[] = [];
  const skippedSheets: string[] = [];

  for (const ws of wb.worksheets) {
    const upperName = ws.name.toUpperCase().trim();
    if (
      upperName.startsWith("LIST UTANG") ||
      upperName.startsWith("SHEET") ||
      ws.rowCount < 5
    ) {
      skippedSheets.push(ws.name);
      continue;
    }

    const colMap = detectColumns(ws);
    if (!colMap) {
      skippedSheets.push(ws.name);
      continue;
    }

    // Extract vendor metadata from top rows (1..6)
    let vendorName = ws.name.trim();
    let address: string | null = null;
    let phone: string | null = null;
    let taxType: DebtTaxType = upperName.includes("NON PPN") ? "NON_PPN" : "PPN";

    for (let r = 1; r <= Math.min(6, colMap.headerRow - 1); r++) {
      const row = ws.getRow(r);
      const rowTexts: string[] = [];
      for (let c = 1; c <= Math.min(15, ws.columnCount); c++) {
        const txt = asCleanString(getCellPrimitive(row.getCell(c)));
        if (txt) rowTexts.push(txt);
      }
      const line = rowTexts.join(" ");
      if (/NON\s*PPN/i.test(line)) taxType = "NON_PPN";
      else if (/KARTU\s*HUTANG\s*PPN/i.test(line)) taxType = "PPN";

      const label = rowTexts[0]?.toUpperCase() ?? "";
      if (label.includes("NAMA KONSUMEN") || label.includes("PELANGGAN")) {
        const val = rowTexts.find(
          (t, i) => i > 0 && t !== ":" && !t.startsWith(":")
        );
        if (val) vendorName = val;
      } else if (label.includes("ALAMAT")) {
        const val = rowTexts.find(
          (t, i) => i > 0 && t !== ":" && !t.startsWith(":")
        );
        if (val) address = val;
      } else if (label.includes("NO. TLP") || label.includes("TLP")) {
        const val = rowTexts.find(
          (t, i) => i > 0 && t !== ":" && !t.startsWith(":")
        );
        if (val) phone = val;
      }
    }

    const vendorIndex = vendors.length;
    const productSamples: string[] = [];
    const vendorTxs: ParsedExcelTransaction[] = [];

    for (let r = colMap.headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const invoiceNo = colMap.invoiceNo
        ? asCleanString(getCellPrimitive(row.getCell(colMap.invoiceNo)))
        : "";
      const productName = colMap.product
        ? asCleanString(getCellPrimitive(row.getCell(colMap.product)))
        : "";
      const invoiceDate = colMap.invoiceDate
        ? asIsoDate(getCellPrimitive(row.getCell(colMap.invoiceDate)))
        : null;
      const totalRaw = colMap.total
        ? asNumberString(getCellPrimitive(row.getCell(colMap.total)))
        : "0";
      const amountRaw = colMap.amount
        ? asNumberString(getCellPrimitive(row.getCell(colMap.amount)))
        : "0";
      const unitPriceRaw = colMap.unitPrice
        ? asNumberString(getCellPrimitive(row.getCell(colMap.unitPrice)))
        : "0";

      // Skip empty separator rows or month header rows (e.g. "2024-10-01" in col B only)
      const hasMonetary =
        new Decimal(totalRaw).gt(0) ||
        new Decimal(amountRaw).gt(0) ||
        new Decimal(unitPriceRaw).gt(0);
      if (!productName && !invoiceNo && !hasMonetary) {
        continue;
      }
      // Skip total/summary rows
      if (/^(TOTAL|GRAND TOTAL|SUBTOTAL|JUMLAH)$/i.test(productName || invoiceNo)) {
        continue;
      }

      if (productName) productSamples.push(productName);

      const qtyRaw = colMap.qty
        ? asNumberString(getCellPrimitive(row.getCell(colMap.qty)))
        : "1";
      const ppnRaw = colMap.ppn
        ? asNumberString(getCellPrimitive(row.getCell(colMap.ppn)))
        : "0";
      const pphRaw = colMap.pph
        ? asNumberString(getCellPrimitive(row.getCell(colMap.pph)))
        : "0";
      const otherRaw = colMap.otherFee
        ? asNumberString(getCellPrimitive(row.getCell(colMap.otherFee)))
        : "0";
      const adminRaw = colMap.bankAdmin
        ? asNumberString(getCellPrimitive(row.getCell(colMap.bankAdmin)))
        : "0";
      const payDate = colMap.payDate
        ? asIsoDate(getCellPrimitive(row.getCell(colMap.payDate)))
        : null;
      const payAmountRaw = colMap.payAmount
        ? asNumberString(getCellPrimitive(row.getCell(colMap.payAmount)))
        : "0";
      const arrivalDate = colMap.arrivalDate
        ? asIsoDate(getCellPrimitive(row.getCell(colMap.arrivalDate)))
        : null;
      const dueDate = colMap.dueDate
        ? asIsoDate(getCellPrimitive(row.getCell(colMap.dueDate)))
        : null;

      const computed = computeDebtTransactionFields({
        qty: qtyRaw,
        unit_price: unitPriceRaw,
        amount: amountRaw,
        ppn_rate: taxType === "PPN" ? 11 : 0,
        ppn_amount: colMap.ppn ? ppnRaw : undefined,
        pph_amount: pphRaw,
        other_fee: otherRaw,
        bank_admin_fee: adminRaw,
        total_amount: new Decimal(totalRaw).gt(0) ? totalRaw : undefined,
        payment_amount: payAmountRaw,
        due_date: dueDate,
      });

      // Only add if there is meaningful invoice/product/amount data
      if (new Decimal(computed.total_amount).eq(0) && !invoiceNo && !productName) {
        continue;
      }

      const rowNoRaw = colMap.rowNo
        ? getCellPrimitive(row.getCell(colMap.rowNo))
        : null;
      const rowNo =
        typeof rowNoRaw === "number" && Number.isInteger(rowNoRaw)
          ? rowNoRaw
          : null;

      const notesStr = colMap.notes
        ? asCleanString(getCellPrimitive(row.getCell(colMap.notes))) || null
        : null;
      const docHay = `${invoiceNo} ${notesStr ?? ""}`.toUpperCase();
      let docType: DebtDocumentType = "INVOICE";
      if (docHay.includes("PROFORMA")) {
        docType = "PROFORMA";
      } else if (docHay.includes("KWT") || docHay.includes("KWITANSI")) {
        docType = "KWITANSI";
      } else if (taxType === "PPN" && new Decimal(computed.ppn_amount).gt(0)) {
        docType = "INVOICE_FAKTUR_PAJAK";
      }

      vendorTxs.push({
        vendorIndex,
        tx: {
          category: "Umum", // will be updated once category is inferred
          document_type: docType,
          tax_invoice_no: null,
          row_no: rowNo,
          invoice_no: invoiceNo || null,
          invoice_date: invoiceDate,
          invoice_received_date: colMap.invoiceDate2
            ? asIsoDate(getCellPrimitive(row.getCell(colMap.invoiceDate2)))
            : null,
          invoice_receipt_note: null,
          qty: qtyRaw,
          unit: colMap.unit
            ? asCleanString(getCellPrimitive(row.getCell(colMap.unit))) || null
            : null,
          product_name: productName || invoiceNo || "Transaksi",
          unit_price: unitPriceRaw,
          amount: computed.amount,
          ppn_rate: taxType === "PPN" ? "11.00" : "0.00",
          ppn_amount: computed.ppn_amount,
          pph_type: colMap.pphLabel || null,
          pph_amount: pphRaw,
          other_fee: otherRaw,
          bank_admin_fee: adminRaw,
          total_amount: computed.total_amount,
          payment_date: payDate,
          payment_amount: payAmountRaw,
          outstanding_balance: computed.outstanding_balance,
          arrival_date: arrivalDate,
          due_date: dueDate,
          shift_to: colMap.shiftTo
            ? asCleanString(getCellPrimitive(row.getCell(colMap.shiftTo))) ||
              null
            : null,
          notes: notesStr,
          status: computed.status,
        },
      });
    }

    if (vendorTxs.length === 0) {
      skippedSheets.push(ws.name);
      continue;
    }

    const category = inferCategory(vendorName, productSamples);
    for (const item of vendorTxs) {
      item.tx.category = category;
    }

    vendors.push({
      sheet_name: ws.name,
      vendor_name: vendorName,
      category,
      tax_type: taxType,
      address,
      phone,
      bank_name: null,
      bank_account_holder: null,
      bank_account_number: null,
    });
    transactions.push(...vendorTxs);
  }

  return { vendors, transactions, skippedSheets };
}
