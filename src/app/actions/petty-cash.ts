"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localCreatePettyCashVault,
  localDeletePettyCashVoucher,
  localSavePettyCashPdfSettings,
  localUpdatePettyCashVault,
  localUpdatePettyCashVaultBalance,
  localUpsertPettyCashVoucher,
} from "@/lib/local-store";
import {
  ACCOUNT_CLASSIFICATIONS,
  type PettyCashPdfSettings,
  type PettyCashVault,
  type PettyCashVaultLog,
  type PettyCashVoucherWithItems,
} from "@/types/database";

async function requireProWorkspace() {
  const ctx = await requireWorkspace();
  if (!isWorkspacePro(ctx.workspace)) {
    throw new Error("Akses ditolak: Modul Petty Cash hanya untuk akun Pro.");
  }
  return ctx;
}

const vaultSchema = z.object({
  name: z.string().trim().min(1, "Nama brankas wajib diisi.").max(80),
  description: z.string().trim().max(240).optional(),
  opening_balance: z.union([z.number(), z.string()]).transform((v) => {
    const d = new Decimal(v || 0);
    if (d.isNegative()) throw new Error("Saldo awal tidak boleh negatif.");
    return d.toFixed(2);
  }),
});

const itemSchema = z.object({
  description: z.string().trim().min(1, "Deskripsi item wajib diisi.").max(250),
  amount: z.union([z.number(), z.string()]).transform((v) => {
    const d = new Decimal(v || 0);
    if (d.isNegative()) throw new Error("Nominal item tidak boleh negatif.");
    return d.toFixed(2);
  }),
});

const voucherSchema = z.object({
  vault_id: z.string().uuid("Brankas tidak valid."),
  voucher_id: z.string().uuid().nullable().optional(),
  voucher_no: z.string().trim().min(1, "Nomor bukti wajib diisi.").max(60),
  voucher_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  direction: z.enum(["IN", "OUT"]),
  general_description: z.string().trim().min(1, "Deskripsi umum wajib diisi.").max(300),
  budget_code: z.string().trim().max(60).optional(),
  account_classification: z
    .enum(ACCOUNT_CLASSIFICATIONS)
    .nullable()
    .optional(),
  created_by_name: z.string().trim().max(80).optional(),
  approved_by_name: z.string().trim().max(80).optional(),
  status: z.enum(["DRAFT", "APPROVED"]).default("APPROVED"),
  notes: z.string().trim().max(400).optional(),
  attachments: z
    .array(z.string().max(1_200_000, "Ukuran foto terlalu besar."))
    .max(8, "Maksimal 8 foto bukti per voucher.")
    .optional(),
  creator_signature_data_url: z
    .string()
    .max(600_000, "Ukuran tanda tangan terlalu besar.")
    .nullable()
    .optional(),
  items: z.array(itemSchema).min(1, "Minimal 1 rincian item wajib diisi."),
});

const pdfSettingsSchema = z.object({
  company_name: z.string().trim().min(1, "Nama perusahaan wajib diisi.").max(120),
  tagline: z.string().trim().max(180).nullable().optional(),
  logo_data_url: z
    .string()
    .max(900_000, "Ukuran logo terlalu besar (maks ~650KB).")
    .nullable()
    .optional(),
  show_logo: z.boolean(),
  address: z.string().trim().max(260).nullable().optional(),
  contact_info: z.string().trim().max(180).nullable().optional(),
  npwp: z.string().trim().max(60).nullable().optional(),
  footer_note: z.string().trim().max(240).nullable().optional(),
  show_footer: z.boolean(),
  paper_size: z.enum(["A4", "A5", "LETTER"]),
  orientation: z.enum(["PORTRAIT", "LANDSCAPE"]),
  style_preset: z.enum(["INK_FRIENDLY", "ACCENT_BLUE"]),
  show_budget_code: z.boolean(),
  show_classification: z.boolean(),
  min_voucher_rows: z.number().int().min(1).max(20),
  created_by_label: z.string().trim().min(1).max(50),
  approved_by_label: z.string().trim().min(1).max(50),
});

