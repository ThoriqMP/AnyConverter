"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localAppendCashflowAuditLog,
  localCreateEmployeeLoan,
  localDeleteEmployeeLoan,
  localGetCashflowBundle,
  localListEmployeeLoans,
  localUpdateEmployeeLoanAndInstallment,
  localUpsertCashTransaction,
} from "@/lib/local-store";
import { advanceRecurringDate, isDateLocked } from "@/lib/cashflow/engine";
import type {
  EmployeeInstallmentStatus,
  EmployeeLoan,
  EmployeeLoanInstallment,
  EmployeeLoanWithInstallments,
} from "@/types/database";

const createLoanSchema = z.object({
  employee_name: z.string().trim().min(2, "Nama karyawan wajib diisi.").max(100),
  employee_division: z.string().trim().max(80).optional().nullable(),
  loan_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  account_id: z.string().uuid("Rekening Cash Flow wajib dipilih."),
  principal_amount: z.union([z.number(), z.string()]).transform((v) => {
    const d = new Decimal(v || 0);
    if (d.lte(0)) throw new Error("Nominal pinjaman harus lebih dari 0.");
    return d.toFixed(2);
  }),
  tenor_count: z.coerce
    .number()
    .int()
    .min(1, "Tenor minimal 1 kali.")
    .max(120, "Tenor maksimal 120 kali."),
  first_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai cicilan tidak valid."),
  notes: z.string().trim().max(300).optional().nullable(),
});

const payInstallmentSchema = z.object({
  loan_id: z.string().uuid(),
  installment_id: z.string().uuid(),
  account_id: z.string().uuid("Rekening penerima wajib dipilih."),
  paid_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal bayar tidak valid."),
  amount: z.union([z.number(), z.string()]).transform((v) => {
    const d = new Decimal(v || 0);
    if (d.lte(0)) throw new Error("Nominal pembayaran harus lebih dari 0.");
    return d.toFixed(2);
  }),
  notes: z.string().trim().max(240).optional().nullable(),
});

function buildInstallments(
  workspaceId: string,
  principal: string,
  tenor: number,
  firstDueDate: string
): Array<Omit<EmployeeLoanInstallment, "id" | "loan_id">> {
  const total = new Decimal(principal);
  const perMonth = total.div(tenor).toDecimalPlaces(0, Decimal.ROUND_DOWN);
  let remaining = total;
  let dueDate = firstDueDate;
  const rows: Array<Omit<EmployeeLoanInstallment, "id" | "loan_id">> = [];

  for (let i = 1; i <= tenor; i++) {
    const amt = i === tenor ? remaining : perMonth;
    remaining = remaining.minus(amt);
    rows.push({
      workspace_id: workspaceId,
      installment_no: i,
      due_date: dueDate,
      amount_due: amt.toFixed(2),
      amount_paid: "0.00",
      status: "UNPAID",
      paid_at: null,
      account_id: null,
      cash_transaction_id: null,
      notes: null,
    });
    dueDate = advanceRecurringDate(dueDate, "MONTHLY");
  }
  return rows;
}

async function checkLocked(workspaceId: string, isoDate: string): Promise<string | null> {
  if (isLocalDevMode()) {
    const lock = isDateLocked(isoDate, localGetCashflowBundle(workspaceId).periodLocks);
    return lock
      ? `Periode ${String(lock.period_month).padStart(2, "0")}/${lock.period_year} sudah ditutup (${lock.reason}).`
      : null;
  }
  const m = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (!m) return null;
  const supabase = await createClient();
  const { data: lock } = await supabase
    .from("cashflow_period_locks")
    .select("period_month, period_year, reason")
    .eq("workspace_id", workspaceId)
    .eq("period_year", Number(m[1]))
    .eq("period_month", Number(m[2]))
    .maybeSingle();
  return lock
    ? `Periode ${String(lock.period_month).padStart(2, "0")}/${lock.period_year} sudah ditutup (${lock.reason}).`
    : null;
}

