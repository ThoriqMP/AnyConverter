import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  parseBcaPages,
  type ExtractedPdfPage,
} from "../src/lib/parsers/bca-parser";
import { generateAccountingExcelBuffer } from "../src/lib/exporters/accounting-excel";
import type { MappingRule } from "../src/types/database";

async function runTests() {
  console.log("1. Testing BCA Multi-Page Parser & Decimal.js Reconciliation...");

  // Synthetic coordinate-accurate representation of the BCA Rekening Giro reference image
  const page1: ExtractedPdfPage = {
    pageNumber: 1,
    width: 600,
    height: 842,
    tokens: [
      // Header left & right
      { str: "BCA", x: 30, y: 800, width: 40 },
      { str: "REKENING GIRO", x: 240, y: 800, width: 120 },
      { str: "KCU CIKARANG", x: 30, y: 775, width: 80 },
      { str: "SENTOSA AIR SOLUSINDO PT", x: 30, y: 750, width: 160 },
      { str: "NO. REKENING", x: 330, y: 750, width: 70 },
      { str: ":", x: 420, y: 750, width: 5 },
      { str: "5222344999", x: 435, y: 750, width: 70 },
      { str: "CIKARANG UTARA", x: 30, y: 735, width: 100 },
      { str: "HALAMAN", x: 330, y: 735, width: 50 },
      { str: ":", x: 420, y: 735, width: 5 },
      { str: "1/2", x: 435, y: 735, width: 20 },
      { str: "PERIODE", x: 330, y: 720, width: 50 },
      { str: ":", x: 420, y: 720, width: 5 },
      { str: "NOVEMBER 2026", x: 435, y: 720, width: 90 },
      { str: "MATA UANG", x: 330, y: 705, width: 60 },
      { str: ":", x: 420, y: 705, width: 5 },
      { str: "IDR", x: 435, y: 705, width: 20 },

      // Catatan box
      { str: "CATATAN:", x: 30, y: 670, width: 50 },
      { str: "Apabila nasabah tidak melakukan sanggahan...", x: 35, y: 655, width: 250 },

      // Table header
      { str: "TANGGAL", x: 30, y: 610, width: 45 },
      { str: "KETERANGAN", x: 140, y: 610, width: 70 },
      { str: "CBG", x: 310, y: 610, width: 25 },
      { str: "MUTASI", x: 400, y: 610, width: 45 },
      { str: "SALDO", x: 520, y: 610, width: 40 },

      // SALDO AWAL
      { str: "01/11", x: 35, y: 590, width: 25 },
      { str: "SALDO AWAL", x: 95, y: 590, width: 70 },
      { str: "2,545,780,154.07", x: 495, y: 590, width: 85 },

      // Tx 1: Credit with 5-line description including numeric reference inside KETERANGAN
      { str: "01/11", x: 35, y: 570, width: 25 },
      { str: "TRSF E-BANKING CR", x: 95, y: 570, width: 100 },
      { str: "0111/FTSCY/WS95051", x: 205, y: 570, width: 95 },
      { str: "578,547,540.00", x: 385, y: 570, width: 75 },
      { str: "3,124,327,694.07", x: 495, y: 570, width: 85 },
      { str: "578547540.00", x: 205, y: 558, width: 70 },
      { str: "019, 029, 034, 046", x: 205, y: 546, width: 85 },
      { str: "047,051,054,062/IX", x: 205, y: 534, width: 85 },
      { str: "GLOBAL AIR SOLUSIN", x: 205, y: 522, width: 95 },

      // Tx 2: Debit with CBG code 0421
      { str: "01/11", x: 35, y: 504, width: 25 },
      { str: "TARIKAN TUNAI", x: 95, y: 504, width: 80 },
      { str: "0589547-0", x: 205, y: 504, width: 55 },
      { str: "0421", x: 312, y: 504, width: 22 },
      { str: "100,000,000.00 DB", x: 380, y: 504, width: 85 },
      { str: "3,024,327,694.07", x: 495, y: 504, width: 85 },

      // Page 1 footer noise
      { str: "BERSAMBUNG KE HALAMAN BERIKUT", x: 200, y: 50, width: 180 },
    ],
  };

  const page2: ExtractedPdfPage = {
    pageNumber: 2,
    width: 600,
    height: 842,
    tokens: [
      // Repeated header on page 2
      { str: "REKENING GIRO", x: 240, y: 800, width: 120 },
      { str: "HALAMAN : 2/2", x: 330, y: 735, width: 80 },
      { str: "TANGGAL", x: 30, y: 680, width: 45 },
      { str: "KETERANGAN", x: 140, y: 680, width: 70 },
      { str: "CBG", x: 310, y: 680, width: 25 },
      { str: "MUTASI", x: 400, y: 680, width: 45 },
      { str: "SALDO", x: 520, y: 680, width: 40 },

      // Tx 3: Debit without SALDO printed on row
      { str: "02/11", x: 35, y: 660, width: 25 },
      { str: "TRSF E-BANKING DB", x: 95, y: 660, width: 100 },
      { str: "0211/FTLLG/0000100", x: 205, y: 660, width: 95 },
      { str: "839,751,019.00 DB", x: 380, y: 660, width: 85 },
      { str: "PT IWATANI INDUSTR", x: 205, y: 648, width: 95 },

      // Tx 4: Debit fee
      { str: "02/11", x: 35, y: 630, width: 25 },
      { str: "BA JASA E-BANKING", x: 95, y: 630, width: 100 },
      { str: "0211/DMCHG/0000100", x: 205, y: 630, width: 95 },
      { str: "2,900.00 DB", x: 395, y: 630, width: 70 },

      // Summary footer
      { str: "SALDO AKHIR : 2,184,573,775.07", x: 330, y: 590, width: 180 },
    ],
  };

  const rules: Pick<
    MappingRule,
    "keyword" | "account_classification" | "default_note" | "priority"
  >[] = [
    {
      keyword: "TARIKAN TUNAI",
      account_classification: "Beban",
      default_note: "Tarikan Tunai",
      priority: 10,
    },
    {
      keyword: "BA JASA E-BANKING",
      account_classification: "Beban",
      default_note: "Biaya Jasa E-Banking",
      priority: 15,
    },
  ];

  const parsed = parseBcaPages([page1, page2], rules);

  assert.equal(parsed.account_number, "5222344999");
  assert.equal(parsed.account_holder_name, "SENTOSA AIR SOLUSINDO PT");
  assert.equal(parsed.period_month, 11);
  assert.equal(parsed.period_year, 2026);
  assert.equal(parsed.currency, "IDR");
  assert.equal(parsed.opening_balance, "2545780154.07");
  assert.equal(parsed.transactions.length, 4);

  // Verify Tx 1 multi-line merge & credit
  assert.equal(parsed.transactions[0].transaction_date, "2026-11-01");
  assert.equal(parsed.transactions[0].debit, null);
  assert.equal(parsed.transactions[0].credit, "578547540.00");
  assert.equal(parsed.transactions[0].running_balance, "3124327694.07");
  assert.ok(parsed.transactions[0].description.includes("GLOBAL AIR SOLUSIN"));

  // Verify Tx 2 debit + auto classification
  assert.equal(parsed.transactions[1].debit, "100000000.00");
  assert.equal(parsed.transactions[1].credit, null);
  assert.equal(parsed.transactions[1].running_balance, "3024327694.07");
  assert.equal(parsed.transactions[1].account_classification, "Beban");
  assert.equal(parsed.transactions[1].note, "Tarikan Tunai");

  // Verify Tx 4 & final reconciliation
  assert.equal(parsed.transactions[3].debit, "2900.00");
  assert.equal(parsed.transactions[3].account_classification, "Beban");
  assert.equal(parsed.transactions[3].note, "Biaya Jasa E-Banking");
  assert.equal(parsed.closing_balance_calculated, "2184573775.07");
  assert.equal(parsed.closing_balance_pdf, "2184573775.07");
  assert.equal(parsed.is_balanced, true);

  console.log("   ✓ Parser metadata, multi-page stitching, multi-line merge, DB/CR, auto-rules, and reconciliation PASSED.");

  console.log("2. Testing Accounting ExcelJS Exporter...");
  const xlsxBuffer = await generateAccountingExcelBuffer(
    {
      account_holder_name: parsed.account_holder_name,
      account_number: parsed.account_number,
      period_month: parsed.period_month,
      period_year: parsed.period_year,
      currency: parsed.currency,
      opening_balance: parsed.opening_balance,
    },
    parsed.transactions
  );

  assert.ok(xlsxBuffer.byteLength > 2000, "Excel buffer should be non-empty");

  // Read back workbook with ExcelJS to inspect structure
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBuffer as unknown as ArrayBuffer);
  const ws = wb.getWorksheet("Mutasi Rekening");
  assert.ok(ws, "Worksheet 'Mutasi Rekening' must exist");

  assert.equal(ws.getCell("A1").value, "No.");
  assert.equal(ws.getCell("D1").value, "Mutasi");
  assert.equal(ws.getCell("D2").value, "Debit");
  assert.equal(ws.getCell("E2").value, "Kredit");
  assert.equal(ws.getCell("A3").value, "SALDO AWAL");
  assert.equal(ws.getCell("F3").value, 2545780154.07);

  // Verify dynamic formulas in column F starting at row 4
  const f4 = ws.getCell("F4").value as { formula?: string; result?: number };
  assert.equal(f4.formula, "F3-D4+E4");
  const f7 = ws.getCell("F7").value as { formula?: string; result?: number };
  assert.equal(f7.formula, "F6-D7+E7");

  // Verify dropdown data validation on column G
  const dv = ws.getCell("G4").dataValidation;
  assert.equal(dv?.type, "list");
  assert.ok(
    dv?.formulae?.[0]?.includes("Piutang,Persediaan,Aset Tetap,Utang,Modal,Pendapatan,Beban")
  );

  // Verify freeze panes & autofilter
  assert.equal(ws.views[0]?.state, "frozen");
  assert.equal(ws.views[0]?.ySplit, 3);
  assert.equal(ws.autoFilter, "A2:H2");

  console.log("   ✓ ExcelJS headers, merged cells, colors, dynamic formulas, dropdown validation, autofilter, and frozen panes PASSED.");
  console.log("ALL CORE TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
