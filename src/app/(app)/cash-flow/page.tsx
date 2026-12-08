import { createClient } from "@/lib/supabase/server";
import { isAdminUser, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetCashflowBundle,
  localGetDebtBranch,
  localListCashflowReportLinks,
  localListDebtBranches,
} from "@/lib/local-store";
import { CashFlowClient } from "@/components/CashFlowClient";
import type {
  CashAccount,
  CashTransaction,
  CashTransfer,
  CashflowAuditLog,
  CashflowInvoice,
  CashflowInvoicePayment,
  CashflowPeriodLock,
  CashflowRecurringRule,
  CashflowReportLink,
} from "@/types/database";

export default async function CashFlowPage() {
  const { user, workspace } = await requireWorkspace();
  const isAdmin = isAdminUser(user.email, workspace);

  let accounts: CashAccount[] = [];
  let transfers: CashTransfer[] = [];
  let transactions: CashTransaction[] = [];
  let invoices: CashflowInvoice[] = [];
  let invoicePayments: CashflowInvoicePayment[] = [];
  let recurringRules: CashflowRecurringRule[] = [];
  let periodLocks: CashflowPeriodLock[] = [];
  let auditLogs: CashflowAuditLog[] = [];
  let reportLinks: CashflowReportLink[] = [];
  let existingDebtSummary = { totalOutstanding: 0, unpaidCount: 0, due30d: 0 };

  const today = new Date().toISOString().slice(0, 10);
  const horizonDate = new Date(Date.now() + 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  if (isLocalDevMode()) {
    const bundle = localGetCashflowBundle(workspace.id);
    accounts = bundle.accounts;
    transfers = bundle.transfers;
    transactions = bundle.transactions;
    invoices = bundle.invoices;
    invoicePayments = bundle.invoicePayments;
    recurringRules = bundle.recurringRules;
    periodLocks = bundle.periodLocks;
    auditLogs = bundle.auditLogs;
    reportLinks = localListCashflowReportLinks(workspace.id);

    for (const b of localListDebtBranches()) {
      const detail = localGetDebtBranch(b.id);
      for (const tx of detail?.transactions ?? []) {
        const rem = Number(tx.outstanding_balance || 0);
        if (rem > 0.01) {
          existingDebtSummary.totalOutstanding += rem;
          existingDebtSummary.unpaidCount += 1;
          if (tx.due_date && tx.due_date <= horizonDate) {
            existingDebtSummary.due30d += rem;
          }
        }
      }
    }
  } else {
    const supabase = await createClient();
    const [
      accRes,
      trRes,
      txRes,
      invRes,
      payRes,
      recRes,
      lockRes,
      logRes,
      reportRes,
      branchRes,
    ] = await Promise.all([
      supabase
        .from("cash_accounts")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("cash_transfers")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("transfer_date", { ascending: false }),
      supabase
        .from("cash_transactions")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("tx_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("cashflow_invoices")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("due_date", { ascending: true }),
      supabase
        .from("cashflow_invoice_payments")
        .select("*")
        .eq("workspace_id", workspace.id),
      supabase
        .from("cashflow_recurring_rules")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("next_run_date", { ascending: true }),
      supabase
        .from("cashflow_period_locks")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("period_year", { ascending: false }),
      supabase
        .from("cashflow_audit_logs")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(150),
      supabase
        .from("cashflow_report_links")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("debt_branches")
        .select("id")
        .eq("workspace_id", workspace.id),
    ]);

    accounts = (accRes.data ?? []) as CashAccount[];
    transfers = (trRes.data ?? []) as CashTransfer[];
    transactions = (txRes.data ?? []) as CashTransaction[];
    invoices = (invRes.data ?? []) as CashflowInvoice[];
    invoicePayments = (payRes.data ?? []) as CashflowInvoicePayment[];
    recurringRules = (recRes.data ?? []) as CashflowRecurringRule[];
    periodLocks = (lockRes.data ?? []) as CashflowPeriodLock[];
    auditLogs = (logRes.data ?? []) as CashflowAuditLog[];
    reportLinks = (reportRes.data ?? []) as CashflowReportLink[];

    const branchIds = (branchRes.data ?? []).map((b: { id: string }) => b.id);
    if (branchIds.length > 0) {
      const { data: debtTx } = await supabase
        .from("debt_transactions")
        .select("outstanding_balance, due_date")
        .in("branch_id", branchIds);
      for (const tx of debtTx ?? []) {
        const rem = Number((tx as { outstanding_balance: number }).outstanding_balance || 0);
        const due = (tx as { due_date: string | null }).due_date;
        if (rem > 0.01) {
          existingDebtSummary.totalOutstanding += rem;
          existingDebtSummary.unpaidCount += 1;
          if (due && due <= horizonDate) {
            existingDebtSummary.due30d += rem;
          }
        }
      }
    }
  }

  return (
    <CashFlowClient
      workspaceName={workspace.name}
      isAdmin={isAdmin}
      todayIso={today}
      initialAccounts={accounts}
      initialTransfers={transfers}
      initialTransactions={transactions}
      initialInvoices={invoices}
      initialInvoicePayments={invoicePayments}
      initialRecurringRules={recurringRules}
      initialPeriodLocks={periodLocks}
      initialAuditLogs={auditLogs}
      initialReportLinks={reportLinks}
      existingDebtSummary={existingDebtSummary}
    />
  );
}
