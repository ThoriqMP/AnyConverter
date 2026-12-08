"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isAdminUser, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localAppendCashflowAuditLog,
  localCreateCashTransfer,
  localCreateCashflowReportLink,
  localDeleteCashTransaction,
  localDeleteCashTransfer,
  localDeleteCashflowInvoice,
  localDeleteCashflowReportLink,
  localDeleteRecurringRule,
  localGetCashflowBundle,
  localRecordCashflowInvoicePayment,
  localTogglePeriodLock,
  localUpdateReimbursementStatus,
  localUpsertCashAccount,
  localUpsertCashTransaction,
  localUpsertCashflowInvoice,
  localUpsertRecurringRule,
} from "@/lib/local-store";
import { advanceRecurringDate, isDateLocked } from "@/lib/cashflow/engine";
import type {
  CashAccount,
  CashTransaction,
  CashTransfer,
  CashflowAuditLog,
  CashflowInvoice,
  CashflowInvoiceStatus,
  CashflowPeriodLock,
  CashflowRecurringRule,
  CashflowReportLink,
} from "@/types/database";

const numPos = z.union([z.number(), z.string()]).transform((v) => {
  const d = new Decimal(v || 0);
  if (d.lte(0)) throw new Error("Nominal harus lebih dari 0.");
  return d.toFixed(2);
});

const numNonNeg = z.union([z.number(), z.string()]).transform((v) => {
  const d = new Decimal(v || 0);
  if (d.isNegative()) throw new Error("Nominal tidak boleh negatif.");
  return d.toFixed(2);
});

const accountSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, "Nama akun wajib diisi.").max(80),
  account_type: z.enum(["BANK", "CASH", "PETTY_CASH", "EWALLET"]),
  opening_balance: numNonNeg,
  max_tx_limit: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || String(v).trim() === "") return null;
      const d = new Decimal(v);
      if (d.lte(0)) throw new Error("Plafon transaksi harus > 0.");
      return d.toFixed(2);
    }),
  notes: z.string().trim().max(240).optional().nullable(),
  is_active: z.boolean().optional(),
});

const transferSchema = z.object({
  from_account_id: z.string().uuid("Akun asal tidak valid."),
  to_account_id: z.string().uuid("Akun tujuan tidak valid."),
  transfer_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  amount: numPos,
  transfer_type: z.enum(["INTERNAL_TRANSFER", "PETTY_CASH_REPLENISHMENT"]),
  notes: z.string().trim().max(240).optional().nullable(),
});

const txSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  account_id: z.string().uuid("Akun kas wajib dipilih."),
  tx_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  direction: z.enum(["IN", "OUT"]),
  amount: numPos,
  category: z.string().trim().min(1).max(60),
  project_tag: z.string().trim().max(60).optional().nullable(),
  division_tag: z.string().trim().max(60).optional().nullable(),
  description: z.string().trim().min(1, "Deskripsi wajib diisi.").max(300),
  attachments: z.array(z.string()).max(5).optional(),
});

const invoiceSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  kind: z.enum(["RECEIVABLE", "PAYABLE"]),
  party_name: z.string().trim().min(1, "Nama pihak wajib diisi.").max(120),
  invoice_no: z.string().trim().max(60).optional().nullable(),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total_amount: numPos,
  category: z.string().trim().min(1).max(60),
  project_tag: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

const invoicePaymentSchema = z.object({
  invoice_id: z.string().uuid(),
  account_id: z.string().uuid(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: numPos,
  notes: z.string().trim().max(240).optional().nullable(),
});

const recurringSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  account_id: z.string().uuid(),
  direction: z.enum(["IN", "OUT"]),
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(60),
  project_tag: z.string().trim().max(60).optional().nullable(),
  division_tag: z.string().trim().max(60).optional().nullable(),
  amount: numPos,
  frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
  next_run_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  is_active: z.boolean().optional(),
});

async function assertPeriodUnlocked(
  workspaceId: string,
  isoDate: string
): Promise<string | null> {
  if (isLocalDevMode()) {
    const bundle = localGetCashflowBundle(workspaceId);
    const lock = isDateLocked(isoDate, bundle.periodLocks);
    if (lock) {
      return `Periode ${String(lock.period_month).padStart(2, "0")}/${lock.period_year} sudah ditutup (${lock.reason}).`;
    }
    return null;
  }
  const match = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (!match) return "Format tanggal tidak valid.";
  const supabase = await createClient();
  const { data: lock } = await supabase
    .from("cashflow_period_locks")
    .select("period_month, period_year, reason")
    .eq("workspace_id", workspaceId)
    .eq("period_year", Number(match[1]))
    .eq("period_month", Number(match[2]))
    .maybeSingle();
  if (lock) {
    return `Periode ${String(lock.period_month).padStart(2, "0")}/${lock.period_year} sudah ditutup (${lock.reason}).`;
  }
  return null;
}

