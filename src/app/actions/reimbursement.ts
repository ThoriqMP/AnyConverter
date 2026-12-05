"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localDeleteReimbursement,
  localUpdateReimbursementStatus,
  localUpsertReimbursement,
} from "@/lib/local-store";
import type {
  ReimbursementItem,
  ReimbursementRequest,
  ReimbursementRequestWithItems,
} from "@/types/database";

const imageDataUrl = z
  .string()
  .regex(/^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/, "Format gambar tidak valid.")
  .max(900_000, "Ukuran gambar terlalu besar.");

const itemSchema = z.object({
  description: z.string().trim().min(1, "Uraian item wajib diisi.").max(250),
  amount: z.union([z.number(), z.string()]).transform((v) => {
    const d = new Decimal(v || 0);
    if (d.isNegative()) throw new Error("Nominal item tidak boleh negatif.");
    return d.toFixed(2);
  }),
  notes: z.string().trim().max(200).optional().nullable(),
});

const requestSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  request_no: z.string().trim().min(1, "Nomor pengajuan wajib diisi.").max(60),
  request_type: z.enum(["PENGAJUAN", "REIMBURSEMENT"]),
  request_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  requester_name: z.string().trim().min(2, "Nama pemohon wajib diisi.").max(80),
  requester_division: z.string().trim().max(80).optional().nullable(),
  title: z.string().trim().min(1, "Judul/keperluan wajib diisi.").max(200),
  category: z.string().trim().max(80).optional().nullable(),
  payment_method: z.string().trim().max(60).optional().nullable(),
  bank_account_info: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  is_draft: z.boolean().optional(),
  attachments: z.array(imageDataUrl).max(5).optional(),
  creator_signature_data_url: imageDataUrl.nullable().optional(),
  items: z.array(itemSchema).min(1, "Minimal 1 item rincian."),
});

export type ReimbursementInput = z.input<typeof requestSchema>;

function clean(v: string | null | undefined) {
  const t = (v ?? "").trim();
  return t ? t : null;
}

export async function upsertReimbursementAction(
  input: ReimbursementInput
): Promise<{ request?: ReimbursementRequestWithItems; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input tidak valid." };
    }
    const d = parsed.data;
    const status: ReimbursementRequest["status"] = d.is_draft
      ? "DRAFT"
      : "PENDING_SIGN";

    const payload = {
      request_no: d.request_no,
      request_type: d.request_type,
      request_date: d.request_date,
      requester_name: d.requester_name,
      requester_division: clean(d.requester_division),
      title: d.title,
      category: clean(d.category),
      payment_method: clean(d.payment_method),
      bank_account_info: clean(d.bank_account_info),
      notes: clean(d.notes),
      status,
      attachments: d.attachments ?? [],
      creator_signature_data_url: d.creator_signature_data_url ?? null,
    };
    const items = d.items.map((it) => ({
      description: it.description,
      amount: it.amount,
      notes: clean(it.notes),
    }));

    if (isLocalDevMode()) {
      const saved = localUpsertReimbursement({ id: d.id ?? null, ...payload, items });
      revalidatePath("/reimbursement");
      return { request: saved };
    }

    const supabase = await createClient();
    const total = items
      .reduce((acc, it) => acc.plus(it.amount), new Decimal(0))
      .toFixed(2);

    let requestId = d.id ?? null;
    let saved: ReimbursementRequest | null = null;

    if (requestId) {
      const { data: existing } = await supabase
        .from("reimbursement_requests")
        .select("id, sign_token, status")
        .eq("id", requestId)
        .eq("workspace_id", workspace.id)
        .maybeSingle();
      if (!existing) return { error: "Pengajuan tidak ditemukan." };
      if (existing.status === "APPROVED" || existing.status === "PAID") {
        return { error: "Pengajuan yang sudah disetujui tidak dapat diubah." };
      }
      const { data, error } = await supabase
        .from("reimbursement_requests")
        .update({
          ...payload,
          total_amount: total,
          sign_token:
            (existing.sign_token as string | null) ??
            crypto.randomBytes(20).toString("hex"),
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .select("*")
        .single();
      if (error) return { error: error.message };
      saved = data as ReimbursementRequest;
    } else {
      const { data, error } = await supabase
        .from("reimbursement_requests")
        .insert({
          ...payload,
          workspace_id: workspace.id,
          total_amount: total,
          sign_token: crypto.randomBytes(20).toString("hex"),
        })
        .select("*")
        .single();
      if (error) return { error: error.message };
      saved = data as ReimbursementRequest;
      requestId = saved.id;
    }

    await supabase.from("reimbursement_items").delete().eq("request_id", requestId);
    const { data: itemRows, error: itemErr } = await supabase
      .from("reimbursement_items")
      .insert(
        items.map((it, i) => ({
          request_id: requestId,
          row_number: i + 1,
          description: it.description,
          amount: it.amount,
          notes: it.notes,
        }))
      )
      .select("*");
    if (itemErr) return { error: itemErr.message };

    revalidatePath("/reimbursement");
    return {
      request: {
        ...saved,
        items: ((itemRows ?? []) as ReimbursementItem[]).sort(
          (a, b) => a.row_number - b.row_number
        ),
      },
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal menyimpan pengajuan.",
    };
  }
}

export async function updateReimbursementStatusAction(
  id: string,
  status: "PAID" | "PENDING_SIGN" | "DRAFT"
): Promise<{ request?: ReimbursementRequestWithItems; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      const updated = localUpdateReimbursementStatus(id, status);
      if (!updated) return { error: "Pengajuan tidak ditemukan." };
      revalidatePath("/reimbursement");
      return { request: updated };
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("reimbursement_requests")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .select("*")
      .single();
    if (error) return { error: error.message };
    const { data: items } = await supabase
      .from("reimbursement_items")
      .select("*")
      .eq("request_id", id)
      .order("row_number", { ascending: true });
    revalidatePath("/reimbursement");
    return {
      request: {
        ...(data as ReimbursementRequest),
        items: (items ?? []) as ReimbursementItem[],
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal memperbarui status." };
  }
}

export async function deleteReimbursementAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      localDeleteReimbursement(id);
      revalidatePath("/reimbursement");
      return { success: true };
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("reimbursement_requests")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);
    if (error) return { error: error.message };
    revalidatePath("/reimbursement");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus pengajuan." };
  }
}
