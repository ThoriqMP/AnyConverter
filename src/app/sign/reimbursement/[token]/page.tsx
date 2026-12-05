import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetReimbursementByToken } from "@/lib/local-store";
import { ReimbursementSignClient } from "@/components/ReimbursementSignClient";
import type {
  ReimbursementItem,
  ReimbursementRequest,
} from "@/types/database";

export const metadata = {
  title: "Tanda Tangan Pengajuan / Reimbursement",
  robots: { index: false, follow: false },
};

export default async function SignReimbursementPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (isLocalDevMode()) {
    const data = localGetReimbursementByToken(token);
    if (!data) notFound();
    return (
      <ReimbursementSignClient
        token={token}
        companyName={data.companyName}
        companyLogo={data.companyLogo}
        request={data.request}
      />
    );
  }

  const admin = createAdminClient();
  const { data: reqData } = await admin
    .from("reimbursement_requests")
    .select("*")
    .eq("sign_token", token)
    .maybeSingle();
  if (!reqData) notFound();
  const request = reqData as ReimbursementRequest;

  const [{ data: items }, { data: settings }, { data: ws }] = await Promise.all([
    admin
      .from("reimbursement_items")
      .select("*")
      .eq("request_id", request.id)
      .order("row_number", { ascending: true }),
    admin
      .from("petty_cash_pdf_settings")
      .select("company_name, logo_data_url")
      .eq("workspace_id", request.workspace_id)
      .maybeSingle(),
    admin
      .from("workspaces")
      .select("name, logo_data_url")
      .eq("id", request.workspace_id)
      .maybeSingle(),
  ]);

  return (
    <ReimbursementSignClient
      token={token}
      companyName={
        (settings?.company_name as string | undefined) ||
        (ws?.name as string | undefined) ||
        "AnyConverter"
      }
      companyLogo={
        (settings?.logo_data_url as string | null | undefined) ??
        (ws?.logo_data_url as string | null | undefined) ??
        null
      }
      request={{ ...request, items: (items ?? []) as ReimbursementItem[] }}
    />
  );
}