async function writeAudit(params: {
  workspace_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_email: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  if (isLocalDevMode()) {
    localAppendCashflowAuditLog(params);
    return;
  }
  const supabase = await createClient();
  await supabase.from("cashflow_audit_logs").insert(params);
}

export async function upsertCashAccountAction(
  input: z.input<typeof accountSchema>
): Promise<{ account?: CashAccount; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = accountSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input akun tidak valid." };
    }
    const d = parsed.data;
    const payload = {
      workspace_id: workspace.id,
      name: d.name,
      account_type: d.account_type,
      opening_balance: d.opening_balance,
      currency: "IDR",
      max_tx_limit: d.max_tx_limit,
      linked_vault_id: null,
      is_active: d.is_active ?? true,
      notes: d.notes?.trim() || null,
    };

    if (isLocalDevMode()) {
      const saved = localUpsertCashAccount({ id: d.id ?? null, ...payload });
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "ACCOUNT",
        entity_id: saved.id,
        action: d.id ? "UPDATE" : "CREATE",
        actor_email: user.email ?? null,
        summary: `${d.id ? "Mengubah" : "Membuat"} akun ${saved.name} (${saved.account_type})`,
      });
      revalidatePath("/cash-flow");
      return { account: saved };
    }

    const supabase = await createClient();
    const q = d.id
      ? supabase
          .from("cash_accounts")
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq("id", d.id)
          .eq("workspace_id", workspace.id)
          .select("*")
          .single()
      : supabase.from("cash_accounts").insert(payload).select("*").single();
    const { data, error } = await q;
    if (error || !data) return { error: error?.message || "Gagal menyimpan akun." };
    const saved = data as CashAccount;
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "ACCOUNT",
      entity_id: saved.id,
      action: d.id ? "UPDATE" : "CREATE",
      actor_email: user.email ?? null,
      summary: `${d.id ? "Mengubah" : "Membuat"} akun ${saved.name} (${saved.account_type})`,
    });
    revalidatePath("/cash-flow");
    return { account: saved };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menyimpan akun." };
  }
}

export async function createCashTransferAction(
  input: z.input<typeof transferSchema>
): Promise<{ transfer?: CashTransfer; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = transferSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input transfer tidak valid." };
    }
    const d = parsed.data;
    if (d.from_account_id === d.to_account_id) {
      return { error: "Akun asal dan akun tujuan tidak boleh sama." };
    }
    const lockErr = await assertPeriodUnlocked(workspace.id, d.transfer_date);
    if (lockErr) return { error: lockErr };

    const payload = {
      workspace_id: workspace.id,
      from_account_id: d.from_account_id,
      to_account_id: d.to_account_id,
      transfer_date: d.transfer_date,
      amount: d.amount,
      transfer_type: d.transfer_type,
      notes: d.notes?.trim() || null,
      created_by_email: user.email ?? null,
    };

    if (isLocalDevMode()) {
      const saved = localCreateCashTransfer(payload);
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "TRANSFER",
        entity_id: saved.id,
        action: "CREATE",
        actor_email: user.email ?? null,
        summary: `Transfer/Replenishment Rp ${saved.amount} (${saved.transfer_type})`,
      });
      revalidatePath("/cash-flow");
      return { transfer: saved };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cash_transfers")
      .insert(payload)
      .select("*")
      .single();
    if (error || !data) return { error: error?.message || "Gagal mencatat transfer." };
    const saved = data as CashTransfer;
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "TRANSFER",
      entity_id: saved.id,
      action: "CREATE",
      actor_email: user.email ?? null,
      summary: `Transfer/Replenishment Rp ${saved.amount} (${saved.transfer_type})`,
    });
    revalidatePath("/cash-flow");
    return { transfer: saved };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal mencatat transfer." };
  }
}

export async function deleteCashTransferAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      const bundle = localGetCashflowBundle(workspace.id);
      const target = bundle.transfers.find((t) => t.id === id);
      if (!target) return { error: "Transfer tidak ditemukan." };
      const lockErr = await assertPeriodUnlocked(workspace.id, target.transfer_date);
      if (lockErr) return { error: lockErr };
      localDeleteCashTransfer(id);
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "TRANSFER",
        entity_id: id,
        action: "DELETE",
        actor_email: user.email ?? null,
        summary: `Menghapus transfer Rp ${target.amount}`,
      });
      revalidatePath("/cash-flow");
      return { success: true };
    }

    const supabase = await createClient();
    const { data: target } = await supabase
      .from("cash_transfers")
      .select("transfer_date, amount")
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .maybeSingle();
    if (!target) return { error: "Transfer tidak ditemukan." };
    const lockErr = await assertPeriodUnlocked(
      workspace.id,
      target.transfer_date as string
    );
    if (lockErr) return { error: lockErr };
    await supabase
      .from("cash_transfers")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "TRANSFER",
      entity_id: id,
      action: "DELETE",
      actor_email: user.email ?? null,
      summary: `Menghapus transfer Rp ${target.amount}`,
    });
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus transfer." };
  }
}

