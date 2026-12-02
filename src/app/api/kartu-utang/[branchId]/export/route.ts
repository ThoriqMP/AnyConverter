import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetDebtBranch } from "@/lib/local-store";
import {
  generateKartuUtangExcelBuffer,
  type KartuUtangExportMode,
} from "@/lib/exporters/kartu-utang-excel";
import type { DebtBranch, DebtTransaction, DebtVendor } from "@/types/database";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ branchId: string }> }
) {
  try {
    const { workspace } = await requireWorkspace();
    if (!isWorkspacePro(workspace)) {
      return NextResponse.json(
        { error: "Fitur Kartu Utang hanya tersedia untuk akun Pro." },
        { status: 403 }
      );
    }
    const { branchId } = await context.params;
    const url = new URL(request.url);
    const modeParam = url.searchParams.get("mode");
    const mode: KartuUtangExportMode =
      modeParam === "dashboard" ? "dashboard" : "full";

    let branch: DebtBranch | null = null;
    let vendors: DebtVendor[] = [];
    let transactions: DebtTransaction[] = [];

    if (isLocalDevMode()) {
      const data = localGetDebtBranch(branchId);
      if (data) {
        branch = data.branch;
        vendors = data.vendors;
        transactions = data.transactions;
      }
    } else {
      const supabase = await createClient();
      const { data: bData } = await supabase
        .from("debt_branches")
        .select("*")
        .eq("id", branchId)
        .eq("workspace_id", workspace.id)
        .single();

      if (bData) {
        branch = bData as DebtBranch;
        const [{ data: vData }, { data: tData }] = await Promise.all([
          supabase
            .from("debt_vendors")
            .select("*")
            .eq("branch_id", branchId)
            .order("vendor_name", { ascending: true }),
          supabase
            .from("debt_transactions")
            .select("*")
            .eq("branch_id", branchId),
        ]);
        vendors = (vData ?? []) as DebtVendor[];
        transactions = (tData ?? []) as DebtTransaction[];
      }
    }

    if (!branch) {
      return NextResponse.json(
        { error: "Branch Kartu Utang tidak ditemukan." },
        { status: 404 }
      );
    }

    const buffer = await generateKartuUtangExcelBuffer({
      branch,
      vendors,
      transactions,
      mode,
    });

    const safeName = branch.name.replace(/[^a-zA-Z0-9_-]+/g, "_");
    const suffix = mode === "dashboard" ? "Analisa_Dashboard" : "Full_Report";
    const filename = `Kartu_Utang_${safeName}_${suffix}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Export Kartu Utang error:", err);
    return NextResponse.json(
      { error: "Gagal mengekspor Excel." },
      { status: 500 }
    );
  }
}
