import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localListReimbursements } from "@/lib/local-store";
import { ReimbursementClient } from "@/components/ReimbursementClient";
import type {
  ReimbursementItem,
  ReimbursementRequest,
  ReimbursementRequestWithItems,
} from "@/types/database";

export default async function ReimbursementPage() {
  const { workspace } = await requireWorkspace();
  let requests: ReimbursementRequestWithItems[] = [];

  if (isLocalDevMode()) {
    requests = localListReimbursements();
  } else {
    const supabase = await createClient();
    const { data: reqData } = await supabase
      .from("reimbursement_requests")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("request_date", { ascending: false })
      .order("created_at", { ascending: false });
    const rows = (reqData ?? []) as ReimbursementRequest[];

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
      companyName={workspace.name}
      companyLogo={workspace.logo_data_url ?? null}
      defaultRequesterName={workspace.owner_full_name ?? ""}
      defaultSignature={workspace.default_signature_data_url ?? null}
    />
  );
}