export async function createPettyCashVaultAction(input: {
  name: string;
  description?: string;
  opening_balance: number | string;
}): Promise<{ vault?: PettyCashVault; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    const parsed = vaultSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input brankas tidak valid." };
    }

    if (isLocalDevMode()) {
      const vault = localCreatePettyCashVault({
        name: parsed.data.name,
        description: parsed.data.description || null,
        opening_balance: parsed.data.opening_balance,
      });
      revalidatePath("/petty-cash");
      return { vault };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("petty_cash_vaults")
      .insert({
        workspace_id: workspace.id,
        name: parsed.data.name,
        description: parsed.data.description || null,
        opening_balance: parsed.data.opening_balance,
        currency: "IDR",
      })
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidatePath("/petty-cash");
    return { vault: data as PettyCashVault };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal membuat brankas." };
  }
}

const updateVaultInfoSchema = z.object({
  vault_id: z.string().uuid("Brankas tidak valid."),
  name: z.string().trim().min(1, "Nama brankas wajib diisi.").max(80),
  description: z.string().trim().max(240).optional(),
});

export async function updatePettyCashVaultAction(input: {
  vault_id: string;
  name: string;
  description?: string;
}): Promise<{ vault?: PettyCashVault; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    const parsed = updateVaultInfoSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Input brankas tidak valid.",
      };
    }

    if (isLocalDevMode()) {
      const updated = localUpdatePettyCashVault({
        vault_id: parsed.data.vault_id,
        name: parsed.data.name,
        description:
          parsed.data.description !== undefined
            ? parsed.data.description || null
            : undefined,
      });
      if (!updated) return { error: "Brankas tidak ditemukan." };
      revalidatePath("/petty-cash");
      return { vault: updated };
    }

    const supabase = await createClient();
    const updatePayload: Record<string, unknown> = {
      name: parsed.data.name,
      updated_at: new Date().toISOString(),
    };
    if (parsed.data.description !== undefined) {
      updatePayload.description = parsed.data.description || null;
    }

    const { data, error } = await supabase
      .from("petty_cash_vaults")
      .update(updatePayload)
      .eq("id", parsed.data.vault_id)
      .eq("workspace_id", workspace.id)
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidatePath("/petty-cash");
    return { vault: data as PettyCashVault };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal memperbarui brankas.",
    };
  }
}

const updateVaultBalanceSchema = z.object({
  vault_id: z.string().uuid("Brankas tidak valid."),
  new_balance: z.union([z.number(), z.string()]).transform((v) => {
    const d = new Decimal(v || 0);
    if (d.isNegative()) throw new Error("Saldo brankas tidak boleh negatif.");
    return d.toFixed(2);
  }),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan perubahan saldo wajib diisi (min. 3 karakter).")
    .max(300, "Alasan maksimal 300 karakter."),
});

export async function updatePettyCashVaultBalanceAction(input: {
  vault_id: string;
  new_balance: number | string;
  reason: string;
}): Promise<{
  vault?: PettyCashVault;
  log?: PettyCashVaultLog;
  error?: string;
}> {
  try {
    const { user, workspace } = await requireProWorkspace();
    const parsed = updateVaultBalanceSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error:
          parsed.error.issues[0]?.message ||
          "Input perubahan saldo tidak valid.",
      };
    }

    if (isLocalDevMode()) {
      const res = localUpdatePettyCashVaultBalance({
        vaultId: parsed.data.vault_id,
        newBalance: parsed.data.new_balance,
        reason: parsed.data.reason,
        userId: user.id,
        userEmail: user.email,
      });
      revalidatePath("/petty-cash");
      return res;
    }

    const supabase = await createClient();
    const { data: existingVault, error: fetchErr } = await supabase
      .from("petty_cash_vaults")
      .select("*")
      .eq("id", parsed.data.vault_id)
      .eq("workspace_id", workspace.id)
      .single();

    if (fetchErr || !existingVault) {
      return { error: "Brankas tidak ditemukan." };
    }

    const prevBalance = String(existingVault.opening_balance ?? "0");
    const { data: updatedVault, error: updErr } = await supabase
      .from("petty_cash_vaults")
      .update({
        opening_balance: parsed.data.new_balance,
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.vault_id)
      .eq("workspace_id", workspace.id)
      .select("*")
      .single();

    if (updErr || !updatedVault) {
      return { error: updErr?.message || "Gagal memperbarui saldo brankas." };
    }

    const { data: insertedLog, error: logErr } = await supabase
      .from("petty_cash_vault_logs")
      .insert({
        workspace_id: workspace.id,
        vault_id: parsed.data.vault_id,
        user_id: user.id,
        user_email: user.email ?? null,
        previous_balance: prevBalance,
        new_balance: parsed.data.new_balance,
        reason: parsed.data.reason,
      })
      .select("*")
      .single();

    if (logErr) {
      return { error: logErr.message };
    }

    revalidatePath("/petty-cash");
    return {
      vault: updatedVault as PettyCashVault,
      log: insertedLog as PettyCashVaultLog,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Gagal memperbarui saldo brankas.",
    };
  }
}

