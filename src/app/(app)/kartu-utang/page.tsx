import { createClient } from "@/lib/supabase/server";
import { isAdminUser, isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { ProUpgradeGate } from "@/components/ProUpgradeGate";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetDebtBranch,
  localListDebtBranches,
} from "@/lib/local-store";
import {
  KartuUtangBranchesClient,
  type BranchListItem,
} from "@/components/KartuUtangBranchesClient";
import type { DebtBranch } from "@/types/database";

export default async function KartuUtangPage() {
  const { user, workspace } = await requireWorkspace();
  if (!isWorkspacePro(workspace)) {
    return <ProUpgradeGate isAdmin={isAdminUser(user.email, workspace)} />;
  }
  let items: BranchListItem[] = [];

  if (isLocalDevMode()) {
    const branches = localListDebtBranches();
    items = branches.map((b) => {
      const detail = localGetDebtBranch(b.id);
      const totalOutstanding = (detail?.transactions ?? []).reduce(
        (acc, t) => acc + Number(t.outstanding_balance || 0),
        0
      );
      return {
        ...b,
        vendorCount: detail?.vendors.length ?? 0,
        transactionCount: detail?.transactions.length ?? 0,
        totalOutstanding,
      };
    });
  } else {
    const supabase = await createClient();
    const { data: branchesData } = await supabase
      .from("debt_branches")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false });

    const branches = (branchesData ?? []) as DebtBranch[];
    if (branches.length > 0) {
      const branchIds = branches.map((b) => b.id);
      const [{ data: vendorsData }, { data: txData }] = await Promise.all([
        supabase
          .from("debt_vendors")
          .select("id, branch_id")
          .in("branch_id", branchIds),
        supabase
          .from("debt_transactions")
          .select("branch_id, outstanding_balance")
          .in("branch_id", branchIds),
      ]);

      items = branches.map((b) => {
        const vCount = (vendorsData ?? []).filter(
          (v) => v.branch_id === b.id
        ).length;
        const tRows = (txData ?? []).filter((t) => t.branch_id === b.id);
        const totalOutstanding = tRows.reduce(
          (acc, t) => acc + Number(t.outstanding_balance || 0),
          0
        );
        return {
          ...b,
          vendorCount: vCount,
          transactionCount: tRows.length,
          totalOutstanding,
        };
      });
    }
  }

  return <KartuUtangBranchesClient initialBranches={items} />;
}