export async function createEmployeeLoanAction(
  input: z.input<typeof createLoanSchema>
): Promise<{ loan?: EmployeeLoanWithInstallments; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = createLoanSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input pinjaman tidak valid." };
    }
    const d = parsed.data;
    const lockErr = await checkLocked(workspace.id, d.loan_date);
    if (lockErr) return { error: lockErr };

    const ym = `${d.loan_date.slice(2, 4)}${d.loan_date.slice(5, 7)}`;
    const rand = String(Math.floor(100 + Math.random() * 900));
    const loanNo = `KBN-${ym}-${rand}`;
    const installments = buildInstallments(
      workspace.id,
      d.principal_amount,
      d.tenor_count,
      d.first_due_date
    );
    const txDesc = `Pinjaman Karyawan — ${d.employee_name} (${loanNo}, Tenor ${d.tenor_count}x)`;

    if (isLocalDevMode()) {
      const tx = localUpsertCashTransaction({
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.loan_date,
        direction: "OUT",
        amount: d.principal_amount,
        category: "Piutang / Utang",
        project_tag: null,
        division_tag: d.employee_division?.trim() || null,
        description: txDesc,
        attachments: [],
        source_type: "KASBON_DISBURSEMENT",
        source_id: null,
        created_by_email: user.email ?? null,
      });
      const loan = localCreateEmployeeLoan(
        {
          workspace_id: workspace.id,
          loan_no: loanNo,
          employee_name: d.employee_name,
          employee_division: d.employee_division?.trim() || null,
          loan_date: d.loan_date,
          account_id: d.account_id,
          cash_transaction_id: tx.id,
          principal_amount: d.principal_amount,
          tenor_count: d.tenor_count,
          first_due_date: d.first_due_date,
          paid_amount: "0.00",
          remaining_balance: d.principal_amount,
          status: "ACTIVE",
          notes: d.notes?.trim() || null,
          created_by_email: user.email ?? null,
        },
        installments
      );
      localAppendCashflowAuditLog({
        workspace_id: workspace.id,
        entity_type: "KASBON",
        entity_id: loan.id,
        action: "CREATE",
        actor_email: user.email ?? null,
        summary: `${txDesc} Rp ${d.principal_amount}`,
      });
      revalidatePath("/kasbon");
      revalidatePath("/cash-flow");
      return { loan };
    }

    const supabase = await createClient();
    const { data: txRow, error: txErr } = await supabase
      .from("cash_transactions")
      .insert({
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.loan_date,
        direction: "OUT",
        amount: d.principal_amount,
        category: "Piutang / Utang",
        division_tag: d.employee_division?.trim() || null,
        description: txDesc,
        source_type: "KASBON_DISBURSEMENT",
        created_by_email: user.email ?? null,
      })
      .select("id")
      .single();
    if (txErr || !txRow) {
      return { error: txErr?.message || "Gagal mencatat pencairan ke Cash Flow." };
    }

    const { data: loanRow, error: loanErr } = await supabase
      .from("employee_loans")
      .insert({
        workspace_id: workspace.id,
        loan_no: loanNo,
        employee_name: d.employee_name,
        employee_division: d.employee_division?.trim() || null,
        loan_date: d.loan_date,
        account_id: d.account_id,
        cash_transaction_id: txRow.id,
        principal_amount: d.principal_amount,
        tenor_count: d.tenor_count,
        first_due_date: d.first_due_date,
        paid_amount: "0.00",
        remaining_balance: d.principal_amount,
        status: "ACTIVE",
        notes: d.notes?.trim() || null,
        created_by_email: user.email ?? null,
      })
      .select("*")
      .single();
    if (loanErr || !loanRow) {
      await supabase.from("cash_transactions").delete().eq("id", txRow.id);
      return { error: loanErr?.message || "Gagal menyimpan pinjaman." };
    }

    const { data: instRows, error: instErr } = await supabase
      .from("employee_loan_installments")
      .insert(installments.map((it) => ({ ...it, loan_id: loanRow.id })))
      .select("*");
    if (instErr) {
      return { error: instErr.message };
    }

    await supabase.from("cashflow_audit_logs").insert({
      workspace_id: workspace.id,
      entity_type: "KASBON",
      entity_id: loanRow.id,
      action: "CREATE",
      actor_email: user.email ?? null,
      summary: `${txDesc} Rp ${d.principal_amount}`,
    });

    revalidatePath("/kasbon");
    revalidatePath("/cash-flow");
    return {
      loan: {
        ...(loanRow as EmployeeLoan),
        installments: ((instRows ?? []) as EmployeeLoanInstallment[]).sort(
          (a, b) => a.installment_no - b.installment_no
        ),
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal mencatat pinjaman." };
  }
}