export async function approvePettyCashVoucherAction(
  voucherId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    if (isLocalDevMode()) {
      const { localListPettyCashVaults, localListPettyCashVouchers } =
        await import("@/lib/local-store");
      let target: PettyCashVoucherWithItems | undefined;
      for (const v of localListPettyCashVaults()) {
        target = localListPettyCashVouchers(v.id).find((x) => x.id === voucherId);
        if (target) break;
      }
      if (!target) return { success: false, error: "Voucher tidak ditemukan." };
      localUpsertPettyCashVoucher(
        target.id,
        {
          vault_id: target.vault_id,
          voucher_no: target.voucher_no,
          voucher_date: target.voucher_date,
          direction: target.direction,
          general_description: target.general_description,
          budget_code: target.budget_code,
          account_classification: target.account_classification,
          total_amount: target.total_amount,
          created_by_name: target.created_by_name,
          approved_by_name: target.approved_by_name,
          status: "APPROVED",
          notes: target.notes,
          attachments: target.attachments ?? [],
        },
        target.items.map((i) => ({ description: i.description, amount: i.amount }))
      );
      revalidatePath("/petty-cash");
      return { success: true };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("petty_cash_vouchers")
      .update({ status: "APPROVED", updated_at: new Date().toISOString() })
      .eq("id", voucherId)
      .eq("workspace_id", workspace.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/petty-cash");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyetujui draft.",
    };
  }
}

export async function ensurePettyCashSignTokenAction(
  voucherId: string
): Promise<{ token?: string; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    const newToken = crypto.randomBytes(20).toString("hex");

    if (isLocalDevMode()) {
      const { localListPettyCashVaults, localListPettyCashVouchers } =
        await import("@/lib/local-store");
      let target: PettyCashVoucherWithItems | undefined;
      for (const v of localListPettyCashVaults()) {
        target = localListPettyCashVouchers(v.id).find((x) => x.id === voucherId);
        if (target) break;
      }
      if (!target) return { error: "Voucher tidak ditemukan." };
      if (target.sign_token) return { token: target.sign_token };
      localUpsertPettyCashVoucher(
        target.id,
        {
          vault_id: target.vault_id,
          voucher_no: target.voucher_no,
          voucher_date: target.voucher_date,
          direction: target.direction,
          general_description: target.general_description,
          budget_code: target.budget_code,
          account_classification: target.account_classification,
          total_amount: target.total_amount,
          created_by_name: target.created_by_name,
          approved_by_name: target.approved_by_name,
          status: target.status,
          notes: target.notes,
          attachments: target.attachments ?? [],
          creator_signature_data_url: target.creator_signature_data_url ?? null,
          approver_signature_data_url: target.approver_signature_data_url ?? null,
          approver_signed_at: target.approver_signed_at ?? null,
          sign_token: newToken,
        },
        target.items.map((i) => ({ description: i.description, amount: i.amount }))
      );
      return { token: newToken };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("petty_cash_vouchers")
      .select("sign_token")
      .eq("id", voucherId)
      .eq("workspace_id", workspace.id)
      .maybeSingle();

    if (existing?.sign_token) {
      return { token: existing.sign_token as string };
    }

    const { data, error } = await supabase
      .from("petty_cash_vouchers")
      .update({ sign_token: newToken })
      .eq("id", voucherId)
      .eq("workspace_id", workspace.id)
      .select("sign_token")
      .single();

    if (error || !data) return { error: error?.message || "Gagal membuat link." };
    return { token: data.sign_token as string };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal membuat link TTD.",
    };
  }
}

