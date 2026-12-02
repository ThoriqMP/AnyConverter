"use client";

import { useEffect, useRef } from "react";

interface DummyTx {
  no: number;
  datePdf: string;
  dateExcel: string;
  descPdf: string[];
  descExcel: string;
  debit: string;
  credit: string;
  mutasiPdf: string;
  saldo: string;
  classification: string;
  note: string;
}

const DUMMY_TRANSACTIONS: DummyTx[] = [
  {
    no: 1,
    datePdf: "01/11",
    dateExcel: "01-Nov-26",
    descPdf: ["TARIKAN ATM", "0421 / ATM KCU JAKARTA"],
    descExcel: "TARIKAN ATM KCU JAKARTA",
    debit: "1.250.000",
    credit: "",
    mutasiPdf: "1,250,000.00 DB",
    saldo: "46.249.876",
    classification: "Beban",
    note: "Tarikan ATM",
  },
  {
    no: 2,
    datePdf: "02/11",
    dateExcel: "02-Nov-26",
    descPdf: ["TRSF E-BANKING CR", "INV-2026/XI PT KARYA ABADI"],
    descExcel: "TRSF E-BANKING CR INV-2026/XI PT KARYA ABADI",
    debit: "",
    credit: "59.125.328",
    mutasiPdf: "59,125,328.00",
    saldo: "105.375.204",
    classification: "Pendapatan",
    note: "Pelunasan Invoice",
  },
  {
    no: 3,
    datePdf: "03/11",
    dateExcel: "03-Nov-26",
    descPdf: ["TRSF E-BANKING CR", "TERMIN 2 CV SINAR TERANG"],
    descExcel: "TRSF E-BANKING CR TERMIN 2 CV SINAR TERANG",
    debit: "",
    credit: "15.500.000",
    mutasiPdf: "15,500,000.00",
    saldo: "120.875.204",
    classification: "Pendapatan",
    note: "Pembayaran Termin",
  },
  {
    no: 4,
    datePdf: "04/11",
    dateExcel: "04-Nov-26",
    descPdf: ["TRSF E-BANKING DB", "PAYROLL NOV KARYAWAN"],
    descExcel: "TRSF E-BANKING DB PAYROLL NOV KARYAWAN",
    debit: "2.837.082",
    credit: "",
    mutasiPdf: "2,837,082.00 DB",
    saldo: "118.038.122",
    classification: "Beban",
    note: "Gaji Karyawan",
  },
  {
    no: 5,
    datePdf: "05/11",
    dateExcel: "05-Nov-26",
    descPdf: ["BIAYA ADM", "BIAYA ADMIN BULANAN"],
    descExcel: "BIAYA ADM BULANAN BANK",
    debit: "30.000",
    credit: "",
    mutasiPdf: "30,000.00 DB",
    saldo: "118.008.122",
    classification: "Beban",
    note: "Biaya Admin Bank",
  },
];

/**
 * Renders a crisp HiDPI HTML5 Canvas simulating a BCA e-Statement PDF with a live blue scan line.
 */
