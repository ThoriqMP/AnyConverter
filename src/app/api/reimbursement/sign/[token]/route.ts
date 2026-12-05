import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localSignReimbursementByToken } from "@/lib/local-store";

export const runtime = "nodejs";

const signSchema = z.object({
  approverName: z.string().trim().min(2, "Nama penyetuju wajib diisi.").max(80),
  signatureDataUrl: z
    .string()
    .regex(
      /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/,
      "Format tanda tangan tidak valid."
    )
    .max(600_000, "Ukuran tanda tangan terlalu besar."),
  decision: z.enum(["APPROVED", "REJECTED"]).default("APPROVED"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 16) {
      return NextResponse.json(
        { error: "Link tanda tangan tidak valid." },
        { status: 400 }
      );
    }

    const parsed = signSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }
    const { approverName, signatureDataUrl, decision } = parsed.data;

    if (isLocalDevMode()) {
      const updated = localSignReimbursementByToken({
        token,
        approverName,
        signatureDataUrl,
        decision,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "Dokumen tidak ditemukan atau link kedaluwarsa." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        success: true,
        status: updated.status,
        approver_signed_at: updated.approver_signed_at,
      });
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("reimbursement_requests")
      .select("id, status, approver_signed_at")
      .eq("sign_token", token)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Dokumen tidak ditemukan atau link kedaluwarsa." },
        { status: 404 }
      );
    }
    if (existing.status === "DRAFT") {
      return NextResponse.json(
        { error: "Pengajuan masih berstatus draft dan belum bisa ditandatangani." },
        { status: 409 }
      );
    }
    if (existing.approver_signed_at) {
      return NextResponse.json(
        { error: "Pengajuan ini sudah ditandatangani sebelumnya." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const { error } = await admin
      .from("reimbursement_requests")
      .update({
        approver_name: approverName,
        approver_signature_data_url: signatureDataUrl,
        approver_signed_at: now,
        status: decision,
        updated_at: now,
      })
      .eq("id", existing.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      status: decision,
      approver_signed_at: now,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan tanda tangan." },
      { status: 500 }
    );
  }
}
