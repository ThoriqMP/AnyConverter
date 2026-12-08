import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetCashflowBundle,
  localListReimbursements,
} from "@/lib/local-store";
import { ReimbursementClient } from "@/components/ReimbursementClient";
import type {
  CashAccount,
  CashTransaction,
  CashflowAuditLog,
  ReimbursementItem,
  ReimbursementRequest,
  ReimbursementRequestWithItems,
} from "@/types/database";

export default async function ReimbursementPage() {
  const { workspace } = await requireWorkspace();
  let requests: ReimbursementRequestWithItems[] = [];
  let cashAccounts: CashAccount[] = [];
  let recordedCashflows: CashTransaction[] = [];
  let cashflowLogs: CashflowAuditLog[] = [];

  if (isLocalDevMode()) {
    requests = localListReimbursements();
    const bundle = localGetCashflowBundle(workspace.id);
    cashAccounts = bundle.accounts;
    recordedCashflows = bundle.transactions.filter(
      (t) => t.source_type === "REIMBURSEMENT" && t.source_id
    );
    cashflowLogs = bundle.auditLogs.filter(
      (l) => l.entity_type === "REIMBURSEMENT"
    );
  } else {
    const supabase = await createClient();
    const [{ data: reqData }, { data: accData }, { data: txData }, { data: logData }] =
      await Promise.all([
        supabase
          .from("reimbursement_requests")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("request_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("cash_accounts")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("cash_transactions")
          .select("*")
          .eq("workspace_id", workspace.id)
          .eq("source_type", "REIMBURSEMENT"),
        supabase
          .from("cashflow_audit_logs")
          .select("*")
          .eq("workspace_id", workspace.id)
          .eq("entity_type", "REIMBURSEMENT")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

    const rows = (reqData ?? []) as ReimbursementRequest[];
    cashAccounts = (accData ?? []) as CashAccount[];
    recordedCashflows = (txData ?? []) as CashTransaction[];
    cashflowLogs = (logData ?? []) as CashflowAuditLog[];

    let items: ReimbursementItem[] = [];
    if (rows.length > 0) {
      const { data: itemData } = await supabase
        .from("reimbursement_items")
        .select("*")
        .in(
          "request_id",
          rows.map((r) => r.id)
        )
        .order("row_number", { ascending: true });
      items = (itemData ?? []) as ReimbursementItem[];
    }

    requests = rows.map((r) => ({
      ...r,
      items: items.filter((it) => it.request_id === r.id),
    }));
  }

  return (
    <ReimbursementClient
      initialRequests={requests}
      cashAccounts={cashAccounts}
      initialRecordedCashflows={recordedCashflows}
      initialCashflowLogs={cashflowLogs}
      companyName={workspace.name}
      companyLogo={workspace.logo_data_url ?? null}
      defaultRequesterName={workspace.owner_full_name ?? ""}
      defaultSignature={workspace.default_signature_data_url ?? null}
    />
  );
}