export function PdfDummyCanvas({
  className = "",
  width = 248,
  height = 290,
}: {
  className?: string;
  width?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Paper background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      // Header bar
      ctx.fillStyle = "#1e3a8a";
      ctx.font = "bold 11px Inter, system-ui, sans-serif";
      ctx.fillText("BANK STATEMENT", 10, 20);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 8px Inter, system-ui, sans-serif";
      ctx.fillText("REKENING GIRO", width - 78, 20);

      // Metadata box
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(10, 27, width - 20, 42);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 7px Inter, system-ui, sans-serif";
      ctx.fillText("PT NUSANTARA MAJU JAYA", 15, 38);
      ctx.fillStyle = "#475569";
      ctx.font = "6.5px Inter, system-ui, sans-serif";
      ctx.fillText("JL. SUDIRMAN KAV. 45", 15, 48);
      ctx.fillText("JAKARTA SELATAN 12930", 15, 58);

      ctx.fillStyle = "#334155";
      ctx.font = "6.5px monospace";
      ctx.fillText("NO. REK : 0123456789", width - 102, 38);
      ctx.fillText("PERIODE : NOV 2026", width - 102, 48);
      ctx.fillText("HALAMAN : 1/4", width - 102, 58);

      // Table Header
      const tableTop = 76;
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(10, tableTop, width - 20, 15);
      ctx.strokeStyle = "#94a3b8";
      ctx.strokeRect(10, tableTop, width - 20, 15);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 6.5px Inter, system-ui, sans-serif";
      ctx.fillText("TGL", 14, tableTop + 10);
      ctx.fillText("KETERANGAN", 38, tableTop + 10);
      ctx.fillText("MUTASI", 136, tableTop + 10);
      ctx.fillText("SALDO", 198, tableTop + 10);

      // SALDO AWAL row
      let y = tableTop + 25;
      ctx.fillStyle = "#334155";
      ctx.font = "6.5px monospace";
      ctx.fillText("01/11", 13, y);
      ctx.font = "bold 6.5px Inter, system-ui, sans-serif";
      ctx.fillText("SALDO AWAL", 38, y);
      ctx.font = "6.5px monospace";
      ctx.textAlign = "right";
      ctx.fillText("47,499,876.00", width - 13, y);
      ctx.textAlign = "left";

      // Animated active scan row
      const scanProgress = (elapsed * 0.45) % 1;
      const scanY = tableTop + 16 + scanProgress * (height - tableTop - 32);

      // Transaction rows
      y += 14;
      DUMMY_TRANSACTIONS.forEach((tx) => {
        const rowTop = y - 8;
        const rowHeight = 30;

        // Highlight row when scanner passes over it
        if (scanY >= rowTop && scanY <= rowTop + rowHeight) {
          ctx.fillStyle = "rgba(37, 99, 235, 0.08)";
          ctx.fillRect(10, rowTop, width - 20, rowHeight - 2);
        }

        ctx.fillStyle = "#475569";
        ctx.font = "6.5px monospace";
        ctx.fillText(tx.datePdf, 13, y);

        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 6.5px Inter, system-ui, sans-serif";
        ctx.fillText(tx.descPdf[0], 38, y);
        ctx.fillStyle = "#64748b";
        ctx.font = "6px Inter, system-ui, sans-serif";
        ctx.fillText(tx.descPdf[1], 38, y + 9);

        ctx.textAlign = "right";
        ctx.fillStyle = tx.mutasiPdf.includes("DB") ? "#be123c" : "#047857";
        ctx.font = "6.2px monospace";
        ctx.fillText(tx.mutasiPdf, 188, y);

        ctx.fillStyle = "#0f172a";
        ctx.fillText(tx.saldo, width - 13, y);
        ctx.textAlign = "left";

        // Subtle separator
        ctx.strokeStyle = "#f1f5f9";
        ctx.beginPath();
        ctx.moveTo(10, y + 15);
        ctx.lineTo(width - 10, y + 15);
        ctx.stroke();

        y += rowHeight;
      });

      // Laser scanner beam
      const grad = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 4);
      grad.addColorStop(0, "rgba(37, 99, 235, 0)");
      grad.addColorStop(0.8, "rgba(37, 99, 235, 0.16)");
      grad.addColorStop(1, "rgba(37, 99, 235, 0.65)");
      ctx.fillStyle = grad;
      ctx.fillRect(10, scanY - 12, width - 20, 14);

      ctx.fillStyle = "#2563eb";
      ctx.fillRect(10, scanY, width - 20, 1.5);

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", height: "auto", aspectRatio: `${width} / ${height}` }}
      className={`block ${className}`}
    />
  );
}

/**
 * Renders a crisp HiDPI HTML5 Canvas simulating the Accounting Excel (.xlsx) output
 * with pastel blue merged headers, yellow SALDO AWAL row, dynamic formulas, and smooth horizontal pan.
 */