export async function upsertCashTransactionAction(
  input: z.input<typeof txSchema>
): Promise<{
  transaction?: CashTransaction;
  auditLog?: CashflowAuditLog;
  error?: string;
}> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = txSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input transaksi tidak valid." };
    }
    const d = parsed.data;

    let account: CashAccount | undefined;
    if (isLocalDevMode()) {
      const lockErr = await assertPeriodUnlocked(workspace.id, d.tx_date);
      if (lockErr) return { error: lockErr };
      account = localGetCashflowBundle(workspace.id).accounts.find(
        (a) => a.id === d.account_id
      );
    } else {
      const supabase = await createClient();
      const [lockErr, accRes] = await Promise.all([
        assertPeriodUnlocked(workspace.id, d.tx_date),
        supabase
          .from("cash_accounts")
          .select("id, account_type, max_tx_limit")
          .eq("id", d.account_id)
          .eq("workspace_id", workspace.id)
          .maybeSingle(),
      ]);
      if (lockErr) return { error: lockErr };
      account = accRes.data as CashAccount | undefined;
    }

    if (!account) return { error: "Akun kas tidak ditemukan." };
    if (
      d.direction === "OUT" &&
      account.account_type === "PETTY_CASH" &&
      account.max_tx_limit &&
      new Decimal(d.amount).gt(account.max_tx_limit)
    ) {
      return {
        error: `Nominal Rp ${d.amount} melebihi plafon maksimal Petty Cash (${account.max_tx_limit}).`,
      };
    }

    const payload = {
      workspace_id: workspace.id,
      account_id: d.account_id,
      tx_date: d.tx_date,
      direction: d.direction,
      amount: d.amount,
      category: d.category,
      project_tag: d.project_tag?.trim() || null,
      division_tag: d.division_tag?.trim() || null,
      description: d.description,
      attachments: d.attachments ?? [],
      source_type: null,
      source_id: null,
      created_by_email: user.email ?? null,
    };

    if (isLocalDevMode()) {
      const saved = localUpsertCashTransaction({ id: d.id ?? null, ...payload });
      const auditLog = localAppendCashflowAuditLog({
        workspace_id: workspace.id,
        entity_type: "TRANSACTION",
        entity_id: saved.id,
        action: d.id ? "UPDATE" : "CREATE",
        actor_email: user.email ?? null,
        summary: `${d.direction} Rp ${d.amount} — ${d.description}`,
      });
      revalidatePath("/cash-flow");
      return { transaction: saved, auditLog };
    }

    const supabase = await createClient();
    const q = d.id
      ? supabase
          .from("cash_transactions")
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq("id", d.id)
          .eq("workspace_id", workspace.id)
          .select("*")
          .single()
      : supabase.from("cash_transactions").insert(payload).select("*").single();
    const { data, error } = await q;
    if (error || !data) return { error: error?.message || "Gagal menyimpan transaksi." };
    const saved = data as CashTransaction;
    const { data: logRow } = await supabase
      .from("cashflow_audit_logs")
      .insert({
        workspace_id: workspace.id,
        entity_type: "TRANSACTION",
        entity_id: saved.id,
        action: d.id ? "UPDATE" : "CREATE",
        actor_email: user.email ?? null,
        summary: `${d.direction} Rp ${d.amount} — ${d.description}`,
      })
      .select("*")
      .single();
    revalidatePath("/cash-flow");
    return {
      transaction: saved,
      auditLog: (logRow as CashflowAuditLog | null) ?? undefined,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menyimpan transaksi." };
  }
}

export async function deleteCashTransactionAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      const target = localGetCashflowBundle(workspace.id).transactions.find(
        (t) => t.id === id
      );
      if (!target) return { error: "Transaksi tidak ditemukan." };
      const lockErr = await assertPeriodUnlocked(workspace.id, target.tx_date);
      if (lockErr) return { error: lockErr };
      localDeleteCashTransaction(id);
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "TRANSACTION",
        entity_id: id,
        action: "DELETE",
        actor_email: user.email ?? null,
        summary: `Menghapus transaksi ${target.direction} Rp ${target.amount} — ${target.description}`,
      });
      revalidatePath("/cash-flow");
      return { success: true };
    }

    const supabase = await createClient();
    const { data: target } = await supabase
      .from("cash_transactions")
      .select("tx_date, direction, amount, description")
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .maybeSingle();
    if (!target) return { error: "Transaksi tidak ditemukan." };
    const lockErr = await assertPeriodUnlocked(
      workspace.id,
      target.tx_date as string
    );
    if (lockErr) return { error: lockErr };
    await supabase
      .from("cash_transactions")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "TRANSACTION",
      entity_id: id,
      action: "DELETE",
      actor_email: user.email ?? null,
      summary: `Menghapus transaksi ${target.direction} Rp ${target.amount} — ${target.description}`,
    });
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus transaksi." };
  }
}

