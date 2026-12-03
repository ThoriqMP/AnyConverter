import ExcelJS from "exceljs";
import type { DebtBranch, DebtTransaction, DebtVendor } from "@/types/database";
import {
  AGING_BUCKET_LABELS,
  DEBT_STATUS_LABELS,
  buildBranchAnalytics,
  formatDebtDocumentType,
  getAgingInfo,
} from "@/lib/kartu-utang/analytics";

export type KartuUtangExportMode = "dashboard" | "full";

const NAVY_HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1E3A8A" },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFD9E1F2" },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF8FAFC" },
};

const TOTAL_ROW_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFEF3C7" },
};

const OVERDUE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFEE2E2" },
};

const PAID_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFDCFCE7" },
};

const WHITE_HEADER_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 10,
  bold: true,
  color: { argb: "FFFFFFFF" },
};

const SECTION_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 11,
  bold: true,
  color: { argb: "FF1E3A8A" },
};

const BODY_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 10,
  color: { argb: "FF0F172A" },
};

const BOLD_FONT: Partial<ExcelJS.Font> = {
  name: "Calibri",
  size: 10,
  bold: true,
  color: { argb: "FF0F172A" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const CURRENCY_FMT = "#,##0;(#,##0);\"-\"";
const PERCENT_FMT = "0.0%";
const DATE_FMT = "dd/mm/yyyy";

function toExcelDate(iso: string | null): Date | string {
  if (!iso) return "";
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

function toNum(v: string | number | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function styleHeaderRow(row: ExcelJS.Row, colCount: number) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = NAVY_HEADER_FILL;
    cell.font = WHITE_HEADER_FONT;
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  }
}

function autoFitColumns(ws: ExcelJS.Worksheet, minWidth = 10, maxWidth = 42) {
  ws.columns.forEach((col) => {
    let max = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const val = cell.value;
      if (!val || (typeof val === "object" && "formula" in val)) return;
      const len = String(val).length + 3;
      if (len > max) max = len;
    });
    col.width = Math.min(max, maxWidth);
  });
}

