import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { formatCurrency, formatDateShort } from "@/lib/format";
import {
  formatTerbilangRupiah,
  type PettyCashLedgerRow,
} from "@/lib/petty-cash/ledger";
import type {
  PettyCashPdfSettings,
  PettyCashVault,
  PettyCashVoucherWithItems,
} from "@/types/database";

function getPageDimensions(
  paperSize: PettyCashPdfSettings["paper_size"],
  orientation: PettyCashPdfSettings["orientation"]
): [number, number] {
  const base =
    paperSize === "A5"
      ? PageSizes.A5
      : paperSize === "LETTER"
        ? PageSizes.Letter
        : PageSizes.A4;
  return orientation === "LANDSCAPE" ? [base[1], base[0]] : [base[0], base[1]];
}

function getPalette(preset: PettyCashPdfSettings["style_preset"]) {
  if (preset === "ACCENT_BLUE") {
    return {
      primary: rgb(19 / 255, 27 / 255, 43 / 255), // #131B2B
      accent: rgb(47 / 255, 74 / 255, 99 / 255), // #2F4A63
      headerBg: rgb(217 / 255, 232 / 255, 245 / 255), // soft ice blue
      zebraBg: rgb(244 / 255, 248 / 255, 251 / 255),
      border: rgb(166 / 255, 200 / 255, 226 / 255),
      muted: rgb(91 / 255, 145 / 255, 163 / 255),
      totalBg: rgb(207 / 255, 234 / 255, 224 / 255), // #CFEAE0
    };
  }
  return {
    primary: rgb(0.1, 0.1, 0.1),
    accent: rgb(0.2, 0.2, 0.2),
    headerBg: rgb(0.93, 0.93, 0.93),
    zebraBg: rgb(0.97, 0.97, 0.97),
    border: rgb(0.45, 0.45, 0.45),
    muted: rgb(0.4, 0.4, 0.4),
    totalBg: rgb(0.94, 0.94, 0.94),
  };
}