export async function upsertCashflowInvoiceAction(
  input: z.input<typeof invoiceSchema>
): Promise<{ invoice?: CashflowInvoice; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = invoiceSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input AR/AP tidak valid." };
    }
    const d = parsed.data;
    const today = new Date().toISOString().slice(0, 10);
    const status: CashflowInvoiceStatus = d.due_date < today ? "OVERDUE" : "UNPAID";

    const payload = {
      workspace_id: workspace.id,
      kind: d.kind,
      party_name: d.party_name,
      invoice_no: d.invoice_no?.trim() || null,
      issue_date: d.issue_date,
      due_date: d.due_date,
      total_amount: d.total_amount,
      paid_amount: "0.00",
      outstanding_balance: d.total_amount,
      status,
      category: d.category,
      project_tag: d.project_tag?.trim() || null,
      notes: d.notes?.trim() || null,
    };

    if (isLocalDevMode()) {
      const saved = localUpsertCashflowInvoice({ id: d.id ?? null, ...payload });
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "INVOICE",
        entity_id: saved.id,
        action: d.id ? "UPDATE" : "CREATE",
        actor_email: user.email ?? null,
        summary: `${d.kind} ${d.party_name} Rp ${d.total_amount}`,
      });
      revalidatePath("/cash-flow");
      return { invoice: saved };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cashflow_invoices")
      .insert(payload)
      .select("*")
      .single();
    if (error || !data) return { error: error?.message || "Gagal menyimpan AR/AP." };
    const saved = data as CashflowInvoice;
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "INVOICE",
      entity_id: saved.id,
      action: "CREATE",
      actor_email: user.email ?? null,
      summary: `${d.kind} ${d.party_name} Rp ${d.total_amount}`,
    });
    revalidatePath("/cash-flow");
    return { invoice: saved };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menyimpan AR/AP." };
  }
}

export async function recordCashflowInvoicePaymentAction(
  input: z.input<typeof invoicePaymentSchema>
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = invoicePaymentSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input pembayaran tidak valid." };
    }
    const d = parsed.data;
    const lockErr = await assertPeriodUnlocked(workspace.id, d.payment_date);
    if (lockErr) return { error: lockErr };

    let invoice: CashflowInvoice | undefined;
    if (isLocalDevMode()) {
      invoice = localGetCashflowBundle(workspace.id).invoices.find(
        (i) => i.id === d.invoice_id
      );
    } else {
      const supabase = await createClient();
      const { data } = await supabase
        .from("cashflow_invoices")
        .select("*")
        .eq("id", d.invoice_id)
        .eq("workspace_id", workspace.id)
        .maybeSingle();
      invoice = data as CashflowInvoice | undefined;
    }

    if (!invoice) return { error: "Tagihan AR/AP tidak ditemukan." };
    const payDec = new Decimal(d.amount);
    const outDec = new Decimal(invoice.outstanding_balance);
    if (payDec.gt(outDec)) {
      return { error: "Nominal pembayaran melebihi sisa tagihan." };
    }

    const newPaid = new Decimal(invoice.paid_amount).plus(payDec);
    const newOut = outDec.minus(payDec);
    const newStatus: CashflowInvoiceStatus = newOut.lte(0.01)
      ? "PAID"
      : "PARTIAL";

    const direction = invoice.kind === "RECEIVABLE" ? "IN" : "OUT";
    const desc = `${
      invoice.kind === "RECEIVABLE" ? "Pelunasan Piutang" : "Pembayaran Utang"
    } — ${invoice.party_name}${invoice.invoice_no ? ` (${invoice.invoice_no})` : ""}`;

    if (isLocalDevMode()) {
      const tx = localUpsertCashTransaction({
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.payment_date,
        direction,
        amount: d.amount,
        category: invoice.category,
        project_tag: invoice.project_tag,
        division_tag: null,
        description: desc,
        attachments: [],
        source_type: "INVOICE_PAYMENT",
        source_id: invoice.id,
        created_by_email: user.email ?? null,
      });
      localRecordCashflowInvoicePayment(
        {
          workspace_id: workspace.id,
          invoice_id: invoice.id,
          account_id: d.account_id,
          cash_transaction_id: tx.id,
          payment_date: d.payment_date,
          amount: d.amount,
          notes: d.notes?.trim() || null,
        },
        {
          paid_amount: newPaid.toFixed(2),
          outstanding_balance: newOut.toFixed(2),
          status: newStatus,
        }
      );
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "INVOICE_PAYMENT",
        entity_id: invoice.id,
        action: "PAYMENT",
        actor_email: user.email ?? null,
        summary: `${desc} Rp ${d.amount}`,
      });
      revalidatePath("/cash-flow");
      return { success: true };
    }

    const supabase = await createClient();
    const { data: txRow, error: txErr } = await supabase
      .from("cash_transactions")
      .insert({
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.payment_date,
        direction,
        amount: d.amount,
        category: invoice.category,
        project_tag: invoice.project_tag,
        description: desc,
        source_type: "INVOICE_PAYMENT",
        source_id: invoice.id,
        created_by_email: user.email ?? null,
      })
      .select("id")
      .single();
    if (txErr || !txRow) return { error: txErr?.message || "Gagal mencatat mutasi kas." };

    await supabase.from("cashflow_invoice_payments").insert({
      workspace_id: workspace.id,
      invoice_id: invoice.id,
      account_id: d.account_id,
      cash_transaction_id: txRow.id,
      payment_date: d.payment_date,
      amount: d.amount,
      notes: d.notes?.trim() || null,
    });
    await supabase
      .from("cashflow_invoices")
      .update({
        paid_amount: newPaid.toFixed(2),
        outstanding_balance: newOut.toFixed(2),
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", invoice.id);

    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "INVOICE_PAYMENT",
      entity_id: invoice.id,
      action: "PAYMENT",
      actor_email: user.email ?? null,
      summary: `${desc} Rp ${d.amount}`,
    });
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal mencatat pembayaran." };
  }
}

export async function deleteCashflowInvoiceAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      localDeleteCashflowInvoice(id);
    } else {
      const supabase = await createClient();
      await supabase
        .from("cashflow_invoices")
        .delete()
        .eq("id", id)
        .eq("workspace_id", workspace.id);
    }
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "INVOICE",
      entity_id: id,
      action: "DELETE",
      actor_email: user.email ?? null,
      summary: `Menghapus tagihan AR/AP`,
    });
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus tagihan." };
  }
}

export async function upsertRecurringRuleAction(
  input: z.input<typeof recurringSchema>
): Promise<{ rule?: CashflowRecurringRule; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = recurringSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input jadwal tidak valid." };
    }
    const d = parsed.data;
    const payload = {
      workspace_id: workspace.id,
      account_id: d.account_id,
      direction: d.direction,
      title: d.title,
      category: d.category,
      project_tag: d.project_tag?.trim() || null,
      division_tag: d.division_tag?.trim() || null,
      amount: d.amount,
      frequency: d.frequency,
      next_run_date: d.next_run_date,
      is_active: d.is_active ?? true,
      last_generated_at: null,
    };

    if (isLocalDevMode()) {
      const saved = localUpsertRecurringRule({ id: d.id ?? null, ...payload });
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "RECURRING",
        entity_id: saved.id,
        action: d.id ? "UPDATE" : "CREATE",
        actor_email: user.email ?? null,
        summary: `Jadwal ${saved.frequency}: ${saved.title} Rp ${saved.amount}`,
      });
      revalidatePath("/cash-flow");
      return { rule: saved };
    }

    const supabase = await createClient();
    const q = d.id
      ? supabase
          .from("cashflow_recurring_rules")
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq("id", d.id)
          .eq("workspace_id", workspace.id)
          .select("*")
          .single()
      : supabase.from("cashflow_recurring_rules").insert(payload).select("*").single();
    const { data, error } = await q;
    if (error || !data) return { error: error?.message || "Gagal menyimpan jadwal." };
    const saved = data as CashflowRecurringRule;
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "RECURRING",
      entity_id: saved.id,
      action: d.id ? "UPDATE" : "CREATE",
      actor_email: user.email ?? null,
      summary: `Jadwal ${saved.frequency}: ${saved.title} Rp ${saved.amount}`,
    });
    revalidatePath("/cash-flow");
    return { rule: saved };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menyimpan jadwal." };
  }
}

