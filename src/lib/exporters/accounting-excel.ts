import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import { ACCOUNT_CLASSIFICATIONS } from "@/types/database";
import type { Statement, StatementTransaction } from "@/types/database";

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFD9E1F2" },
};

const OPENING_BALANCE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFF2CC" },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 11,
  bold: true,
  color: { argb: "FF1F4E78" },
};

const BODY_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 10,
  color: { argb: "FF111827" },
};

const BOLD_BODY_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 10,
  bold: true,
  color: { argb: "FF111827" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFB4C6E7" } },
  left: { style: "thin", color: { argb: "FFB4C6E7" } },
  bottom: { style: "thin", color: { argb: "FFB4C6E7" } },
  right: { style: "thin", color: { argb: "FFB4C6E7" } },
};

const CLASSIFICATION_DROPDOWN_FORMULA = `"${ACCOUNT_CLASSIFICATIONS.join(",")}"`;

/**
 * Converts an ISO YYYY-MM-DD date string into a UTC Date object so Excel renders DD-MMM-YY consistently.
 */
function toExcelDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

/**
 * Generates a production-ready accounting .xlsx buffer matching the exact BCA journal specification.
 */
export async function generateAccountingExcelBuffer(
  statement: Pick<
    Statement,
    | "account_holder_name"
    | "account_number"
    | "period_month"
    | "period_year"
    | "currency"
    | "opening_balance"
  >,
  transactions: Pick<
    StatementTransaction,
    | "row_number"
    | "transaction_date"
    | "description"
    | "debit"
    | "credit"
    | "running_balance"
    | "account_classification"
    | "note"
  >[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AnyConverter";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Mutasi Rekening", {
    views: [{ state: "frozen", ySplit: 3 }],
    properties: { defaultRowHeight: 20 },
  });

  // Column definitions (proportional widths to prevent truncation)
  sheet.columns = [
    { key: "no", width: 14 }, // A: No. / SALDO AWAL
    { key: "tanggal", width: 13 }, // B: Tanggal
    { key: "deskripsi", width: 52 }, // C: Deskripsi
    { key: "debit", width: 18 }, // D: Debit
    { key: "kredit", width: 18 }, // E: Kredit
    { key: "saldo", width: 20 }, // F: Saldo
    { key: "klasifikasi", width: 32 }, // G: Klasifikasi Akun
    { key: "keterangan", width: 32 }, // H: Keterangan
  ];

  // ---------------------------------------------------------------------------
  // 1. TABLE HEADERS (Rows 1 & 2 - Merged & Styled)
  // ---------------------------------------------------------------------------
  sheet.mergeCells("A1:A2");
  sheet.mergeCells("B1:B2");
  sheet.mergeCells("C1:C2");
  sheet.mergeCells("D1:E1");
  sheet.mergeCells("F1:F2");
  sheet.mergeCells("G1:G2");
  sheet.mergeCells("H1:H2");

  sheet.getCell("A1").value = "No.";
  sheet.getCell("B1").value = "Tanggal";
  sheet.getCell("C1").value = "Deskripsi";
  sheet.getCell("D1").value = "Mutasi";
  sheet.getCell("D2").value = "Debit";
  sheet.getCell("E2").value = "Kredit";
  sheet.getCell("F1").value = "Saldo";
  sheet.getCell("G1").value =
    "Klasifikasi Akun Piutang, Persediaan, Aset Tetap, Utang, Modal, Pendapatan, Beban";
  sheet.getCell("H1").value = "Keterangan";

  sheet.getRow(1).height = 24;
  sheet.getRow(2).height = 24;

  for (let rowIdx = 1; rowIdx <= 2; rowIdx++) {
    const row = sheet.getRow(rowIdx);
    for (let colIdx = 1; colIdx <= 8; colIdx++) {
      const cell = row.getCell(colIdx);
      cell.fill = HEADER_FILL;
      cell.font = HEADER_FONT;
      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: colIdx === 7,
      };
      cell.border = THIN_BORDER;
    }
  }

  // Enable AutoFilter on A2:H2
  sheet.autoFilter = "A2:H2";

  // ---------------------------------------------------------------------------
  // 2. OPENING BALANCE ROW (Row 3)
  // ---------------------------------------------------------------------------
  const openingNum = new Decimal(statement.opening_balance).toNumber();
  const openingRow = sheet.getRow(3);
  openingRow.height = 22;

  openingRow.getCell(1).value = "SALDO AWAL";
  openingRow.getCell(6).value = openingNum;

  for (let colIdx = 1; colIdx <= 8; colIdx++) {
    const cell = openingRow.getCell(colIdx);
    cell.fill = OPENING_BALANCE_FILL;
    cell.font = BOLD_BODY_FONT;
    cell.border = THIN_BORDER;
    cell.alignment = {
      horizontal: colIdx === 6 ? "right" : "left",
      vertical: "middle",
    };
  }
  openingRow.getCell(6).numFmt = "#,##0.00";

  // ---------------------------------------------------------------------------
  // 3. TRANSACTION ROWS (Starting from Row 4)
  // ---------------------------------------------------------------------------
  const sortedTx = [...transactions].sort((a, b) => a.row_number - b.row_number);

  sortedTx.forEach((tx, index) => {
    const excelRowNum = 4 + index;
    const row = sheet.getRow(excelRowNum);

    const debitVal =
      tx.debit !== null && tx.debit !== ""
        ? new Decimal(tx.debit).toNumber()
        : null;
    const creditVal =
      tx.credit !== null && tx.credit !== ""
        ? new Decimal(tx.credit).toNumber()
        : null;
    const runningVal = new Decimal(tx.running_balance).toNumber();

    row.getCell(1).value = tx.row_number;
    row.getCell(2).value = toExcelDate(tx.transaction_date);
    row.getCell(3).value = tx.description;
    row.getCell(4).value = debitVal;
    row.getCell(5).value = creditVal;
    row.getCell(6).value = {
      formula: `F${excelRowNum - 1}-D${excelRowNum}+E${excelRowNum}`,
      result: runningVal,
    };
    row.getCell(7).value = tx.account_classification ?? null;
    row.getCell(8).value = tx.note ?? null;

    // Styling & formatting
    for (let colIdx = 1; colIdx <= 8; colIdx++) {
      const cell = row.getCell(colIdx);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
    }

    row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    row.getCell(2).alignment = { horizontal: "center", vertical: "middle" };
    row.getCell(2).numFmt = "dd-mmm-yy";

    row.getCell(3).alignment = {
      horizontal: "left",
      vertical: "middle",
      wrapText: true,
    };

    row.getCell(4).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(4).numFmt = "#,##0.00";

    row.getCell(5).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(5).numFmt = "#,##0.00";

    row.getCell(6).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(6).numFmt = "#,##0.00";

    row.getCell(7).alignment = { horizontal: "left", vertical: "middle" };
    row.getCell(7).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [CLASSIFICATION_DROPDOWN_FORMULA],
      showErrorMessage: true,
      errorStyle: "warning",
      errorTitle: "Klasifikasi Akun Tidak Valid",
      error: `Pilih salah satu: ${ACCOUNT_CLASSIFICATIONS.join(", ")}`,
    };

    row.getCell(8).alignment = {
      horizontal: "left",
      vertical: "middle",
      wrapText: true,
    };
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