export async function payEmployeeLoanInstallmentAction(
  input: z.input<typeof payInstallmentSchema>
): Promise<{ loan?: EmployeeLoanWithInstallments; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = payInstallmentSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message || "Input cicilan tidak valid." };
    }
    const d = parsed.data;
    const lockErr = await checkLocked(workspace.id, d.paid_at);
    if (lockErr) return { error: lockErr };

    let loan: EmployeeLoanWithInstallments | undefined;
    if (isLocalDevMode()) {
      loan = localListEmployeeLoans(workspace.id).find((l) => l.id === d.loan_id);
    } else {
      const supabase = await createClient();
      const [{ data: lData }, { data: iData }] = await Promise.all([
        supabase
          .from("employee_loans")
          .select("*")
          .eq("id", d.loan_id)
          .eq("workspace_id", workspace.id)
          .maybeSingle(),
        supabase
          .from("employee_loan_installments")
          .select("*")
          .eq("loan_id", d.loan_id)
          .order("installment_no", { ascending: true }),
      ]);
      if (lData) {
        loan = {
          ...(lData as EmployeeLoan),
          installments: (iData ?? []) as EmployeeLoanInstallment[],
        };
      }
    }

    if (!loan) return { error: "Data pinjaman tidak ditemukan." };
    const inst = loan.installments.find((i) => i.id === d.installment_id);
    if (!inst) return { error: "Cicilan tidak ditemukan." };

    const payDec = new Decimal(d.amount);
    const loanRemDec = new Decimal(loan.remaining_balance);
    if (payDec.gt(loanRemDec)) {
      return { error: "Nominal melebihi sisa pinjaman karyawan." };
    }

    const newInstPaid = new Decimal(inst.amount_paid).plus(payDec);
    const instDue = new Decimal(inst.amount_due);
    const instStatus: EmployeeInstallmentStatus = newInstPaid.gte(instDue.minus(0.01))
      ? "PAID"
      : "PARTIAL";

    const newLoanPaid = new Decimal(loan.paid_amount).plus(payDec);
    const newLoanRem = loanRemDec.minus(payDec);
    const newLoanStatus = newLoanRem.lte(0.01) ? "PAID" : "ACTIVE";
    const txDesc = `Cicilan #${inst.installment_no} Pinjaman ${loan.employee_name} (${loan.loan_no})`;

    if (isLocalDevMode()) {
      const tx = localUpsertCashTransaction({
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.paid_at,
        direction: "IN",
        amount: d.amount,
        category: "Piutang / Utang",
        project_tag: null,
        division_tag: loan.employee_division,
        description: txDesc,
        attachments: [],
        source_type: "KASBON_REPAYMENT",
        source_id: loan.id,
        created_by_email: user.email ?? null,
      });
      const updated = localUpdateEmployeeLoanAndInstallment({
        loanId: loan.id,
        loanPatch: {
          paid_amount: newLoanPaid.toFixed(2),
          remaining_balance: newLoanRem.toFixed(2),
          status: newLoanStatus,
        },
        installmentId: inst.id,
        installmentPatch: {
          amount_paid: newInstPaid.toFixed(2),
          status: instStatus,
          paid_at: d.paid_at,
          account_id: d.account_id,
          cash_transaction_id: tx.id,
          notes: d.notes?.trim() || null,
        },
      });
      localAppendCashflowAuditLog({
        workspace_id: workspace.id,
        entity_type: "KASBON",
        entity_id: loan.id,
        action: "PAYMENT",
        actor_email: user.email ?? null,
        summary: `${txDesc}: Rp ${d.amount}`,
      });
      revalidatePath("/kasbon");
      revalidatePath("/cash-flow");
      return { loan: updated ?? undefined };
    }

    const supabase = await createClient();
    const { data: txRow, error: txErr } = await supabase
      .from("cash_transactions")
      .insert({
        workspace_id: workspace.id,
        account_id: d.account_id,
        tx_date: d.paid_at,
        direction: "IN",
        amount: d.amount,
        category: "Piutang / Utang",
        division_tag: loan.employee_division,
        description: txDesc,
        source_type: "KASBON_REPAYMENT",
        source_id: loan.id,
        created_by_email: user.email ?? null,
      })
      .select("id")
      .single();
    if (txErr || !txRow) {
      return { error: txErr?.message || "Gagal mencatat cicilan ke Cash Flow." };
    }

    await Promise.all([
      supabase
        .from("employee_loan_installments")
        .update({
          amount_paid: newInstPaid.toFixed(2),
          status: instStatus,
          paid_at: d.paid_at,
          account_id: d.account_id,
          cash_transaction_id: txRow.id,
          notes: d.notes?.trim() || null,
        })
        .eq("id", inst.id),
      supabase
        .from("employee_loans")
        .update({
          paid_amount: newLoanPaid.toFixed(2),
          remaining_balance: newLoanRem.toFixed(2),
          status: newLoanStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", loan.id),
      supabase.from("cashflow_audit_logs").insert({
        workspace_id: workspace.id,
        entity_type: "KASBON",
        entity_id: loan.id,
        action: "PAYMENT",
        actor_email: user.email ?? null,
        summary: `${txDesc}: Rp ${d.amount}`,
      }),
    ]);

    const [{ data: updatedLoan }, { data: updatedInsts }] = await Promise.all([
      supabase.from("employee_loans").select("*").eq("id", loan.id).single(),
      supabase
        .from("employee_loan_installments")
        .select("*")
        .eq("loan_id", loan.id)
        .order("installment_no", { ascending: true }),
    ]);

    revalidatePath("/kasbon");
    revalidatePath("/cash-flow");
    return {
      loan: {
        ...(updatedLoan as EmployeeLoan),
        installments: (updatedInsts ?? []) as EmployeeLoanInstallment[],
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal mencatat cicilan." };
  }
}

export async function deleteEmployeeLoanAction(
  loanId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    if (isLocalDevMode()) {
      localDeleteEmployeeLoan(loanId);
    } else {
      const supabase = await createClient();
      const [{ data: lData }, { data: iData }] = await Promise.all([
        supabase
          .from("employee_loans")
          .select("cash_transaction_id")
          .eq("id", loanId)
          .eq("workspace_id", workspace.id)
          .maybeSingle(),
        supabase
          .from("employee_loan_installments")
          .select("cash_transaction_id")
          .eq("loan_id", loanId),
      ]);
      const txIds: string[] = [];
      if (lData?.cash_transaction_id) txIds.push(lData.cash_transaction_id as string);
      for (const r of iData ?? []) {
        if (r.cash_transaction_id) txIds.push(r.cash_transaction_id as string);
      }
      await supabase
        .from("employee_loans")
        .delete()
        .eq("id", loanId)
        .eq("workspace_id", workspace.id);
      if (txIds.length > 0) {
        await supabase
          .from("cash_transactions")
          .delete()
          .in("id", txIds)
          .eq("workspace_id", workspace.id);
      }
    }
    revalidatePath("/kasbon");
    revalidatePath("/cash-flow");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus pinjaman." };
  }
}