export async function executeRecurringRuleAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    let rule: CashflowRecurringRule | undefined;
    if (isLocalDevMode()) {
      rule = localGetCashflowBundle(workspace.id).recurringRules.find((r) => r.id === id);
    } else {
      const supabase = await createClient();
      const { data } = await supabase
        .from("cashflow_recurring_rules")
        .select("*")
        .eq("id", id)
        .eq("workspace_id", workspace.id)
        .maybeSingle();
      rule = data as CashflowRecurringRule | undefined;
    }
    if (!rule) return { error: "Jadwal tidak ditemukan." };
    const lockErr = await assertPeriodUnlocked(workspace.id, rule.next_run_date);
    if (lockErr) return { error: lockErr };

    const nextDate = advanceRecurringDate(rule.next_run_date, rule.frequency);
    const now = new Date().toISOString();

    if (isLocalDevMode()) {
      localUpsertCashTransaction({
        workspace_id: workspace.id,
        account_id: rule.account_id,
        tx_date: rule.next_run_date,
        direction: rule.direction,
        amount: rule.amount,
        category: rule.category,
        project_tag: rule.project_tag,
        division_tag: rule.division_tag,
        description: `[Berulang] ${rule.title}`,
        attachments: [],
        source_type: "RECURRING",
        source_id: rule.id,
        created_by_email: user.email ?? null,
      });
      localUpsertRecurringRule({
        ...rule,
        next_run_date: nextDate,
        last_generated_at: now,
      });
    } else {
      const supabase = await createClient();
      await supabase.from("cash_transactions").insert({
        workspace_id: workspace.id,
        account_id: rule.account_id,
        tx_date: rule.next_run_date,
        direction: rule.direction,
        amount: rule.amount,
        category: rule.category,
        project_tag: rule.project_tag,
        division_tag: rule.division_tag,
        description: `[Berulang] ${rule.title}`,
        source_type: "RECURRING",
        source_id: rule.id,
        created_by_email: user.email ?? null,
      });
      await supabase
        .from("cashflow_recurring_rules")
        .update({
          next_run_date: nextDate,
          last_generated_at: now,
          updated_at: now,
        })
        .eq("id", rule.id);
    }

    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "RECURRING",
      entity_id: rule.id,
      action: "EXECUTE",
      actor_email: user.email ?? null,
      summary: `Posting transaksi berulang: ${rule.title} (${rule.next_run_date})`,
    });
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal memposting jadwal." };
  }
}

export async function deleteRecurringRuleAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      localDeleteRecurringRule(id);
    } else {
      const supabase = await createClient();
      await supabase
        .from("cashflow_recurring_rules")
        .delete()
        .eq("id", id)
        .eq("workspace_id", workspace.id);
    }
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus jadwal." };
  }
}

export async function togglePeriodLockAction(input: {
  period_year: number;
  period_month: number;
  lock: boolean;
  reason: string;
}): Promise<{ lockRow?: CashflowPeriodLock | null; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    if (!input.lock && !isAdminUser(user.email, workspace)) {
      // Allow workspace owner to unlock only with explicit reason >= 3 chars
      if (input.reason.trim().length < 3) {
        return { error: "Alasan pembukaan kunci periode wajib diisi (min. 3 karakter)." };
      }
    }
    if (input.reason.trim().length < 3) {
      return { error: "Alasan tutup/buka buku wajib diisi (min. 3 karakter)." };
    }

    if (isLocalDevMode()) {
      const row = localTogglePeriodLock({
        workspace_id: workspace.id,
        period_year: input.period_year,
        period_month: input.period_month,
        lock: input.lock,
        reason: input.reason.trim(),
        actor_email: user.email ?? null,
      });
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "PERIOD_LOCK",
        entity_id: `${input.period_year}-${input.period_month}`,
        action: input.lock ? "LOCK" : "UNLOCK",
        actor_email: user.email ?? null,
        summary: `${input.lock ? "Tutup buku" : "Buka buku"} ${String(input.period_month).padStart(2, "0")}/${input.period_year}: ${input.reason.trim()}`,
      });
      revalidatePath("/cash-flow");
      return { lockRow: row };
    }

    const supabase = await createClient();
    if (!input.lock) {
      await supabase
        .from("cashflow_period_locks")
        .delete()
        .eq("workspace_id", workspace.id)
        .eq("period_year", input.period_year)
        .eq("period_month", input.period_month);
      await writeAudit({
        workspace_id: workspace.id,
        entity_type: "PERIOD_LOCK",
        entity_id: `${input.period_year}-${input.period_month}`,
        action: "UNLOCK",
        actor_email: user.email ?? null,
        summary: `Buka buku ${String(input.period_month).padStart(2, "0")}/${input.period_year}: ${input.reason.trim()}`,
      });
      revalidatePath("/cash-flow");
      return { lockRow: null };
    }

    const { data, error } = await supabase
      .from("cashflow_period_locks")
      .upsert(
        {
          workspace_id: workspace.id,
          period_year: input.period_year,
          period_month: input.period_month,
          reason: input.reason.trim(),
          locked_by_email: user.email ?? null,
          locked_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id,period_year,period_month" }
      )
      .select("*")
      .single();
    if (error) return { error: error.message };
    await writeAudit({
      workspace_id: workspace.id,
      entity_type: "PERIOD_LOCK",
      entity_id: `${input.period_year}-${input.period_month}`,
      action: "LOCK",
      actor_email: user.email ?? null,
      summary: `Tutup buku ${String(input.period_month).padStart(2, "0")}/${input.period_year}: ${input.reason.trim()}`,
    });
    revalidatePath("/cash-flow");
    return { lockRow: data as CashflowPeriodLock };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal mengubah status periode." };
  }
}

