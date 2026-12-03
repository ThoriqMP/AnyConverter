"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localCreateDebtBranch,
  localCreateDebtTransaction,
  localCreateDebtVendor,
  localDeleteDebtBranch,
  localDeleteDebtTransaction,
  localGetDebtBranch,
  localUpdateDebtTransaction,
} from "@/lib/local-store";
import { computeDebtTransactionFields } from "@/lib/kartu-utang/analytics";
import type {
  DebtBranch,
  DebtDocumentType,
  DebtTaxType,
  DebtTransaction,
  DebtVendor,
} from "@/types/database";

export async function createDebtBranchAction(input: {
  name: string;
  company_name?: string;
  description?: string;
  currency?: string;
}): Promise<{ branch?: DebtBranch; error?: string }> {
  const { workspace } = await requireWorkspace();
  const name = input.name.trim();
  if (!name) return { error: "Nama branch wajib diisi." };

  if (isLocalDevMode()) {
    const branch = localCreateDebtBranch({
      name,
      company_name: input.company_name?.trim() || null,
      description: input.description?.trim() || null,
      currency: input.currency?.trim() || "IDR",
    });
    revalidatePath("/kartu-utang");
    return { branch };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("debt_branches")
    .insert({
      workspace_id: workspace.id,
      name,
      company_name: input.company_name?.trim() || null,
      description: input.description?.trim() || null,
      currency: input.currency?.trim() || "IDR",
    })
    .select("*")
    .single();

  if (error) return { error: error.message };
  revalidatePath("/kartu-utang");
  return { branch: data as DebtBranch };
}

export async function deleteDebtBranchAction(
  branchId: string
): Promise<{ success: boolean; error?: string }> {
  await requireWorkspace();
  if (isLocalDevMode()) {
    const ok = localDeleteDebtBranch(branchId);
    revalidatePath("/kartu-utang");
    return { success: ok };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("debt_branches")
    .delete()
    .eq("id", branchId);
  if (error) return { success: false, error: error.message };
  revalidatePath("/kartu-utang");
  return { success: true };
}

export async function createDebtVendorAction(input: {
  branchId: string;
  vendor_name: string;
  category: string;
  tax_type: DebtTaxType;
  address?: string;
  phone?: string;
  bank_name?: string;
  bank_account_holder?: string;
  bank_account_number?: string;
}): Promise<{ vendor?: DebtVendor; error?: string }> {
  await requireWorkspace();
  const vendorName = input.vendor_name.trim();
  if (!vendorName) return { error: "Nama vendor wajib diisi." };

  const payload = {
    branch_id: input.branchId,
    sheet_name: null,
    vendor_name: vendorName,
    category: input.category.trim() || "Umum",
    tax_type: input.tax_type,
    address: input.address?.trim() || null,
    phone: input.phone?.trim() || null,
    bank_name: input.bank_name?.trim() || null,
    bank_account_holder: input.bank_account_holder?.trim() || null,
    bank_account_number: input.bank_account_number?.trim() || null,
  };

  if (isLocalDevMode()) {
    const vendor = localCreateDebtVendor(payload);
    revalidatePath(`/kartu-utang/${input.branchId}`);
    return { vendor };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("debt_vendors")
    .insert(payload)
    .select("*")
    .single();

  if (error) return { error: error.message };
  revalidatePath(`/kartu-utang/${input.branchId}`);
  return { vendor: data as DebtVendor };
}

export async function createDebtTransactionAction(input: {
  branchId: string;
  vendor_id: string;
  category: string;
  document_type?: DebtDocumentType;
  tax_invoice_no?: string;
  invoice_no?: string;
  invoice_date?: string;
  invoice_received_date?: string;
  due_date?: string;
  arrival_date?: string;
  product_name: string;
  qty?: number | string;
  unit?: string;
  unit_price?: number | string;
  ppn_rate?: number | string;
  pph_type?: string;
  pph_rate?: number | string;
  pph_amount?: number | string;
  other_fee?: number | string;
  bank_admin_fee?: number | string;
  payment_amount?: number | string;
  payment_date?: string;
  notes?: string;
}): Promise<{ transaction?: DebtTransaction; error?: string }> {
  await requireWorkspace();
  if (!input.vendor_id) return { error: "Vendor wajib dipilih." };
  if (!input.product_name.trim()) return { error: "Nama produk/jasa wajib diisi." };

  const computed = computeDebtTransactionFields({
    qty: input.qty ?? 1,
    unit_price: input.unit_price ?? 0,
    ppn_rate: input.ppn_rate ?? 11,
    pph_rate: input.pph_rate ?? 0,
    pph_amount: input.pph_amount,
    other_fee: input.other_fee ?? 0,
    bank_admin_fee: input.bank_admin_fee ?? 0,
    payment_amount: input.payment_amount ?? 0,
    due_date: input.due_date || null,
  });

  const pphRateNum = Number(input.pph_rate ?? 0);
  const resolvedPphType =
    input.pph_type?.trim() ||
    (pphRateNum > 0 ? `PPh ${pphRateNum}%` : null);

  const payload = {
    branch_id: input.branchId,
    vendor_id: input.vendor_id,
    category: input.category.trim() || "Umum",
    document_type: input.document_type ?? "INVOICE",
    tax_invoice_no: input.tax_invoice_no?.trim() || null,
    row_no: null,
    invoice_no: input.invoice_no?.trim() || null,
    invoice_date: input.invoice_date || null,
    invoice_received_date: input.invoice_received_date || null,
    invoice_receipt_note: null,
    qty: new Decimal(input.qty || 1).toFixed(4),
    unit: input.unit?.trim() || null,
    product_name: input.product_name.trim(),
    unit_price: new Decimal(input.unit_price || 0).toFixed(2),
    amount: computed.amount,
    ppn_rate: new Decimal(input.ppn_rate ?? 11).toFixed(2),
    ppn_amount: computed.ppn_amount,
    pph_type: resolvedPphType,
    pph_amount: computed.pph_amount,
    other_fee: new Decimal(input.other_fee || 0).toFixed(2),
    bank_admin_fee: new Decimal(input.bank_admin_fee || 0).toFixed(2),
    total_amount: computed.total_amount,
    payment_date: input.payment_date || null,
    payment_amount: new Decimal(input.payment_amount || 0).toFixed(2),
    outstanding_balance: computed.outstanding_balance,
    arrival_date: input.arrival_date || null,
    due_date: input.due_date || null,
    shift_to: null,
    notes: input.notes?.trim() || null,
    status: computed.status,
  };

  if (isLocalDevMode()) {
    const tx = localCreateDebtTransaction(payload);
    revalidatePath(`/kartu-utang/${input.branchId}`);
    return { transaction: tx };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("debt_transactions")
    .insert(payload)
    .select("*")
    .single();
  if (error) return { error: error.message };
  revalidatePath(`/kartu-utang/${input.branchId}`);
  return { transaction: data as DebtTransaction };
}

export async function recordDebtPaymentAction(input: {
  branchId: string;
  transactionId: string;
  amount: number | string;
  payment_date: string;
  notes?: string;
}): Promise<{ transaction?: DebtTransaction; error?: string }> {
  await requireWorkspace();
  const payAdd = new Decimal(input.amount || 0);
  if (payAdd.lte(0)) return { error: "Nominal pembayaran harus > 0." };

  if (isLocalDevMode()) {
    const data = localGetDebtBranch(input.branchId);
    const existing = data?.transactions.find((t) => t.id === input.transactionId);
    if (!existing) return { error: "Transaksi tidak ditemukan." };

    const newPaid = new Decimal(existing.payment_amount).plus(payAdd);
    const computed = computeDebtTransactionFields({
      amount: existing.amount,
      ppn_rate: existing.ppn_rate,
      ppn_amount: existing.ppn_amount,
      pph_amount: existing.pph_amount,
      other_fee: existing.other_fee,
      bank_admin_fee: existing.bank_admin_fee,
      total_amount: existing.total_amount,
      payment_amount: newPaid.toFixed(2),
      due_date: existing.due_date,
    });

    const updated = localUpdateDebtTransaction(input.transactionId, {
      payment_amount: newPaid.toFixed(2),
      payment_date: input.payment_date,
      outstanding_balance: computed.outstanding_balance,
      status: computed.status,
      notes: input.notes?.trim()
        ? [existing.notes, input.notes.trim()].filter(Boolean).join(" | ")
        : existing.notes,
    });
    revalidatePath(`/kartu-utang/${input.branchId}`);
    return { transaction: updated ?? undefined };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchErr } = await supabase
    .from("debt_transactions")
    .select("*")
    .eq("id", input.transactionId)
    .single();
  if (fetchErr || !existing) return { error: "Transaksi tidak ditemukan." };

  const newPaid = new Decimal(existing.payment_amount).plus(payAdd);
  const computed = computeDebtTransactionFields({
    amount: existing.amount,
    ppn_rate: existing.ppn_rate,
    ppn_amount: existing.ppn_amount,
    pph_amount: existing.pph_amount,
    other_fee: existing.other_fee,
    bank_admin_fee: existing.bank_admin_fee,
    total_amount: existing.total_amount,
    payment_amount: newPaid.toFixed(2),
    due_date: existing.due_date,
  });

  await supabase.from("debt_payments").insert({
    transaction_id: input.transactionId,
    payment_date: input.payment_date,
    amount: payAdd.toFixed(2),
    notes: input.notes?.trim() || null,
  });

  const { data: updated, error: updErr } = await supabase
    .from("debt_transactions")
    .update({
      payment_amount: newPaid.toFixed(2),
      payment_date: input.payment_date,
      outstanding_balance: computed.outstanding_balance,
      status: computed.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.transactionId)
    .select("*")
    .single();

  if (updErr) return { error: updErr.message };
  revalidatePath(`/kartu-utang/${input.branchId}`);
  return { transaction: updated as DebtTransaction };
}

export async function updateDebtTransactionAction(input: {
  branchId: string;
  transactionId: string;
  vendor_id: string;
  category: string;
  document_type?: DebtDocumentType;
  tax_invoice_no?: string;
  invoice_no?: string;
  invoice_date?: string;
  invoice_received_date?: string;
  due_date?: string;
  product_name: string;
  qty?: number | string;
  unit?: string;
  unit_price?: number | string;
  ppn_rate?: number | string;
  pph_type?: string;
  pph_rate?: number | string;
  other_fee?: number | string;
  bank_admin_fee?: number | string;
  notes?: string;
}): Promise<{ transaction?: DebtTransaction; error?: string }> {
  await requireWorkspace();
  if (!input.vendor_id) return { error: "Vendor wajib dipilih." };
  if (!input.product_name.trim()) return { error: "Nama produk/jasa wajib diisi." };

  let existingPaid = "0";
  if (isLocalDevMode()) {
    const data = localGetDebtBranch(input.branchId);
    const existing = data?.transactions.find((t) => t.id === input.transactionId);
    if (!existing) return { error: "Transaksi tidak ditemukan." };
    existingPaid = existing.payment_amount;
  } else {
    const supabase = await createClient();
    const { data: existing, error: fetchErr } = await supabase
      .from("debt_transactions")
      .select("payment_amount")
      .eq("id", input.transactionId)
      .eq("branch_id", input.branchId)
      .single();
    if (fetchErr || !existing) return { error: "Transaksi tidak ditemukan." };
    existingPaid = String(existing.payment_amount ?? "0");
  }

  const computed = computeDebtTransactionFields({
    qty: input.qty ?? 1,
    unit_price: input.unit_price ?? 0,
    ppn_rate: input.ppn_rate ?? 11,
    pph_rate: input.pph_rate ?? 0,
    other_fee: input.other_fee ?? 0,
    bank_admin_fee: input.bank_admin_fee ?? 0,
    payment_amount: existingPaid,
    due_date: input.due_date || null,
  });

  const pphRateNum = Number(input.pph_rate ?? 0);
  const resolvedPphType =
    input.pph_type?.trim() || (pphRateNum > 0 ? `PPh ${pphRateNum}%` : null);

  const patch = {
    vendor_id: input.vendor_id,
    category: input.category.trim() || "Umum",
    document_type: input.document_type ?? "INVOICE",
    tax_invoice_no: input.tax_invoice_no?.trim() || null,
    invoice_no: input.invoice_no?.trim() || null,
    invoice_date: input.invoice_date || null,
    invoice_received_date: input.invoice_received_date || null,
    due_date: input.due_date || null,
    product_name: input.product_name.trim(),
    qty: new Decimal(input.qty || 1).toFixed(4),
    unit: input.unit?.trim() || null,
    unit_price: new Decimal(input.unit_price || 0).toFixed(2),
    amount: computed.amount,
    ppn_rate: new Decimal(input.ppn_rate ?? 11).toFixed(2),
    ppn_amount: computed.ppn_amount,
    pph_type: resolvedPphType,
    pph_amount: computed.pph_amount,
    other_fee: new Decimal(input.other_fee || 0).toFixed(2),
    bank_admin_fee: new Decimal(input.bank_admin_fee || 0).toFixed(2),
    total_amount: computed.total_amount,
    outstanding_balance: computed.outstanding_balance,
    notes: input.notes?.trim() || null,
    status: computed.status,
  };

  if (isLocalDevMode()) {
    const updated = localUpdateDebtTransaction(input.transactionId, patch);
    revalidatePath(`/kartu-utang/${input.branchId}`);
    return { transaction: updated ?? undefined };
  }

  const supabase = await createClient();
  const { data: updated, error: updErr } = await supabase
    .from("debt_transactions")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", input.transactionId)
    .eq("branch_id", input.branchId)
    .select("*")
    .single();

  if (updErr) return { error: updErr.message };
  revalidatePath(`/kartu-utang/${input.branchId}`);
  return { transaction: updated as DebtTransaction };
}

export async function deleteDebtTransactionAction(
  branchId: string,
  transactionId: string
): Promise<{ success: boolean; error?: string }> {
  await requireWorkspace();
  if (isLocalDevMode()) {
    const ok = localDeleteDebtTransaction(transactionId);
    revalidatePath(`/kartu-utang/${branchId}`);
    return { success: ok };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("debt_transactions")
    .delete()
    .eq("id", transactionId);
  if (error) return { success: false, error: error.message };
  revalidatePath(`/kartu-utang/${branchId}`);
  return { success: true };
}
