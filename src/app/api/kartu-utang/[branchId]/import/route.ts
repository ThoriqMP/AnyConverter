import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localBulkInsertDebtData,
  localGetDebtBranch,
} from "@/lib/local-store";
import { parseKartuUtangWorkbook } from "@/lib/parsers/kartu-utang-excel";

export const runtime = "nodejs";

export async function POST(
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
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "File Excel (.xlsx) wajib diunggah." },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseKartuUtangWorkbook(buf);

    if (parsed.vendors.length === 0) {
      return NextResponse.json(
        {
          error:
            "Tidak ada sheet Kartu Utang yang dapat dikenali di file Excel ini.",
        },
        { status: 422 }
      );
    }

    if (isLocalDevMode()) {
      const existing = localGetDebtBranch(branchId);
      if (!existing) {
        return NextResponse.json(
          { error: "Branch tidak ditemukan." },
          { status: 404 }
        );
      }
      const res = localBulkInsertDebtData(
        branchId,
        parsed.vendors,
        parsed.transactions
      );
      return NextResponse.json({
        ...res,
        skippedSheets: parsed.skippedSheets.length,
      });
    }

    const supabase = await createClient();
    const { data: branch } = await supabase
      .from("debt_branches")
      .select("id")
      .eq("id", branchId)
      .eq("workspace_id", workspace.id)
      .single();

    if (!branch) {
      return NextResponse.json(
        { error: "Branch tidak ditemukan." },
        { status: 404 }
      );
    }

    const vendorRows = parsed.vendors.map((v) => ({
      ...v,
      branch_id: branchId,
    }));

    const { data: insertedVendors, error: vErr } = await supabase
      .from("debt_vendors")
      .insert(vendorRows)
      .select("id");

    if (vErr || !insertedVendors) {
      return NextResponse.json(
        { error: vErr?.message || "Gagal menyimpan vendor." },
        { status: 500 }
      );
    }

    const txRows = parsed.transactions
      .filter((t) => insertedVendors[t.vendorIndex])
      .map((t) => ({
        ...t.tx,
        branch_id: branchId,
        vendor_id: insertedVendors[t.vendorIndex].id,
      }));

    // Insert in chunks of 500
    for (let i = 0; i < txRows.length; i += 500) {
      const chunk = txRows.slice(i, i + 500);
      const { error: tErr } = await supabase
        .from("debt_transactions")
        .insert(chunk);
      if (tErr) {
        return NextResponse.json({ error: tErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      vendorsInserted: insertedVendors.length,
      transactionsInserted: txRows.length,
      skippedSheets: parsed.skippedSheets.length,
    });
  } catch (err) {
    console.error("Import Kartu Utang error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses Excel." },
      { status: 500 }
    );
  }
}
