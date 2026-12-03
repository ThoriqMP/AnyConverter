import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localSignPettyCashVoucherByToken } from "@/lib/local-store";

export const runtime = "nodejs";

const signSchema = z.object({
  approverName: z
    .string()
    .trim()
    .min(2, "Nama penyetuju/penerima wajib diisi.")
    .max(80),
  signatureDataUrl: z
    .string()
    .regex(
      /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/,
      "Format tanda tangan tidak valid."
    )
    .max(600_000, "Ukuran tanda tangan terlalu besar."),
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

    const body = await request.json();
    const parsed = signSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid." },
        { status: 400 }
      );
    }

    if (isLocalDevMode()) {
      const updated = localSignPettyCashVoucherByToken({
        token,
        approverName: parsed.data.approverName,
        signatureDataUrl: parsed.data.signatureDataUrl,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "Dokumen tidak ditemukan atau link kadaluarsa." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        success: true,
        approver_signed_at: updated.approver_signed_at,
      });
    }

    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { data, error } = await admin
      .from("petty_cash_vouchers")
      .update({
        approved_by_name: parsed.data.approverName,
        approver_signature_data_url: parsed.data.signatureDataUrl,
        approver_signed_at: now,
        status: "APPROVED",
        updated_at: now,
      })
      .eq("sign_token", token)
      .select("id, approver_signed_at")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Dokumen tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      approver_signed_at: data.approver_signed_at,
    });
  } catch (err) {
    console.error("Sign petty cash error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan tanda tangan." },
      { status: 500 }
    );
  }
}
