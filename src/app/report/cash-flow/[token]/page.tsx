import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetCashflowReportLinkByToken } from "@/lib/local-store";
import { CashflowPublicReportClient } from "@/components/CashflowPublicReportClient";
import type { CashflowReportLink } from "@/types/database";

export const metadata = {
  title: "Laporan Cash Flow",
  robots: { index: false, follow: false },
};

export default async function PublicCashflowReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let link: CashflowReportLink | null = null;
  let companyName = "AnyConverter";
  let companyLogo: string | null = null;

  if (isLocalDevMode()) {
    const found = localGetCashflowReportLinkByToken(token);
    if (!found) notFound();
    link = found.link;
    companyName = found.companyName;
    companyLogo = found.companyLogo;
  } else {
    const admin = createAdminClient();
    const { data: linkData } = await admin
      .from("cashflow_report_links")
      .select("*")
      .eq("share_token", token)
      .maybeSingle();

    if (!linkData) notFound();
    link = linkData as CashflowReportLink;

    const { data: wsData } = await admin
      .from("workspaces")
      .select("name, logo_data_url")
      .eq("id", link.workspace_id)
      .maybeSingle();

    companyName = (wsData?.name as string | undefined) || "AnyConverter";
    companyLogo = (wsData?.logo_data_url as string | null | undefined) ?? null;
  }

  const isExpired = Boolean(
    link.expires_at && new Date(link.expires_at).getTime() < Date.now()
  );

  return (
    <CashflowPublicReportClient
      token={token}
      title={link.title}
      dateFrom={link.date_from}
      dateTo={link.date_to}
      companyName={companyName}
      companyLogo={companyLogo}
      isActive={link.is_active}
      isExpired={isExpired}
    />
  );
}
