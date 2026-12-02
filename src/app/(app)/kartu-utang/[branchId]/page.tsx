import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdminUser, isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { ProUpgradeGate } from "@/components/ProUpgradeGate";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetDebtBranch } from "@/lib/local-store";
import { KartuUtangWorkspaceClient } from "@/components/KartuUtangWorkspaceClient";
import type { DebtBranch, DebtTransaction, DebtVendor } from "@/types/database";

export default async function KartuUtangBranchPage({
  params,
}: {
  params: Promise<{ branchId: string }>;
}) {
  const { user, workspace } = await requireWorkspace();
  if (!isWorkspacePro(workspace)) {
    return <ProUpgradeGate isAdmin={isAdminUser(user.email, workspace)} />;
  }
  const { branchId } = await params;

  let branch: DebtBranch | null = null;
  let vendors: DebtVendor[] = [];
  let transactions: DebtTransaction[] = [];

  if (isLocalDevMode()) {
    const data = localGetDebtBranch(branchId);
    if (data) {
      branch = data.branch;
      vendors = data.vendors;
      transactions = data.transactions;
    }
  } else {
    const supabase = await createClient();
    const { data: bData } = await supabase
      .from("debt_branches")
      .select("*")
      .eq("id", branchId)
      .eq("workspace_id", workspace.id)
      .single();

    if (bData) {
      branch = bData as DebtBranch;
      const [{ data: vData }, { data: tData }] = await Promise.all([
        supabase
          .from("debt_vendors")
          .select("*")
          .eq("branch_id", branchId)
          .order("vendor_name", { ascending: true }),
        supabase
          .from("debt_transactions")
          .select("*")
          .eq("branch_id", branchId)
          .order("invoice_date", { ascending: false }),
      ]);
      vendors = (vData ?? []) as DebtVendor[];
      transactions = (tData ?? []) as DebtTransaction[];
    }
  }

  if (!branch) {
    notFound();
  }

  return (
    <KartuUtangWorkspaceClient
      branch={branch}
      initialVendors={vendors}
      initialTransactions={transactions}
    />
  );
}