const recordReimbursementSchema = z.object({
  request_id: z.string().uuid("ID pengajuan tidak valid."),
  account_id: z.string().uuid("Akun kas wajib dipilih."),
  tx_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  amount: numPos,
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1, "Deskripsi wajib diisi.").max(300),
  reason: z.string().trim().max(240).optional().nullable(),
});

export async function recordReimbursementToCashflowAction(
  input: z.input<typeof recordReimbursementSchema>
): Promise<{
  transaction?: CashTransaction;
  auditLog?: CashflowAuditLog;
  error?: string;
}> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = recordReimbursementSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Input pencatatan tidak valid.",
      };
    }
    const d = parsed.data;
    const lockErr = await assertPeriodUnlocked(workspace.id, d.tx_date);
    if (lockErr) return { error: lockErr };

    let account: CashAccount | undefined;
    let existingTx: CashTransaction | undefined;
    let reqNo = "";
    let origAmount = d.amount;

    if (isLocalDevMode()) {
      const bundle = localGetCashflowBundle(workspace.id);
      account = bundle.accounts.find((a) => a.id === d.account_id);
      existingTx = bundle.transactions.find(
        (t) => t.source_type === "REIMBURSEMENT" && t.source_id === d.request_id
      );
      const { localListReimbursements } = await import("@/lib/local-store");
      const req = localListReimbursements().find((r) => r.id === d.request_id);
      if (!req) return { error: "Pengajuan / Reimbursement tidak ditemukan." };
      reqNo = req.request_no;
      origAmount = req.total_amount;
    } else {
      const supabase = await createClient();
      const [{ data: accData }, { data: reqData }, { data: txData }] =
        await Promise.all([
          supabase
            .from("cash_accounts")
            .select("*")
            .eq("id", d.account_id)
            .eq("workspace_id", workspace.id)
            .maybeSingle(),
          supabase
            .from("reimbursement_requests")
            .select("id, request_no, total_amount")
            .eq("id", d.request_id)
            .eq("workspace_id", workspace.id)
            .maybeSingle(),
          supabase
            .from("cash_transactions")
            .select("*")
            .eq("workspace_id", workspace.id)
            .eq("source_type", "REIMBURSEMENT")
            .eq("source_id", d.request_id)
            .maybeSingle(),
        ]);
      account = accData as CashAccount | undefined;
      if (!reqData) return { error: "Pengajuan / Reimbursement tidak ditemukan." };
      reqNo = reqData.request_no as string;
      origAmount = String(reqData.total_amount ?? d.amount);
      existingTx = txData as CashTransaction | undefined;
    }

    if (!account) return { error: "Akun kas tidak ditemukan." };
    if (
      account.account_type === "PETTY_CASH" &&
      account.max_tx_limit &&
      new Decimal(d.amount).gt(account.max_tx_limit)
    ) {
      return {
        error: `Nominal melebihi plafon maksimal Petty Cash (${account.max_tx_limit}).`,
      };
    }

    const reasonSuffix = d.reason?.trim() ? ` • Alasan: ${d.reason.trim()}` : "";
    const isUpdate = Boolean(existingTx);
    const prevAmt = existingTx ? existingTx.amount : origAmount;
    const summary = isUpdate
      ? `Ubah nilai Cash Flow ${reqNo}: Rp ${prevAmt} -> Rp ${d.amount}${reasonSuffix}`
      : `Catat ${reqNo} ke Cash Flow (${account.name}): Rp ${d.amount}${
          new Decimal(d.amount).eq(origAmount)
            ? ""
            : ` (nominal pengajuan awal Rp ${origAmount})`
        }${reasonSuffix}`;

    const auditPayload = {
      workspace_id: workspace.id,
      entity_type: "REIMBURSEMENT",
      entity_id: d.request_id,
      action: isUpdate ? "UPDATE_CASHFLOW" : "RECORD_CASHFLOW",
      actor_email: user.email ?? null,
      summary,
      metadata: {
        request_no: reqNo,
        previous_amount: prevAmt,
        new_amount: d.amount,
        account_name: account.name,
        reason: d.reason?.trim() || null,
      },
    };

    if (isLocalDevMode()) {
      const tx = localUpsertCashTransaction({
        id: existingTx?.id ?? null,
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.tx_date,
        direction: "OUT",
        amount: d.amount,
        category: d.category,
        project_tag: existingTx?.project_tag ?? null,
        division_tag: existingTx?.division_tag ?? null,
        description: d.description,
        attachments: existingTx?.attachments ?? [],
        source_type: "REIMBURSEMENT",
        source_id: d.request_id,
        created_by_email: user.email ?? null,
      });
      localUpdateReimbursementStatus(d.request_id, "PAID");
      const auditLog = localAppendCashflowAuditLog(auditPayload);
      revalidatePath("/reimbursement");
      revalidatePath("/cash-flow");
      return { transaction: tx, auditLog };
    }

    const supabase = await createClient();
    const txPayload = {
      workspace_id: workspace.id,
      account_id: d.account_id,
      tx_date: d.tx_date,
      direction: "OUT" as const,
      amount: d.amount,
      category: d.category,
      description: d.description,
      source_type: "REIMBURSEMENT",
      source_id: d.request_id,
      created_by_email: user.email ?? null,
    };
    const txQuery = existingTx
      ? supabase
          .from("cash_transactions")
          .update({ ...txPayload, updated_at: new Date().toISOString() })
          .eq("id", existingTx.id)
          .eq("workspace_id", workspace.id)
          .select("*")
          .single()
      : supabase.from("cash_transactions").insert(txPayload).select("*").single();

    const { data: txRow, error: txErr } = await txQuery;
    if (txErr || !txRow) {
      return { error: txErr?.message || "Gagal mencatat ke Cash Flow." };
    }

    await supabase
      .from("reimbursement_requests")
      .update({ status: "PAID", updated_at: new Date().toISOString() })
      .eq("id", d.request_id)
      .eq("workspace_id", workspace.id);

    const { data: logRow } = await supabase
      .from("cashflow_audit_logs")
      .insert(auditPayload)
      .select("*")
      .single();

    revalidatePath("/reimbursement");
    revalidatePath("/cash-flow");
    return {
      transaction: txRow as CashTransaction,
      auditLog: (logRow as CashflowAuditLog | null) ?? undefined,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal mencatat ke Cash Flow.",
    };
  }
}

