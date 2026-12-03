import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetPettyCashVoucherByToken } from "@/lib/local-store";
import { PettyCashSignClient } from "@/components/PettyCashSignClient";
import type {
  PettyCashItem,
  PettyCashVault,
  PettyCashVoucher,
  PettyCashVoucherWithItems,
} from "@/types/database";

export default async function SignPettyCashPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (isLocalDevMode()) {
    const data = localGetPettyCashVoucherByToken(token);
    if (!data) notFound();
    return (
      <PettyCashSignClient
        token={token}
        companyName={data.companyName}
        companyLogo={data.companyLogo}
        vault={data.vault}
        voucher={data.voucher}
      />
    );
  }

  const admin = createAdminClient();
  const { data: vData } = await admin
    .from("petty_cash_vouchers")
    .select("*")
    .eq("sign_token", token)
    .maybeSingle();

  if (!vData) notFound();
  const rawVoucher = vData as PettyCashVoucher;

  const [{ data: vaultData }, { data: itemsData }, { data: settingsData }, { data: wsData }] =
    await Promise.all([
      admin
        .from("petty_cash_vaults")
        .select("*")
        .eq("id", rawVoucher.vault_id)
        .maybeSingle(),
      admin
        .from("petty_cash_items")
        .select("*")
        .eq("voucher_id", rawVoucher.id)
        .order("row_number", { ascending: true }),
      admin
        .from("petty_cash_pdf_settings")
        .select("company_name, logo_data_url")
        .eq("workspace_id", rawVoucher.workspace_id)
        .maybeSingle(),
      admin
        .from("workspaces")
        .select("name, logo_data_url")
        .eq("id", rawVoucher.workspace_id)
        .maybeSingle(),
    ]);

  if (!vaultData) notFound();

  const voucherWithItems: PettyCashVoucherWithItems = {
    ...rawVoucher,
    items: (itemsData ?? []) as PettyCashItem[],
  };

  return (
    <PettyCashSignClient
      token={token}
      companyName={
        (settingsData?.company_name as string | undefined) ||
        (wsData?.name as string | undefined) ||
        "AnyConverter"
      }
      companyLogo={
        (settingsData?.logo_data_url as string | null | undefined) ??
        (wsData?.logo_data_url as string | null | undefined) ??
        null
      }
      vault={vaultData as PettyCashVault}
      voucher={voucherWithItems}
    />
  );
}