export async function saveCreatorSignatureAction(input: {
  voucherId: string;
  creatorName?: string;
  signatureDataUrl: string | null;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();

    if (isLocalDevMode()) {
      const { localListPettyCashVaults, localListPettyCashVouchers } =
        await import("@/lib/local-store");
      let target: PettyCashVoucherWithItems | undefined;
      for (const v of localListPettyCashVaults()) {
        target = localListPettyCashVouchers(v.id).find(
          (x) => x.id === input.voucherId
        );
        if (target) break;
      }
      if (!target) return { success: false, error: "Voucher tidak ditemukan." };
      localUpsertPettyCashVoucher(
        target.id,
        {
          vault_id: target.vault_id,
          voucher_no: target.voucher_no,
          voucher_date: target.voucher_date,
          direction: target.direction,
          general_description: target.general_description,
          budget_code: target.budget_code,
          account_classification: target.account_classification,
          total_amount: target.total_amount,
          created_by_name: input.creatorName?.trim() || target.created_by_name,
          approved_by_name: target.approved_by_name,
          status: target.status,
          notes: target.notes,
          attachments: target.attachments ?? [],
          creator_signature_data_url: input.signatureDataUrl,
          approver_signature_data_url: target.approver_signature_data_url ?? null,
          approver_signed_at: target.approver_signed_at ?? null,
          sign_token: target.sign_token ?? crypto.randomBytes(20).toString("hex"),
        },
        target.items.map((i) => ({ description: i.description, amount: i.amount }))
      );
      revalidatePath("/petty-cash");
      return { success: true };
    }

    const supabase = await createClient();
    const patch: Record<string, unknown> = {
      creator_signature_data_url: input.signatureDataUrl,
      updated_at: new Date().toISOString(),
    };
    if (input.creatorName?.trim()) {
      patch.created_by_name = input.creatorName.trim();
    }
    const { error } = await supabase
      .from("petty_cash_vouchers")
      .update(patch)
      .eq("id", input.voucherId)
      .eq("workspace_id", workspace.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/petty-cash");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menyimpan tanda tangan pembuat.",
    };
  }
}

