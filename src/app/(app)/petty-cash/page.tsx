import { createClient } from "@/lib/supabase/server";
import { isAdminUser, isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetDefaultPdfSettings,
  localGetPettyCashPdfSettings,
  localListPettyCashVaults,
  localListPettyCashVouchers,
} from "@/lib/local-store";
import { ProUpgradeGate } from "@/components/ProUpgradeGate";
import { PettyCashClient } from "@/components/PettyCashClient";
import type {
  PettyCashItem,
  PettyCashPdfSettings,
  PettyCashVault,
  PettyCashVoucher,
  PettyCashVoucherWithItems,
} from "@/types/database";

export default async function PettyCashPage() {
  const { user, workspace } = await requireWorkspace();
  if (!isWorkspacePro(workspace)) {
    return <ProUpgradeGate isAdmin={isAdminUser(user.email, workspace)} />;
  }

  let vaults: PettyCashVault[] = [];
  let vouchersByVault: Record<string, PettyCashVoucherWithItems[]> = {};
  let settings: PettyCashPdfSettings;

  if (isLocalDevMode()) {
    vaults = localListPettyCashVaults();
    for (const v of vaults) {
      vouchersByVault[v.id] = localListPettyCashVouchers(v.id);
    }
    settings = localGetPettyCashPdfSettings();
  } else {
    const supabase = await createClient();
    const [{ data: vData }, { data: vcData }, { data: sData }] =
      await Promise.all([
        supabase
          .from("petty_cash_vaults")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("petty_cash_vouchers")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("voucher_date", { ascending: true }),
        supabase
          .from("petty_cash_pdf_settings")
          .select("*")
          .eq("workspace_id", workspace.id)
          .maybeSingle(),
      ]);

    vaults = (vData ?? []) as PettyCashVault[];
    const rawVouchers = (vcData ?? []) as PettyCashVoucher[];
    const vcIds = rawVouchers.map((v) => v.id);
    let items: PettyCashItem[] = [];
    if (vcIds.length > 0) {
      const { data: itData } = await supabase
        .from("petty_cash_items")
        .select("*")
        .in("voucher_id", vcIds)
        .order("row_number", { ascending: true });
      items = (itData ?? []) as PettyCashItem[];
    }
    const itemsByVoucher = new Map<string, PettyCashItem[]>();
    for (const it of items) {
      const arr = itemsByVoucher.get(it.voucher_id) ?? [];
      arr.push(it);
      itemsByVoucher.set(it.voucher_id, arr);
    }

    vouchersByVault = {};
    for (const v of vaults) vouchersByVault[v.id] = [];
    for (const vc of rawVouchers) {
      const list = vouchersByVault[vc.vault_id] ?? [];
      list.push({ ...vc, items: itemsByVoucher.get(vc.id) ?? [] });
      vouchersByVault[vc.vault_id] = list;
    }

    settings =
      (sData as PettyCashPdfSettings | null) ?? {
        ...localGetDefaultPdfSettings(workspace.id),
        company_name: workspace.name || "PT. SENTOSA AIR SOLUSINDO",
        logo_data_url: workspace.logo_data_url ?? null,
      };
  }

  return (
    <PettyCashClient
      initialVaults={vaults}
      initialVouchersByVault={vouchersByVault}
      initialSettings={settings}
    />
  );
}