function safeText(text: string | null | undefined, maxLen = 120): string {
  if (!text) return "";
  // Strip non-WinAnsi characters so StandardFonts Helvetica never throws
  return text
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

async function drawCompanyHeader(params: {
  doc: PDFDocument;
  page: PDFPage;
  settings: PettyCashPdfSettings;
  fontBold: PDFFont;
  fontRegular: PDFFont;
  fontItalic: PDFFont;
  margin: number;
  width: number;
  startY: number;
}): Promise<number> {
  const {
    doc,
    page,
    settings,
    fontBold,
    fontRegular,
    fontItalic,
    margin,
    width,
    startY,
  } = params;
  const pal = getPalette(settings.style_preset);

  let textX = margin;
  let logoBottomY = startY;

  if (settings.show_logo && settings.logo_data_url) {
    try {
      const m = settings.logo_data_url.match(
        /^data:image\/(png|jpe?g);base64,(.+)$/i
      );
      if (m) {
        const bytes = Buffer.from(m[2], "base64");
        const img =
          m[1].toLowerCase() === "png"
            ? await doc.embedPng(bytes)
            : await doc.embedJpg(bytes);
        const maxH = 42;
        const scale = Math.min(maxH / img.height, 84 / img.width);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        page.drawImage(img, {
          x: margin,
          y: startY - drawH,
          width: drawW,
          height: drawH,
        });
        textX = margin + drawW + 12;
        logoBottomY = startY - drawH;
      }
    } catch {
      // Ignore malformed logo data URL gracefully
    }
  }

  let y = startY - 11;
  page.drawText(safeText(settings.company_name, 80), {
    x: textX,
    y,
    size: 13,
    font: fontBold,
    color: pal.primary,
  });

  if (settings.tagline) {
    y -= 12;
    page.drawText(safeText(settings.tagline, 100), {
      x: textX,
      y,
      size: 8.5,
      font: fontItalic,
      color: pal.muted,
    });
  }

  const subLines = [settings.address, settings.contact_info, settings.npwp ? `NPWP: ${settings.npwp}` : null]
    .filter(Boolean)
    .map((s) => safeText(s, 110));

  for (const line of subLines) {
    y -= 10;
    page.drawText(line, {
      x: textX,
      y,
      size: 7.5,
      font: fontRegular,
      color: pal.muted,
    });
  }

  const dividerY = Math.min(y, logoBottomY) - 8;
  page.drawLine({
    start: { x: margin, y: dividerY },
    end: { x: width - margin, y: dividerY },
    thickness: 1.4,
    color: pal.accent,
  });

  return dividerY - 14;
}

function drawFooter(params: {
  page: PDFPage;
  settings: PettyCashPdfSettings;
  fontRegular: PDFFont;
  margin: number;
  width: number;
}) {
  const { page, settings, fontRegular, margin, width } = params;
  if (!settings.show_footer) return;
  const pal = getPalette(settings.style_preset);
  const note = safeText(
    settings.footer_note || "Dicetak melalui AnyConverter Petty Cash",
    120
  );
  page.drawText(note, {
    x: margin,
    y: 22,
    size: 7.5,
    font: fontRegular,
    color: pal.muted,
  });
  page.drawText(`Dicetak: ${new Date().toISOString().slice(0, 10)}`, {
    x: width - margin - 88,
    y: 22,
    size: 7.5,
    font: fontRegular,
    color: pal.muted,
  });
}

export async function generatePettyCashVoucherPdf(params: {
  vault: PettyCashVault;
  voucher: PettyCashVoucherWithItems;
  settings: PettyCashPdfSettings;
}): Promise<Buffer> {
  const { vault, voucher, settings } = params;
  const doc = await PDFDocument.create();
  const [width, height] = getPageDimensions(
    settings.paper_size,
    settings.orientation
  );
  const page = doc.addPage([width, height]);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const pal = getPalette(settings.style_preset);
  const margin = 36;
  const contentWidth = width - margin * 2;

  let y = await drawCompanyHeader({
    doc,
    page,
    settings,
    fontBold,
    fontRegular,
    fontItalic,
    margin,
    width,
    startY: height - margin,
  });

  // Title: RINCIAN PENGELUARAN / PENERIMAAN + Nama Brankas
  const vaultLabel = vault.name.trim().toUpperCase();
  const baseTitle =
    voucher.direction === "IN" ? "RINCIAN PENERIMAAN" : "RINCIAN PENGELUARAN";
  const title = safeText(
    vaultLabel ? `${baseTitle} ${vaultLabel}` : baseTitle,
    72
  );
  let titleSize = 13;
  while (
    titleSize > 9 &&
    fontBold.widthOfTextAtSize(title, titleSize) > contentWidth
  ) {
    titleSize -= 0.5;
  }
  const titleWidth = fontBold.widthOfTextAtSize(title, titleSize);
  page.drawText(title, {
    x: (width - titleWidth) / 2,
    y,
    size: titleSize,
    font: fontBold,
    color: pal.primary,
  });
  y -= 18;

  // Meta grid (2 columns)
  const leftMeta = [
    `Tanggal : ${formatDateShort(voucher.voucher_date)}`,
    `Brankas : ${safeText(vault.name, 40)}`,
    `Keperluan : ${safeText(voucher.general_description, 55)}`,
  ];
  const rightMeta = [
    `Nomor : ${safeText(voucher.voucher_no, 36)}`,
    `Jenis : ${voucher.direction === "IN" ? "Kas Masuk" : "Kas Keluar"}`,
  ];
  if (settings.show_budget_code && voucher.budget_code) {
    rightMeta.push(`Kode Anggaran : ${safeText(voucher.budget_code, 28)}`);
  }
  if (settings.show_classification && voucher.account_classification) {
    rightMeta.push(`Akun : ${safeText(voucher.account_classification, 28)}`);
  }

  const metaStartY = y;
  leftMeta.forEach((line, i) => {
    page.drawText(line, {
      x: margin,
      y: metaStartY - i * 13,
      size: 9,
      font: fontRegular,
      color: pal.primary,
    });
  });
  rightMeta.forEach((line, i) => {
    page.drawText(line, {
      x: margin + contentWidth * 0.55,
      y: metaStartY - i * 13,
      size: 9,
      font: fontRegular,
      color: pal.primary,
    });
  });

  y = metaStartY - Math.max(leftMeta.length, rightMeta.length) * 13 - 10;

  // Voucher Items Table
  const colNoW = 34;
  const colAmtW = 125;
  const colDescW = contentWidth - colNoW - colAmtW;
  const rowH = 20;

  // Header Row
  page.drawRectangle({
    x: margin,
    y: y - rowH,
    width: contentWidth,
    height: rowH,
    color: pal.headerBg,
    borderColor: pal.border,
    borderWidth: 0.8,
  });
  page.drawText("NO", {
    x: margin + 10,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: pal.primary,
  });
  page.drawText("DESKRIPSI BARANG / PEMBELIAN", {
    x: margin + colNoW + 8,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: pal.primary,
  });
  page.drawText("NOMINAL", {
    x: margin + colNoW + colDescW + colAmtW - 52,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: pal.primary,
  });
  y -= rowH;

  const totalRows = Math.max(settings.min_voucher_rows, voucher.items.length);
  for (let i = 0; i < totalRows; i++) {
    const item = voucher.items[i];
    page.drawRectangle({
      x: margin,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      color: i % 2 === 1 ? pal.zebraBg : undefined,
      borderColor: pal.border,
      borderWidth: 0.6,
    });
    // Vertical dividers
    page.drawLine({
      start: { x: margin + colNoW, y },
      end: { x: margin + colNoW, y: y - rowH },
      thickness: 0.6,
      color: pal.border,
    });
    page.drawLine({
      start: { x: margin + colNoW + colDescW, y },
      end: { x: margin + colNoW + colDescW, y: y - rowH },
      thickness: 0.6,
      color: pal.border,
    });

    if (item) {
      page.drawText(String(i + 1), {
        x: margin + 13,
        y: y - 14,
        size: 8.5,
        font: fontRegular,
        color: pal.primary,
      });
      page.drawText(safeText(item.description, 65), {
        x: margin + colNoW + 8,
        y: y - 14,
        size: 8.5,
        font: fontRegular,
        color: pal.primary,
      });
      const amtText = formatCurrency(item.amount, {
        currency: "Rp",
        showCurrency: true,
      }).replace(/^Rp /, "Rp ");
      const amtW = fontRegular.widthOfTextAtSize(amtText, 8.5);
      page.drawText(amtText, {
        x: margin + contentWidth - amtW - 8,
        y: y - 14,
        size: 8.5,
        font: fontRegular,
        color: pal.primary,
      });
    }
    y -= rowH;
  }

  // TOTAL Row
  page.drawRectangle({
    x: margin,
    y: y - rowH,
    width: contentWidth,
    height: rowH,
    color: pal.totalBg,
    borderColor: pal.border,
    borderWidth: 0.8,
  });
  page.drawText("TOTAL", {
    x: margin + colNoW + 8,
    y: y - 14,
    size: 9,
    font: fontBold,
    color: pal.primary,
  });
  const totalFormatted = `Rp ${formatCurrency(voucher.total_amount)}`;
  const totalW = fontBold.widthOfTextAtSize(totalFormatted, 9);
  page.drawText(totalFormatted, {
    x: margin + contentWidth - totalW - 8,
    y: y - 14,
    size: 9,
    font: fontBold,
    color: pal.primary,
  });
  y -= rowH + 10;

  // Terbilang
  const terbilang = safeText(
    `Terbilang: ${formatTerbilangRupiah(Number(voucher.total_amount))}`,
    105
  );
  page.drawText(terbilang, {
    x: margin,
    y,
    size: 8,
    font: fontItalic,
    color: pal.muted,
  });
  y -= 28;

  // Signature block
  const sigLeftX = margin + 24;
  const sigRightX = width - margin - 140;
  page.drawText(safeText(settings.created_by_label || "Dibuat oleh", 30), {
    x: sigLeftX,
    y,
    size: 9,
    font: fontRegular,
    color: pal.primary,
  });
  page.drawText(safeText(settings.approved_by_label || "Disetujui oleh", 30), {
    x: sigRightX,
    y,
    size: 9,
    font: fontRegular,
    color: pal.primary,
  });

  // Embed Creator & Approver Digital Signatures if present
  const sigImgTopY = y - 4;
  const embedSig = async (dataUrl: string | null | undefined, xPos: number) => {
    if (!dataUrl) return;
    try {
      const m = dataUrl.match(/^data:image\/(png|jpe?g);base64,(.+)$/i);
      if (!m) return;
      const bytes = Buffer.from(m[2], "base64");
      const img =
        m[1].toLowerCase() === "png"
          ? await doc.embedPng(bytes)
          : await doc.embedJpg(bytes);
      const scale = Math.min(96 / img.width, 36 / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      page.drawImage(img, {
        x: xPos,
        y: sigImgTopY - drawH,
        width: drawW,
        height: drawH,
      });
    } catch {
      // Ignore malformed signature image
    }
  };
  await embedSig(voucher.creator_signature_data_url, sigLeftX);
  await embedSig(voucher.approver_signature_data_url, sigRightX);

  y -= 44;
  page.drawLine({
    start: { x: sigLeftX - 10, y },
    end: { x: sigLeftX + 110, y },
    thickness: 0.7,
    color: pal.border,
  });
  page.drawLine({
    start: { x: sigRightX - 10, y },
    end: { x: sigRightX + 110, y },
    thickness: 0.7,
    color: pal.border,
  });

  y -= 12;
  page.drawText(safeText(voucher.created_by_name || "( ........................ )", 35), {
    x: sigLeftX,
    y,
    size: 8.5,
    font: fontBold,
    color: pal.primary,
  });
  page.drawText(safeText(voucher.approved_by_name || "( ........................ )", 35), {
    x: sigRightX,
    y,
    size: 8.5,
    font: fontBold,
    color: pal.primary,
  });

  drawFooter({ page, settings, fontRegular, margin, width });

  // Page 2+: Lampiran Foto Bukti (2x2 grid per page)
  const attachments = (voucher.attachments ?? []).filter(Boolean);
  if (attachments.length > 0) {
    const cols = 2;
    const rowsPerPage = 2;
    const perPage = cols * rowsPerPage;
    const gap = 14;
    const headerReserve = 66;
    const footerReserve = 42;
    const cellW = (contentWidth - gap) / cols;
    const cellH =
      (height - margin - headerReserve - footerReserve - gap) / rowsPerPage;

    for (let pIdx = 0; pIdx < attachments.length; pIdx += perPage) {
      const attPage = doc.addPage([width, height]);
      const pageNum = Math.floor(pIdx / perPage) + 2;
      let topY = height - margin;

      attPage.drawText(
        `LAMPIRAN FOTO BUKTI — ${safeText(voucher.voucher_no, 36)} (Hal. ${pageNum})`,
        {
          x: margin,
          y: topY - 12,
          size: 11,
          font: fontBold,
          color: pal.primary,
        }
      );
      attPage.drawText(
        `${safeText(settings.company_name, 55)} • Tanggal: ${formatDateShort(voucher.voucher_date)} • Total: Rp ${formatCurrency(voucher.total_amount)}`,
        {
          x: margin,
          y: topY - 26,
          size: 8,
          font: fontRegular,
          color: pal.muted,
        }
      );
      attPage.drawLine({
        start: { x: margin, y: topY - 34 },
        end: { x: width - margin, y: topY - 34 },
        thickness: 1,
        color: pal.accent,
      });

      const gridTopY = topY - 46;
      const slice = attachments.slice(pIdx, pIdx + perPage);

      for (let i = 0; i < slice.length; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const boxX = margin + col * (cellW + gap);
        const boxTopY = gridTopY - row * (cellH + gap);
        const boxY = boxTopY - cellH;

        attPage.drawRectangle({
          x: boxX,
          y: boxY,
          width: cellW,
          height: cellH,
          borderColor: pal.border,
          borderWidth: 0.8,
          color: rgb(0.99, 0.99, 0.99),
        });

        attPage.drawText(`Foto Bukti #${pIdx + i + 1}`, {
          x: boxX + 8,
          y: boxTopY - 14,
          size: 8,
          font: fontBold,
          color: pal.muted,
        });

        try {
          const m = slice[i].match(
            /^data:image\/(png|jpe?g);base64,(.+)$/i
          );
          if (m) {
            const imgBytes = Buffer.from(m[2], "base64");
            const img =
              m[1].toLowerCase() === "png"
                ? await doc.embedPng(imgBytes)
                : await doc.embedJpg(imgBytes);
            const pad = 10;
            const availW = cellW - pad * 2;
            const availH = cellH - 26 - pad;
            const scale = Math.min(availW / img.width, availH / img.height);
            const drawW = img.width * scale;
            const drawH = img.height * scale;
            const drawX = boxX + (cellW - drawW) / 2;
            const drawY = boxY + pad + (availH - drawH) / 2;
            attPage.drawImage(img, {
              x: drawX,
              y: drawY,
              width: drawW,
              height: drawH,
            });
          }
        } catch {
          attPage.drawText("(Gambar tidak dapat dimuat)", {
            x: boxX + 12,
            y: boxY + cellH / 2,
            size: 8,
            font: fontItalic,
            color: pal.muted,
          });
        }
      }

      drawFooter({
        page: attPage,
        settings,
        fontRegular,
        margin,
        width,
      });
    }
  }

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

export async function generatePettyCashLedgerPdf(params: {
  vault: PettyCashVault;
  rows: PettyCashLedgerRow[];
  settings: PettyCashPdfSettings;
  periodLabel: string;
}): Promise<Buffer> {
  const { vault, rows, settings, periodLabel } = params;
  const doc = await PDFDocument.create();
  const [width, height] = getPageDimensions(
    settings.paper_size,
    settings.orientation
  );
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const pal = getPalette(settings.style_preset);
  const margin = 30;
  const contentWidth = width - margin * 2;

  let page = doc.addPage([width, height]);
  let y = await drawCompanyHeader({
    doc,
    page,
    settings,
    fontBold,
    fontRegular,
    fontItalic,
    margin,
    width,
    startY: height - margin,
  });

  page.drawText(`REKAP BUKU KAS PETTY CASH — ${safeText(vault.name.toUpperCase(), 45)}`, {
    x: margin,
    y,
    size: 11,
    font: fontBold,
    color: pal.primary,
  });
  y -= 13;
  page.drawText(
    `Periode/Filter: ${safeText(periodLabel, 65)} | Saldo Awal Brankas: Rp ${formatCurrency(vault.opening_balance)}`,
    {
      x: margin,
      y,
      size: 8,
      font: fontRegular,
      color: pal.muted,
    }
  );
  y -= 16;

  // Columns
  const cols: Array<{ key: string; label: string; w: number; align?: "right" | "center" }> = [
    { key: "no", label: "No", w: 22, align: "center" },
    { key: "date", label: "Tanggal", w: 54 },
    { key: "voucher_no", label: "No. Bukti", w: 72 },
    { key: "desc", label: "Deskripsi", w: 120 },
  ];
  if (settings.show_budget_code) {
    cols.push({ key: "budget", label: "Kode", w: 46 });
  }
  if (settings.show_classification) {
    cols.push({ key: "class", label: "Akun", w: 52 });
  }
  cols.push(
    { key: "in", label: "Masuk", w: 66, align: "right" },
    { key: "out", label: "Keluar", w: 66, align: "right" },
    { key: "bal", label: "Saldo", w: 72, align: "right" }
  );

  // Scale widths to fit contentWidth
  const rawTotalW = cols.reduce((a, c) => a + c.w, 0);
  const scale = contentWidth / rawTotalW;
  const scaledCols = cols.map((c) => ({ ...c, w: c.w * scale }));

  const drawTableHeader = (targetPage: PDFPage, topY: number) => {
    const h = 18;
    targetPage.drawRectangle({
      x: margin,
      y: topY - h,
      width: contentWidth,
      height: h,
      color: pal.headerBg,
      borderColor: pal.border,
      borderWidth: 0.7,
    });
    let cx = margin;
    for (const c of scaledCols) {
      targetPage.drawText(c.label, {
        x: cx + 4,
        y: topY - 12,
        size: 7.5,
        font: fontBold,
        color: pal.primary,
      });
      cx += c.w;
    }
    return topY - h;
  };

  y = drawTableHeader(page, y);
  const rowH = 17;

  for (let i = 0; i < rows.length; i++) {
    if (y - rowH < 48) {
      drawFooter({ page, settings, fontRegular, margin, width });
      page = doc.addPage([width, height]);
      y = height - margin;
      y = drawTableHeader(page, y);
    }

    const r = rows[i];
    page.drawRectangle({
      x: margin,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      color: i % 2 === 1 ? pal.zebraBg : undefined,
      borderColor: pal.border,
      borderWidth: 0.4,
    });

    const cellVals: Record<string, string> = {
      no: r.row_index !== null ? String(r.row_index) : "-",
      date: formatDateShort(r.voucher_date),
      voucher_no: safeText(r.voucher_no, 18),
      desc: safeText(r.general_description, 28),
      budget: safeText(r.budget_code || "-", 12),
      class: safeText(r.account_classification || "-", 12),
      in: r.amount_in > 0 ? formatCurrency(r.amount_in) : "-",
      out: r.amount_out > 0 ? formatCurrency(r.amount_out) : "-",
      bal:
        r.running_balance !== null ? formatCurrency(r.running_balance) : "-",
    };

    let cx = margin;
    for (const c of scaledCols) {
      const txt = cellVals[c.key] ?? "";
      const tw = fontRegular.widthOfTextAtSize(txt, 7);
      const tx =
        c.align === "right"
          ? cx + c.w - tw - 4
          : c.align === "center"
            ? cx + (c.w - tw) / 2
            : cx + 4;
      page.drawText(txt, {
        x: tx,
        y: y - 12,
        size: 7,
        font: c.key === "bal" ? fontBold : fontRegular,
        color: pal.primary,
      });
      cx += c.w;
    }

    y -= rowH;
  }

  drawFooter({ page, settings, fontRegular, margin, width });
  const bytes = await doc.save();
  return Buffer.from(bytes);
}