export async function upsertPettyCashVoucherAction(
  input: z.input<typeof voucherSchema>
): Promise<{ voucher?: PettyCashVoucherWithItems; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    const parsed = voucherSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Data bukti tidak valid." };
    }

    const total = parsed.data.items.reduce(
      (acc, it) => acc.plus(new Decimal(it.amount)),
      new Decimal(0)
    );
    if (total.lte(0)) {
      return { error: "Total nominal transaksi harus lebih dari 0." };
    }

    const generatedToken = crypto.randomBytes(20).toString("hex");
    const voucherPayload = {
      vault_id: parsed.data.vault_id,
      voucher_no: parsed.data.voucher_no,
      voucher_date: parsed.data.voucher_date,
      direction: parsed.data.direction,
      general_description: parsed.data.general_description,
      budget_code: parsed.data.budget_code || null,
      account_classification: parsed.data.account_classification ?? null,
      total_amount: total.toFixed(2),
      created_by_name: parsed.data.created_by_name || null,
      approved_by_name: parsed.data.approved_by_name || null,
      status: parsed.data.status,
      notes: parsed.data.notes || null,
      attachments: parsed.data.attachments ?? [],
      ...(parsed.data.creator_signature_data_url !== undefined
        ? { creator_signature_data_url: parsed.data.creator_signature_data_url }
        : {}),
    };

    if (isLocalDevMode()) {
      let existingToken = generatedToken;
      if (parsed.data.voucher_id) {
        const { localListPettyCashVouchers } = await import("@/lib/local-store");
        const existing = localListPettyCashVouchers(parsed.data.vault_id).find(
          (v) => v.id === parsed.data.voucher_id
        );
        if (existing?.sign_token) existingToken = existing.sign_token;
      }
      const voucher = localUpsertPettyCashVoucher(
        parsed.data.voucher_id ?? null,
        { ...voucherPayload, sign_token: existingToken },
        parsed.data.items
      );
      revalidatePath("/petty-cash");
      return { voucher };
    }

    const supabase = await createClient();
    let savedVoucherId = parsed.data.voucher_id ?? null;

    if (savedVoucherId) {
      const { error: updErr } = await supabase
        .from("petty_cash_vouchers")
        .update({ ...voucherPayload, updated_at: new Date().toISOString() })
        .eq("id", savedVoucherId)
        .eq("workspace_id", workspace.id);
      if (updErr) return { error: updErr.message };

      await supabase
        .from("petty_cash_items")
        .delete()
        .eq("voucher_id", savedVoucherId);
    } else {
      const { data: insData, error: insErr } = await supabase
        .from("petty_cash_vouchers")
        .insert({
          ...voucherPayload,
          sign_token: generatedToken,
          workspace_id: workspace.id,
        })
        .select("*")
        .single();
      if (insErr || !insData) {
        return { error: insErr?.message || "Gagal menyimpan voucher." };
      }
      savedVoucherId = insData.id as string;
    }

    const itemRows = parsed.data.items.map((it, idx) => ({
      voucher_id: savedVoucherId!,
      row_number: idx + 1,
      description: it.description,
      amount: it.amount,
    }));

    const { data: insertedItems, error: itemErr } = await supabase
      .from("petty_cash_items")
      .insert(itemRows)
      .select("*");
    if (itemErr) return { error: itemErr.message };

    const { data: finalVoucher, error: fetchErr } = await supabase
      .from("petty_cash_vouchers")
      .select("*")
      .eq("id", savedVoucherId)
      .single();

    if (fetchErr || !finalVoucher) {
      return { error: fetchErr?.message || "Gagal memuat ulang voucher." };
    }

    revalidatePath("/petty-cash");
    return {
      voucher: {
        ...(finalVoucher as PettyCashVoucherWithItems),
        items: (insertedItems ?? []) as PettyCashVoucherWithItems["items"],
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menyimpan voucher." };
  }
}

export async function deletePettyCashVoucherAction(
  voucherId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    if (isLocalDevMode()) {
      const ok = localDeletePettyCashVoucher(voucherId);
      revalidatePath("/petty-cash");
      return { success: ok };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("petty_cash_vouchers")
      .delete()
      .eq("id", voucherId)
      .eq("workspace_id", workspace.id);
    if (error) return { success: false, error: error.message };
    revalidatePath("/petty-cash");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus transaksi.",
    };
  }
}

export async function savePettyCashPdfSettingsAction(
  input: z.input<typeof pdfSettingsSchema>
): Promise<{ settings?: PettyCashPdfSettings; error?: string }> {
  try {
    const { workspace } = await requireProWorkspace();
    const parsed = pdfSettingsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Pengaturan PDF tidak valid.",
      };
    }

    const payload = {
      company_name: parsed.data.company_name,
      tagline: parsed.data.tagline || null,
      logo_data_url: parsed.data.logo_data_url || null,
      show_logo: parsed.data.show_logo,
      address: parsed.data.address || null,
      contact_info: parsed.data.contact_info || null,
      npwp: parsed.data.npwp || null,
      footer_note: parsed.data.footer_note || null,
      show_footer: parsed.data.show_footer,
      paper_size: parsed.data.paper_size,
      orientation: parsed.data.orientation,
      style_preset: parsed.data.style_preset,
      show_budget_code: parsed.data.show_budget_code,
      show_classification: parsed.data.show_classification,
      min_voucher_rows: parsed.data.min_voucher_rows,
      created_by_label: parsed.data.created_by_label,
      approved_by_label: parsed.data.approved_by_label,
    };

    if (isLocalDevMode()) {
      const settings = localSavePettyCashPdfSettings(payload);
      revalidatePath("/petty-cash");
      return { settings };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("petty_cash_pdf_settings")
      .upsert(
        {
          workspace_id: workspace.id,
          ...payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id" }
      )
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidatePath("/petty-cash");
    return { settings: data as PettyCashPdfSettings };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan PDF.",
    };
  }
}