const reportLinkSchema = z.object({
  title: z.string().trim().min(1, "Judul laporan wajib diisi.").max(120),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai tidak valid."),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal akhir tidak valid."),
  account_id: z.string().uuid().nullable().optional(),
  access_code: z.string().trim().max(32).optional().nullable(),
  expires_days: z.number().int().min(0).max(365).optional(),
});

function generateAccessCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `CF-${code}`;
}

export async function createCashflowReportLinkAction(
  input: z.input<typeof reportLinkSchema>
): Promise<{ link?: CashflowReportLink; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = reportLinkSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input link laporan tidak valid." };
    }
    const d = parsed.data;
    if (d.date_from > d.date_to) {
      return { error: "Tanggal mulai tidak boleh melebihi tanggal akhir." };
    }
    const customCode = (d.access_code ?? "").trim();
    if (customCode && customCode.length < 4) {
      return { error: "Token kredensial minimal 4 karakter." };
    }
    const accessCode = customCode || generateAccessCode();
    const shareToken = crypto.randomBytes(16).toString("hex");
    const expiresAt =
      d.expires_days && d.expires_days > 0
        ? new Date(Date.now() + d.expires_days * 86_400_000).toISOString()
        : null;

    const payload = {
      workspace_id: workspace.id,
      title: d.title,
      date_from: d.date_from,
      date_to: d.date_to,
      account_id: d.account_id ?? null,
      share_token: shareToken,
      access_code: accessCode,
      expires_at: expiresAt,
      is_active: true,
      created_by_email: user.email ?? null,
    };

    if (isLocalDevMode()) {
      const link = localCreateCashflowReportLink(payload);
      localAppendCashflowAuditLog({
        workspace_id: workspace.id,
        entity_type: "REPORT_LINK",
        entity_id: link.id,
        action: "CREATE",
        actor_email: user.email ?? null,
        summary: `Buat link laporan "${link.title}" (${link.date_from} s/d ${link.date_to})`,
      });
      revalidatePath("/cash-flow");
      return { link };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cashflow_report_links")
      .insert(payload)
      .select("*")
      .single();
    if (error || !data) {
      return { error: error?.message || "Gagal membuat link laporan." };
    }
    const link = data as CashflowReportLink;
    await supabase.from("cashflow_audit_logs").insert({
      workspace_id: workspace.id,
      entity_type: "REPORT_LINK",
      entity_id: link.id,
      action: "CREATE",
      actor_email: user.email ?? null,
      summary: `Buat link laporan "${link.title}" (${link.date_from} s/d ${link.date_to})`,
    });
    revalidatePath("/cash-flow");
    return { link };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal membuat link laporan." };
  }
}

export async function deleteCashflowReportLinkAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      localDeleteCashflowReportLink(id);
    } else {
      const supabase = await createClient();
      await supabase
        .from("cashflow_report_links")
        .delete()
        .eq("id", id)
        .eq("workspace_id", workspace.id);
    }
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus link laporan." };
  }
}