export async function generateKartuUtangExcelBuffer(params: {
  branch: DebtBranch;
  vendors: DebtVendor[];
  transactions: DebtTransaction[];
  mode: KartuUtangExportMode;
}): Promise<Buffer> {
  const { branch, vendors, transactions, mode } = params;
  const analytics = buildBranchAnalytics(vendors, transactions);
  const vendorMap = new Map(vendors.map((v) => [v.id, v]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "AnyConverter — Kartu Utang";
  wb.created = new Date();

  // =========================================================================
  // SHEET 1: EXECUTIVE SUMMARY
  // =========================================================================
  const wsSummary = wb.addWorksheet("1. Executive Summary");
  wsSummary.views = [{ showGridLines: true }];

  wsSummary.mergeCells("A1:E1");
  const titleCell = wsSummary.getCell("A1");
  titleCell.value = `LAPORAN ANALISA KARTU UTANG — ${branch.name.toUpperCase()}`;
  titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF1E3A8A" } };
  wsSummary.getRow(1).height = 26;

  wsSummary.getCell("A2").value = `Entitas: ${branch.company_name || "-"} | Mata Uang: ${branch.currency} | Tanggal Cetak: ${new Date().toISOString().slice(0, 10)}`;
  wsSummary.getCell("A2").font = { name: "Calibri", size: 9, italic: true, color: { argb: "FF475569" } };

  // KPI Section
  wsSummary.getCell("A4").value = "RINGKASAN KPI UTAMA";
  wsSummary.getCell("A4").font = SECTION_FONT;

  const kpiHeader = wsSummary.getRow(5);
  kpiHeader.values = ["Indikator", "Nilai", "Keterangan"];
  styleHeaderRow(kpiHeader, 3);

  const kpiRows: Array<[string, number, string, string?]> = [
    ["Total Tagihan Utang", analytics.kpi.total_billed, `${analytics.kpi.total_transactions} transaksi tercatat`, CURRENCY_FMT],
    ["Total Sudah Dibayar", analytics.kpi.total_paid, "Akumulasi pembayaran masuk", CURRENCY_FMT],
    ["Sisa Saldo Utang Aktif", analytics.kpi.total_outstanding, `${analytics.kpi.unpaid_transactions} invoice belum lunas`, CURRENCY_FMT],
    ["Total Utang Jatuh Tempo (Overdue)", analytics.kpi.total_overdue, `${analytics.kpi.overdue_ratio.toFixed(1)}% dari sisa saldo aktif`, CURRENCY_FMT],
    ["Jumlah Vendor Aktif / Total", analytics.kpi.active_vendors, `Dari total ${analytics.kpi.total_vendors} vendor`, "#,##0"],
  ];

  kpiRows.forEach(([label, val, desc, fmt], idx) => {
    const r = wsSummary.getRow(6 + idx);
    r.values = [label, val, desc];
    r.height = 20;
    for (let c = 1; c <= 3; c++) {
      const cell = r.getCell(c);
      cell.font = c === 2 ? BOLD_FONT : BODY_FONT;
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    }
    r.getCell(2).numFmt = fmt || CURRENCY_FMT;
    r.getCell(2).alignment = { horizontal: "right", vertical: "middle" };
  });

  // Aging Section
  wsSummary.getCell("A12").value = "ANALISA UMUR UTANG (AGING)";
  wsSummary.getCell("A12").font = SECTION_FONT;
  const agingHeader = wsSummary.getRow(13);
  agingHeader.values = ["Bucket Umur Utang", "Jumlah Invoice", "Sisa Saldo Utang", "Porsi (%)"];
  styleHeaderRow(agingHeader, 4);

  const buckets = ["NOT_DUE", "0_30", "31_60", "61_90", "OVER_90"] as const;
  buckets.forEach((b, idx) => {
    const item = analytics.aging[b];
    const ratio =
      analytics.kpi.total_outstanding > 0
        ? item.amount / analytics.kpi.total_outstanding
        : 0;
    const r = wsSummary.getRow(14 + idx);
    r.values = [AGING_BUCKET_LABELS[b], item.count, item.amount, ratio];
    r.height = 20;
    for (let c = 1; c <= 4; c++) {
      const cell = r.getCell(c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      if (b === "OVER_90" && item.amount > 0) cell.fill = OVERDUE_FILL;
      else if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    }
    r.getCell(2).alignment = { horizontal: "center", vertical: "middle" };
    r.getCell(3).numFmt = CURRENCY_FMT;
    r.getCell(3).alignment = { horizontal: "right", vertical: "middle" };
    r.getCell(4).numFmt = PERCENT_FMT;
    r.getCell(4).alignment = { horizontal: "right", vertical: "middle" };
  });

  // Category Section
  wsSummary.getCell("A21").value = "KOMPOSISI PER KATEGORI";
  wsSummary.getCell("A21").font = SECTION_FONT;
  const catHeader = wsSummary.getRow(22);
  catHeader.values = ["Kategori", "Jml Invoice", "Total Tagihan", "Sudah Dibayar", "Sisa Saldo"];
  styleHeaderRow(catHeader, 5);

  analytics.categorySummaries.forEach((cat, idx) => {
    const r = wsSummary.getRow(23 + idx);
    r.values = [
      cat.category,
      cat.invoice_count,
      cat.total_amount,
      cat.paid_amount,
      cat.outstanding_balance,
    ];
    r.height = 20;
    for (let c = 1; c <= 5; c++) {
      const cell = r.getCell(c);
      cell.font = BODY_FONT;
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    }
    r.getCell(2).alignment = { horizontal: "center", vertical: "middle" };
    [3, 4, 5].forEach((c) => {
      r.getCell(c).numFmt = CURRENCY_FMT;
      r.getCell(c).alignment = { horizontal: "right", vertical: "middle" };
    });
  });

  autoFitColumns(wsSummary, 14, 38);

  // =========================================================================
  // SHEET 2: REKAP PER VENDOR
  // =========================================================================
  const wsVendor = wb.addWorksheet("2. Rekap per Vendor");
  wsVendor.views = [{ state: "frozen", ySplit: 3 }];

  wsVendor.mergeCells("A1:M1");
  wsVendor.getCell("A1").value = `REKAP KARTU UTANG PER VENDOR — ${branch.name.toUpperCase()}`;
  wsVendor.getCell("A1").font = SECTION_FONT;
  wsVendor.getRow(1).height = 24;

  const vHeader = wsVendor.getRow(3);
  vHeader.values = [
    "No",
    "Nama Vendor",
    "Kategori",
    "Pajak",
    "Jml Inv",
    "Total Tagihan",
    "Sudah Dibayar",
    "Sisa Saldo Utang",
    "Belum JT",
    "0-30 Hari",
    "31-60 Hari",
    "61-90 Hari",
    "> 90 Hari",
  ];
  styleHeaderRow(vHeader, 13);
  wsVendor.autoFilter = "A3:M3";

  const sortedVendors = [...analytics.vendorSummaries].sort((a, b) =>
    a.vendor_name.localeCompare(b.vendor_name)
  );

  sortedVendors.forEach((v, idx) => {
    const rowNum = 4 + idx;
    const r = wsVendor.getRow(rowNum);
    r.values = [
      idx + 1,
      v.vendor_name,
      v.category,
      v.tax_type === "NON_PPN" ? "Non-PPN" : "PPN",
      v.invoice_count,
      v.total_amount,
      v.paid_amount,
      { formula: `F${rowNum}-G${rowNum}`, result: v.outstanding_balance },
      v.aging.NOT_DUE,
      v.aging["0_30"],
      v.aging["31_60"],
      v.aging["61_90"],
      v.aging.OVER_90,
    ];
    r.height = 20;
    for (let c = 1; c <= 13; c++) {
      const cell = r.getCell(c);
      cell.font = c === 8 ? BOLD_FONT : BODY_FONT;
      cell.border = THIN_BORDER;
      if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    }
    r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    r.getCell(4).alignment = { horizontal: "center", vertical: "middle" };
    r.getCell(5).alignment = { horizontal: "center", vertical: "middle" };
    for (let c = 6; c <= 13; c++) {
      r.getCell(c).numFmt = CURRENCY_FMT;
      r.getCell(c).alignment = { horizontal: "right", vertical: "middle" };
    }
  });

  if (sortedVendors.length > 0) {
    const lastRow = 3 + sortedVendors.length;
    const totalRowNum = lastRow + 1;
    const tr = wsVendor.getRow(totalRowNum);
    tr.values = [
      "",
      "GRAND TOTAL",
      "",
      "",
      { formula: `SUM(E4:E${lastRow})` },
      { formula: `SUM(F4:F${lastRow})` },
      { formula: `SUM(G4:G${lastRow})` },
      { formula: `SUM(H4:H${lastRow})` },
      { formula: `SUM(I4:I${lastRow})` },
      { formula: `SUM(J4:J${lastRow})` },
      { formula: `SUM(K4:K${lastRow})` },
      { formula: `SUM(L4:L${lastRow})` },
      { formula: `SUM(M4:M${lastRow})` },
    ];
    tr.height = 22;
    for (let c = 1; c <= 13; c++) {
      const cell = tr.getCell(c);
      cell.fill = TOTAL_ROW_FILL;
      cell.font = BOLD_FONT;
      cell.border = THIN_BORDER;
      if (c >= 6) {
        cell.numFmt = CURRENCY_FMT;
        cell.alignment = { horizontal: "right", vertical: "middle" };
      }
    }
  }
  autoFitColumns(wsVendor, 10, 36);

  // =========================================================================
  // SHEET 3: JADWAL JATUH TEMPO
  // =========================================================================
  const wsDue = wb.addWorksheet("3. Jadwal Jatuh Tempo");
  wsDue.views = [{ state: "frozen", ySplit: 3 }];

  wsDue.mergeCells("A1:K1");
  wsDue.getCell("A1").value = `DAFTAR TAGIHAN BELUM LUNAS & JATUH TEMPO — ${branch.name.toUpperCase()}`;
  wsDue.getCell("A1").font = SECTION_FONT;
  wsDue.getRow(1).height = 24;

  const dHeader = wsDue.getRow(3);
  dHeader.values = [
    "No",
    "Nama Vendor",
    "Kategori",
    "No. Invoice",
    "Tgl Invoice",
    "Jatuh Tempo",
    "Umur (Hari)",
    "Total Tagihan",
    "Sudah Dibayar",
    "Sisa Harus Dibayar",
    "Rekening Pembayaran",
  ];
  styleHeaderRow(dHeader, 11);
  wsDue.autoFilter = "A3:K3";

  const unpaidTxs = transactions
    .filter((t) => toNum(t.outstanding_balance) > 0.01)
    .sort((a, b) => {
      const da = a.due_date || a.invoice_date || "9999-12-31";
      const db = b.due_date || b.invoice_date || "9999-12-31";
      return da.localeCompare(db);
    });

  unpaidTxs.forEach((tx, idx) => {
    const v = vendorMap.get(tx.vendor_id);
    const { daysOverdue } = getAgingInfo(
      tx.due_date,
      tx.invoice_date,
      tx.outstanding_balance
    );
    const bankInfo = [v?.bank_name, v?.bank_account_holder, v?.bank_account_number]
      .filter(Boolean)
      .join(" | ");
    const rowNum = 4 + idx;
    const r = wsDue.getRow(rowNum);
    r.values = [
      idx + 1,
      v?.vendor_name ?? "-",
      tx.category || v?.category || "Umum",
      tx.invoice_no || "-",
      toExcelDate(tx.invoice_date),
      toExcelDate(tx.due_date),
      daysOverdue,
      toNum(tx.total_amount),
      toNum(tx.payment_amount),
      { formula: `H${rowNum}-I${rowNum}`, result: toNum(tx.outstanding_balance) },
      bankInfo || tx.notes || "-",
    ];
    r.height = 20;
    for (let c = 1; c <= 11; c++) {
      const cell = r.getCell(c);
      cell.font = c === 10 ? BOLD_FONT : BODY_FONT;
      cell.border = THIN_BORDER;
      if (daysOverdue > 90) cell.fill = OVERDUE_FILL;
      else if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
    }
    r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    r.getCell(5).numFmt = DATE_FMT;
    r.getCell(6).numFmt = DATE_FMT;
    r.getCell(7).alignment = { horizontal: "center", vertical: "middle" };
    [8, 9, 10].forEach((c) => {
      r.getCell(c).numFmt = CURRENCY_FMT;
      r.getCell(c).alignment = { horizontal: "right", vertical: "middle" };
    });
  });

  autoFitColumns(wsDue, 11, 38);

  // =========================================================================
  // SHEET 4 (MODE FULL ONLY): MASTER SEMUA TRANSAKSI
  // =========================================================================
  if (mode === "full") {
    const wsMaster = wb.addWorksheet("4. Master Transaksi");
    wsMaster.views = [{ state: "frozen", ySplit: 3 }];

    wsMaster.mergeCells("A1:X1");
    wsMaster.getCell("A1").value = `MASTER SELURUH TRANSAKSI KARTU UTANG — ${branch.name.toUpperCase()}`;
    wsMaster.getCell("A1").font = SECTION_FONT;
    wsMaster.getRow(1).height = 24;

    const mHeader = wsMaster.getRow(3);
    mHeader.values = [
      "No",
      "Nama Vendor",
      "Kategori Biaya",
      "Jenis Dokumen",
      "No. Faktur Pajak",
      "Pajak",
      "No. Invoice",
      "Tgl Invoice",
      "Tgl Terima Invoice",
      "Jatuh Tempo",
      "Produk / Jasa",
      "Qty",
      "Sat",
      "Unit Price",
      "Amount",
      "PPN",
      "PPh",
      "Biaya Lain",
      "Total Tagihan",
      "Tgl Bayar",
      "Jml Bayar",
      "Saldo Utang",
      "Status",
      "Keterangan",
    ];
    styleHeaderRow(mHeader, 24);
    wsMaster.autoFilter = "A3:X3";

    const sortedTxs = [...transactions].sort((a, b) => {
      const va = vendorMap.get(a.vendor_id)?.vendor_name ?? "";
      const vb = vendorMap.get(b.vendor_id)?.vendor_name ?? "";
      const cmp = va.localeCompare(vb);
      if (cmp !== 0) return cmp;
      return (a.invoice_date || "").localeCompare(b.invoice_date || "");
    });

    sortedTxs.forEach((tx, idx) => {
      const v = vendorMap.get(tx.vendor_id);
      const rowNum = 4 + idx;
      const r = wsMaster.getRow(rowNum);
      r.values = [
        idx + 1,
        v?.vendor_name ?? "-",
        tx.category || v?.category || "Umum",
        formatDebtDocumentType(tx.document_type),
        tx.tax_invoice_no || "-",
        v?.tax_type === "NON_PPN" ? "Non-PPN" : "PPN",
        tx.invoice_no || "-",
        toExcelDate(tx.invoice_date),
        toExcelDate(tx.invoice_received_date),
        toExcelDate(tx.due_date),
        tx.product_name,
        toNum(tx.qty),
        tx.unit || "",
        toNum(tx.unit_price),
        toNum(tx.amount),
        toNum(tx.ppn_amount),
        toNum(tx.pph_amount),
        toNum(tx.other_fee) + toNum(tx.bank_admin_fee),
        toNum(tx.total_amount),
        toExcelDate(tx.payment_date),
        toNum(tx.payment_amount),
        { formula: `S${rowNum}-U${rowNum}`, result: toNum(tx.outstanding_balance) },
        DEBT_STATUS_LABELS[tx.status],
        tx.notes || "",
      ];
      r.height = 20;
      for (let c = 1; c <= 24; c++) {
        const cell = r.getCell(c);
        cell.font = c === 22 ? BOLD_FONT : BODY_FONT;
        cell.border = THIN_BORDER;
        if (idx % 2 === 1) cell.fill = ZEBRA_FILL;
      }
      r.getCell(23).fill =
        tx.status === "PAID"
          ? PAID_FILL
          : tx.status === "OVERDUE"
            ? OVERDUE_FILL
            : SUBHEADER_FILL;
      r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
      r.getCell(6).alignment = { horizontal: "center", vertical: "middle" };
      r.getCell(8).numFmt = DATE_FMT;
      r.getCell(9).numFmt = DATE_FMT;
      r.getCell(10).numFmt = DATE_FMT;
      r.getCell(20).numFmt = DATE_FMT;
      [14, 15, 16, 17, 18, 19, 21, 22].forEach((c) => {
        r.getCell(c).numFmt = CURRENCY_FMT;
        r.getCell(c).alignment = { horizontal: "right", vertical: "middle" };
      });
    });

    if (sortedTxs.length > 0) {
      const lastRow = 3 + sortedTxs.length;
      const tr = wsMaster.getRow(lastRow + 1);
      tr.values = [
        "",
        "GRAND TOTAL",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        { formula: `SUM(O4:O${lastRow})` },
        { formula: `SUM(P4:P${lastRow})` },
        { formula: `SUM(Q4:Q${lastRow})` },
        { formula: `SUM(R4:R${lastRow})` },
        { formula: `SUM(S4:S${lastRow})` },
        "",
        { formula: `SUM(U4:U${lastRow})` },
        { formula: `SUM(V4:V${lastRow})` },
        "",
        "",
      ];
      tr.height = 22;
      for (let c = 1; c <= 24; c++) {
        const cell = tr.getCell(c);
        cell.fill = TOTAL_ROW_FILL;
        cell.font = BOLD_FONT;
        cell.border = THIN_BORDER;
        if ([15, 16, 17, 18, 19, 21, 22].includes(c)) {
          cell.numFmt = CURRENCY_FMT;
          cell.alignment = { horizontal: "right", vertical: "middle" };
        }
      }
    }

    autoFitColumns(wsMaster, 10, 36);
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
