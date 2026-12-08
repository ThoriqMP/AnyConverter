import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetCashflowBundle,
  localListEmployeeLoans,
} from "@/lib/local-store";
import { KasbonClient } from "@/components/KasbonClient";
import type {
  CashAccount,
  EmployeeLoan,
  EmployeeLoanInstallment,
  EmployeeLoanWithInstallments,
} from "@/types/database";

export default async function KasbonPage() {
  const { workspace } = await requireWorkspace();
  let loans: EmployeeLoanWithInstallments[] = [];
  let cashAccounts: CashAccount[] = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  if (isLocalDevMode()) {
    loans = localListEmployeeLoans(workspace.id);
    cashAccounts = localGetCashflowBundle(workspace.id).accounts;
  } else {
    const supabase = await createClient();
    const [{ data: lData }, { data: aData }] = await Promise.all([
      supabase
        .from("employee_loans")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("loan_date", { ascending: false }),
      supabase
        .from("cash_accounts")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: true }),
    ]);
    const rawLoans = (lData ?? []) as EmployeeLoan[];
    cashAccounts = (aData ?? []) as CashAccount[];

    let installments: EmployeeLoanInstallment[] = [];
    if (rawLoans.length > 0) {
      const { data: iData } = await supabase
        .from("employee_loan_installments")
        .select("*")
        .in(
          "loan_id",
          rawLoans.map((l) => l.id)
        )
        .order("installment_no", { ascending: true });
      installments = (iData ?? []) as EmployeeLoanInstallment[];
    }
    loans = rawLoans.map((l) => ({
      ...l,
      installments: installments.filter((i) => i.loan_id === l.id),
    }));
  }

  return (
    <KasbonClient
      initialLoans={loans}
      cashAccounts={cashAccounts}
      todayIso={todayIso}
    />
  );
}
