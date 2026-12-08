import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetPettyCashPdfSettings,
  localListPettyCashVaults,
  localListPettyCashVouchers,
} from "@/lib/local-store";
import { computePettyCashLedger } from "@/lib/petty-cash/ledger";
import {
  generatePettyCashLedgerPdf,
  generatePettyCashVoucherPdf,
} from "@/lib/exporters/petty-cash-pdf";
import type {
  PettyCashItem,
  PettyCashPdfSettings,
  PettyCashVault,
  PettyCashVoucher,
  PettyCashVoucherWithItems,
} from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { workspace } = await requireWorkspace();
    if (!isWorkspacePro(workspace)) {
      return NextResponse.json(
        { error: "Fitur Petty Cash PDF hanya tersedia untuk akun Pro." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") === "voucher" ? "voucher" : "ledger";
    const vaultId = url.searchParams.get("vaultId") || "";
    const voucherId = url.searchParams.get("voucherId") || "";
    const includeApprover = url.searchParams.get("includeApprover") !== "0";
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const direction = url.searchParams.get("direction") || "ALL";
    const classification = url.searchParams.get("classification") || "ALL";
    const dateFrom = url.searchParams.get("dateFrom") || "";
    const dateTo = url.searchParams.get("dateTo") || "";

    let vault: PettyCashVault | null = null;
    let vouchers: PettyCashVoucherWithItems[] = [];
    let settings: PettyCashPdfSettings | null = null;

    if (isLocalDevMode()) {
      vault = localListPettyCashVaults().find((v) => v.id === vaultId) ?? null;
      vouchers = vault ? localListPettyCashVouchers(vault.id) : [];
      settings = localGetPettyCashPdfSettings();
    } else {
      const supabase = await createClient();
      const [{ data: vData }, { data: sData }] = await Promise.all([
        supabase
          .from("petty_cash_vaults")
          .select("*")
          .eq("id", vaultId)
          .eq("workspace_id", workspace.id)
          .maybeSingle(),
        supabase
          .from("petty_cash_pdf_settings")
          .select("*")
          .eq("workspace_id", workspace.id)
          .maybeSingle(),
      ]);

      vault = (vData as PettyCashVault | null) ?? null;
      if (vault) {
        const { data: vcData } = await supabase
          .from("petty_cash_vouchers")
          .select("*")
          .eq("vault_id", vault.id)
          .eq("workspace_id", workspace.id)
          .order("voucher_date", { ascending: true });

        const rawVouchers = (vcData ?? []) as PettyCashVoucher[];
        const vcIds = rawVouchers.map((v) => v.id);
        let items: PettyCashItem[] = [];
        if (vcIds.length > 0) {
          const { data: itData } = await supabase
            .from("petty_cash_items")
            .select("*")
            .in("voucher_id", vcIds)
            .order("row_number", { ascending: true });
          items = (itData ?? []) as PettyCashItem[];
        }
        const byVoucher = new Map<string, PettyCashItem[]>();
        for (const it of items) {
          const arr = byVoucher.get(it.voucher_id) ?? [];
          arr.push(it);
          byVoucher.set(it.voucher_id, arr);
        }
        vouchers = rawVouchers.map((v) => ({
          ...v,
          items: byVoucher.get(v.id) ?? [],
        }));
      }

      settings = (sData as PettyCashPdfSettings | null) ?? {
        id: "default",
        workspace_id: workspace.id,
        company_name: workspace.name || "PT. SENTOSA AIR SOLUSINDO",
        tagline: "Delivering new solutions your best liquid asset",
        logo_data_url: workspace.logo_data_url ?? null,
        show_logo: true,
        address: null,
        contact_info: null,
        npwp: null,
        footer_note: "Dokumen sah jika ditandatangani oleh pembuat dan penyetuju.",
        show_footer: true,
        paper_size: "A4",
        orientation: "PORTRAIT",
        style_preset: "INK_FRIENDLY",
        show_budget_code: true,
        show_classification: true,
        min_voucher_rows: 6,
        created_by_label: "Dibuat oleh",
        approved_by_label: "Disetujui oleh",
        updated_at: new Date().toISOString(),
      };
    }

    if (!vault || !settings) {
      return NextResponse.json(
        { error: "Brankas Petty Cash tidak ditemukan." },
        { status: 404 }
      );
    }

    if (mode === "voucher") {
      const target = vouchers.find((v) => v.id === voucherId);
      if (!target) {
        return NextResponse.json(
          { error: "Bukti Petty Cash tidak ditemukan." },
          { status: 404 }
        );
      }
      const pdfBuf = await generatePettyCashVoucherPdf({
        vault,
        voucher: target,
        settings,
        includeApproverSignature: includeApprover,
      });
      const safeVault = vault.name.replace(/[^a-zA-Z0-9_-]+/g, "_");
      const safeNo = target.voucher_no.replace(/[^a-zA-Z0-9_-]+/g, "_");
      const kind = target.direction === "IN" ? "Penerimaan" : "Pengeluaran";
      return new NextResponse(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Rincian_${kind}_${safeVault}_${safeNo}.pdf"`,
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    const ledger = computePettyCashLedger(vault.opening_balance, vouchers);
    const filteredRows = ledger.rows.filter((r) => {
      if (r.status === "DRAFT") return false;
      if (direction !== "ALL" && r.direction !== direction) return false;
      if (
        classification !== "ALL" &&
        (r.account_classification ?? "") !== classification
      ) {
        return false;
      }
      if (dateFrom && r.voucher_date < dateFrom) return false;
      if (dateTo && r.voucher_date > dateTo) return false;
      if (q) {
        const hay = `${r.voucher_no} ${r.general_description} ${r.budget_code ?? ""} ${r.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const periodLabel =
      dateFrom || dateTo
        ? `${dateFrom || "..."} s/d ${dateTo || "..."}`
        : "Semua Periode";

    const pdfBuf = await generatePettyCashLedgerPdf({
      vault,
      rows: filteredRows,
      settings,
      periodLabel,
    });

    const safeVault = vault.name.replace(/[^a-zA-Z0-9_-]+/g, "_");
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Rekap_Petty_Cash_${safeVault}.pdf"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    console.error("Petty Cash PDF export error:", err);
    return NextResponse.json(
      { error: "Gagal membuat dokumen PDF Petty Cash." },
      { status: 500 }
    );
  }
}