export function ExcelDummyCanvas({
  className = "",
  width = 248,
  height = 290,
}: {
  className?: string;
  width?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    // Virtual wide spreadsheet columns so all 8 accounting columns stay crisp and readable
    const cols = [
      { key: "no", label: "No.", w: 28 },
      { key: "tgl", label: "Tanggal", w: 50 },
      { key: "desc", label: "Deskripsi", w: 138 },
      { key: "debit", label: "Debit", w: 58 },
      { key: "kredit", label: "Kredit", w: 58 },
      { key: "saldo", label: "Saldo", w: 66 },
      { key: "klas", label: "Klasifikasi Akun", w: 72 },
      { key: "ket", label: "Keterangan", w: 86 },
    ];
    const totalSheetWidth = cols.reduce((acc, c) => acc + c.w, 0);
    const maxScrollX = Math.max(0, totalSheetWidth - width + 16);

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Sheet background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      // Formula bar at top of Excel preview
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, width, 24);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 24);
      ctx.lineTo(width, 24);
      ctx.stroke();

      ctx.fillStyle = "#1e3a8a";
      ctx.font = "bold 8px monospace";
      ctx.fillText("fx", 8, 15);
      ctx.fillStyle = "#334155";
      ctx.font = "8px monospace";
      const activeRowIdx = Math.floor(elapsed * 0.7) % DUMMY_TRANSACTIONS.length;
      const excelRowNum = 4 + activeRowIdx;
      ctx.fillText(`=F${excelRowNum - 1}-D${excelRowNum}+E${excelRowNum}`, 26, 15);

      // Smooth sinusoidal horizontal pan across the 8 columns
      const panFactor = (1 - Math.cos(elapsed * 0.55)) / 2; // 0..1..0
      const scrollX = panFactor * maxScrollX;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 25, width, height - 46);
      ctx.clip();
      ctx.translate(8 - scrollX, 32);

      // 1. Merged Table Header (Rows 1 & 2) - Fill #D9E1F2, Text #1F4E78
      const h1 = 18;
      const h2 = 18;
      const headerH = h1 + h2;
      ctx.fillStyle = "#D9E1F2";
      ctx.fillRect(0, 0, totalSheetWidth, headerH);

      let cx = 0;
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 0.7;

      // Draw merged header cells
      cols.forEach((col, i) => {
        if (i === 3) {
          // Merged "Mutasi" across Debit + Kredit
          const mutasiW = cols[3].w + cols[4].w;
          ctx.strokeRect(cx, 0, mutasiW, h1);
          ctx.strokeRect(cx, h1, cols[3].w, h2);
          ctx.strokeRect(cx + cols[3].w, h1, cols[4].w, h2);

          ctx.fillStyle = "#1F4E78";
          ctx.font = "bold 7.5px Inter, system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Mutasi", cx + mutasiW / 2, 12);
          ctx.fillText("Debit", cx + cols[3].w / 2, h1 + 12);
          ctx.fillText("Kredit", cx + cols[3].w + cols[4].w / 2, h1 + 12);
          ctx.textAlign = "left";
        } else if (i !== 4) {
          ctx.strokeRect(cx, 0, col.w, headerH);
          ctx.fillStyle = "#1F4E78";
          ctx.font = "bold 7.5px Inter, system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(col.label, cx + col.w / 2, headerH / 2 + 3);
          ctx.textAlign = "left";
        }
        cx += col.w;
      });

      // 2. Opening Balance Row (Row 3) - Fill #FFF2CC
      const rowH = 26;
      const openY = headerH;
      ctx.fillStyle = "#FFF2CC";
      ctx.fillRect(0, openY, totalSheetWidth, rowH);
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeRect(0, openY, totalSheetWidth, rowH);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 7.5px Inter, system-ui, sans-serif";
      ctx.fillText("SALDO AWAL", 6, openY + 16);

      // Opening balance value in Saldo column (index 5)
      const saldoX = cols.slice(0, 5).reduce((acc, c) => acc + c.w, 0);
      ctx.font = "bold 7.5px monospace";
      ctx.textAlign = "right";
      ctx.fillText("47.499.876", saldoX + cols[5].w - 5, openY + 16);
      ctx.textAlign = "left";

      // 3. Transaction Data Rows (Row 4+)
      DUMMY_TRANSACTIONS.forEach((tx, idx) => {
        const ry = openY + rowH + idx * rowH;
        const isActive = idx === activeRowIdx;

        ctx.fillStyle = isActive
          ? "#eff6ff"
          : idx % 2 === 0
            ? "#ffffff"
            : "#f8fafc";
        ctx.fillRect(0, ry, totalSheetWidth, rowH);

        let rx = 0;
        cols.forEach((col) => {
          ctx.strokeStyle = "#e2e8f0";
          ctx.strokeRect(rx, ry, col.w, rowH);

          ctx.fillStyle = "#0f172a";
          if (col.key === "no") {
            ctx.font = "7.5px monospace";
            ctx.textAlign = "center";
            ctx.fillText(String(tx.no), rx + col.w / 2, ry + 16);
          } else if (col.key === "tgl") {
            ctx.font = "7px monospace";
            ctx.textAlign = "center";
            ctx.fillText(tx.dateExcel, rx + col.w / 2, ry + 16);
          } else if (col.key === "desc") {
            ctx.font = "7px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            const clipped =
              tx.descExcel.length > 25
                ? `${tx.descExcel.slice(0, 24)}…`
                : tx.descExcel;
            ctx.fillText(clipped, rx + 5, ry + 16);
          } else if (col.key === "debit" && tx.debit) {
            ctx.fillStyle = "#be123c";
            ctx.font = "7.2px monospace";
            ctx.textAlign = "right";
            ctx.fillText(tx.debit, rx + col.w - 5, ry + 16);
          } else if (col.key === "kredit" && tx.credit) {
            ctx.fillStyle = "#047857";
            ctx.font = "7.2px monospace";
            ctx.textAlign = "right";
            ctx.fillText(tx.credit, rx + col.w - 5, ry + 16);
          } else if (col.key === "saldo") {
            ctx.fillStyle = "#0f172a";
            ctx.font = "bold 7.2px monospace";
            ctx.textAlign = "right";
            ctx.fillText(tx.saldo, rx + col.w - 5, ry + 16);
          } else if (col.key === "klas") {
            // Pill badge for dropdown classification
            const isPendapatan = tx.classification === "Pendapatan";
            ctx.fillStyle = isPendapatan ? "#dcfce7" : "#fee2e2";
            ctx.fillRect(rx + 5, ry + 6, col.w - 10, 14);
            ctx.fillStyle = isPendapatan ? "#166534" : "#991b1b";
            ctx.font = "bold 6.8px Inter, system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(tx.classification, rx + col.w / 2, ry + 15.5);
          } else if (col.key === "ket") {
            ctx.fillStyle = "#334155";
            ctx.font = "7px Inter, system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.fillText(tx.note, rx + 5, ry + 16);
          }

          ctx.textAlign = "left";
          rx += col.w;
        });

        // Active cell border highlight on Saldo formula cell
        if (isActive) {
          ctx.strokeStyle = "#1d4ed8";
          ctx.lineWidth = 1.4;
          ctx.strokeRect(saldoX + 0.5, ry + 0.5, cols[5].w - 1, rowH - 1);
          ctx.lineWidth = 0.7;
        }
      });

      ctx.restore();

      // Bottom Excel Sheet Tab Bar
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(0, height - 20, width, 20);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(8, height - 20, 88, 17);
      ctx.fillStyle = "#047857";
      ctx.fillRect(8, height - 4, 88, 2);
      ctx.font = "bold 7px Inter, system-ui, sans-serif";
      ctx.fillText("Mutasi Rekening", 16, height - 8);

      // Scrollbar thumb indicator
      const trackW = width - 112;
      const thumbW = Math.max(24, trackW * (width / totalSheetWidth));
      const thumbX = 104 + panFactor * (trackW - thumbW);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(thumbX, height - 11, thumbW, 4);

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", height: "auto", aspectRatio: `${width} / ${height}` }}
      className={`block ${className}`}
    />
  );
}
