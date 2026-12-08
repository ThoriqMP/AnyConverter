import Link from "next/link";
import {
  FileSpreadsheet,
  BookOpenCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Download,
  WalletCards,
  Banknote,
  History,
  UserCircle2,
  ShieldCheck,
  Receipt,
  TrendingUp,
  HandCoins,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isAdminUser, isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetDebtBranch,
  localListDebtBranches,
  localListPettyCashVaults,
  localListPettyCashVouchers,
  localListRules,
  localListStatements,
} from "@/lib/local-store";
import { PdfUploadDropzone } from "@/components/PdfUploadDropzone";
import { ExportExcelButton } from "@/components/ExportExcelButton";
import { formatCurrency, formatPeriod } from "@/lib/format";
import type {
  PettyCashVault,
  PettyCashVoucher,
  Statement,
} from "@/types/database";

export default async function DashboardPage() {
  const { user, workspace } = await requireWorkspace();
  const localDev = isLocalDevMode();
  const isPro = isWorkspacePro(workspace);
  const isAdmin = isAdminUser(user.email, workspace);

  let statementsCount = 0;
  let rulesCount = 0;
  let recent: Statement[] = [];
  let debtBranchCount = 0;
  let totalDebtOutstanding = 0;
  let vaultCount = 0;
  let totalVaultBalance = 0;

  if (localDev) {
    const allStatements = localListStatements();
    statementsCount = allStatements.length;
    rulesCount = localListRules().length;
    recent = allStatements.slice(0, 5);

    const branches = localListDebtBranches();
    debtBranchCount = branches.length;
    totalDebtOutstanding = branches.reduce((sum, b) => {
      const detail = localGetDebtBranch(b.id);
      const branchSum = (detail?.transactions ?? []).reduce(
        (acc, t) => acc + Number(t.outstanding_balance || 0),
        0
      );
      return sum + branchSum;
    }, 0);

    const vaults = localListPettyCashVaults();
    vaultCount = vaults.length;
    totalVaultBalance = vaults.reduce((sum, v) => {
      const vouchers = localListPettyCashVouchers(v.id);
      const net = vouchers
        .filter((vc) => vc.status !== "DRAFT")
        .reduce(
          (acc, vc) =>
            acc +
            (vc.direction === "IN"
              ? Number(vc.total_amount || 0)
              : -Number(vc.total_amount || 0)),
          Number(v.opening_balance || 0)
        );
      return sum + net;
    }, 0);
  } else {
    const supabase = await createClient();
    const [
      { count: stmtCount },
      { count: ruleCount },
      { data: recentStatements },
      { data: branchesData },
      { data: vaultsData },
      { data: vouchersData },
    ] = await Promise.all([
      supabase
        .from("statements")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspace.id),
      supabase
        .from("mapping_rules")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspace.id),
      supabase
        .from("statements")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("debt_branches")
        .select("id")
        .eq("workspace_id", workspace.id),
      supabase
        .from("petty_cash_vaults")
        .select("id, opening_balance")
        .eq("workspace_id", workspace.id),
      supabase
        .from("petty_cash_vouchers")
        .select("vault_id, direction, total_amount, status")
        .eq("workspace_id", workspace.id),
    ]);
    statementsCount = stmtCount ?? 0;
    rulesCount = ruleCount ?? 0;
    recent = (recentStatements ?? []) as Statement[];

    const branchIds = (branchesData ?? []).map((b: { id: string }) => b.id);
    debtBranchCount = branchIds.length;
    if (branchIds.length > 0) {
      const { data: debtTx } = await supabase
        .from("debt_transactions")
        .select("outstanding_balance")
        .in("branch_id", branchIds);
      totalDebtOutstanding = (debtTx ?? []).reduce(
        (acc, t: { outstanding_balance: number }) =>
          acc + Number(t.outstanding_balance || 0),
        0
      );
    }

    const vaults = (vaultsData ?? []) as Pick<
      PettyCashVault,
      "id" | "opening_balance"
    >[];
    const vouchers = (vouchersData ?? []) as Pick<
      PettyCashVoucher,
      "vault_id" | "direction" | "total_amount" | "status"
    >[];
    vaultCount = vaults.length;
    const openingSum = vaults.reduce(
      (acc, v) => acc + Number(v.opening_balance || 0),
      0
    );
    const mutasiSum = vouchers
      .filter((vc) => vc.status !== "DRAFT")
      .reduce(
        (acc, vc) =>
          acc +
          (vc.direction === "IN"
            ? Number(vc.total_amount || 0)
            : -Number(vc.total_amount || 0)),
        0
      );
    totalVaultBalance = openingSum + mutasiSum;
  }

  const shortcutItems = [
    {
      href: "#converter",
      title: "Converter PDF",
      desc: "Upload BCA ke Excel",
      icon: FileSpreadsheet,
      bg: "bg-[#2F4A63] text-white",
    },
    {
      href: "/kartu-utang",
      title: "Kartu Utang",
      desc: isPro ? `${debtBranchCount} cabang` : "Fitur Pro",
      icon: WalletCards,
      bg: "bg-[#619DC6] text-white",
    },
    {
      href: "/petty-cash",
      title: "Petty Cash",
      desc: isPro ? `${vaultCount} brankas` : "Fitur Pro",
      icon: Banknote,
      bg: "bg-[#5B91A3] text-white",
    },
    {
      href: "/cash-flow",
      title: "Cash Flow",
      desc: "Multi-akun, AR/AP & proyeksi",
      icon: TrendingUp,
      bg: "bg-[#2F4A63] text-white",
    },
    {
      href: "/reimbursement",
      title: "Reimbursement",
      desc: "Pengajuan & klaim biaya",
      icon: Receipt,
      bg: "bg-[#131B2B] text-white",
    },
    {
      href: "/kasbon",
      title: "Kasbon",
      desc: "Pinjaman & tenor karyawan",
      icon: HandCoins,
      bg: "bg-[#5B91A3] text-white",
    },
    {
      href: "/history",
      title: "Riwayat",
      desc: `${statementsCount} dokumen`,
      icon: History,
      bg: "bg-[#A6C8E2]/40 text-[#2F4A63]",
    },
    {
      href: "/profile",
      title: "Aturan Akun",
      desc: `${rulesCount} aturan di Profil`,
      icon: BookOpenCheck,
      bg: "bg-[#CFEAE0] text-[#2F4A63]",
    },
    {
      href: "/profile",
      title: "Profile",
      desc: "Akun & Workspace",
      icon: UserCircle2,
      bg: "bg-[#A6C8E2]/40 text-[#2F4A63]",
    },
    ...(isAdmin
      ? [
          {
            href: "/admin",
            title: "Admin Panel",
            desc: "Kelola user & plan",
            icon: ShieldCheck,
            bg: "bg-[#131B2B] text-white",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5B91A3]">
            Beranda
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#131B2B]">
            {workspace.name}
          </h1>
          <p className="text-sm text-[#5B91A3] mt-0.5">
            Ringkasan seluruh aktivitas &amp; akses cepat ke semua menu workspace.
          </p>
        </div>
      </div>

      {/* Summary Cards across all 3 features */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/history"
          className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 hover:border-[#2F4A63] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-[#5B91A3] truncate">
              Statement PDF
            </p>
            <p className="text-lg sm:text-2xl font-bold text-[#131B2B] mt-1 tabular-nums">
              {statementsCount}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </Link>

        <Link
          href="/profile"
          className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 hover:border-[#2F4A63] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-[#5B91A3] truncate">
              Aturan Akun
            </p>
            <p className="text-lg sm:text-2xl font-bold text-[#131B2B] mt-1 tabular-nums">
              {rulesCount}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#CFEAE0] text-[#2F4A63] flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </Link>

        <Link
          href="/kartu-utang"
          className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 hover:border-[#2F4A63] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-[#5B91A3] truncate">
              Sisa Utang ({debtBranchCount})
            </p>
            <p className="text-sm sm:text-lg font-bold text-[#131B2B] mt-1 tabular-nums truncate">
              Rp {formatCurrency(totalDebtOutstanding)}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
            <WalletCards className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </Link>

        <Link
          href="/petty-cash"
          className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 hover:border-[#2F4A63] transition-colors"
        >
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-[#5B91A3] truncate">
              Saldo Kas ({vaultCount})
            </p>
            <p className="text-sm sm:text-lg font-bold text-[#131B2B] mt-1 tabular-nums truncate">
              Rp {formatCurrency(totalVaultBalance)}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#CFEAE0] text-[#2F4A63] flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </Link>
      </div>

      {/* Shortcut Semua Menu */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#5B91A3]">
          Shortcut Semua Menu
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {shortcutItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3.5 flex items-center gap-3 hover:border-[#2F4A63] hover:shadow-xs transition-all"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.bg}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#131B2B] truncate">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[#5B91A3] truncate">
                    {item.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Upload Zone */}
      <section id="converter" className="space-y-3 scroll-mt-20">
        <h2 className="text-base font-semibold text-[#131B2B]">
          Konversi e-Statement Baru
        </h2>
        <PdfUploadDropzone userId={user.id} isLocalDev={localDev} />
      </section>

      {/* Recent Statements */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Konversi Terbaru
          </h2>
          <Link
            href="/history"
            className="inline-flex items-center gap-1 text-sm font-medium text-blue-900 hover:underline"
          >
            Lihat Semua
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            Belum ada dokumen yang diproses. Unggah file PDF e-Statement BCA
            pertama Anda di atas.
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="sm:hidden space-y-3">
              {recent.map((stmt) => (
                <div
                  key={stmt.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/statements/${stmt.id}`}
                        className="font-semibold text-sm text-slate-900 hover:text-blue-900 block truncate"
                      >
                        {stmt.account_holder_name ?? stmt.original_filename}
                      </Link>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {stmt.original_filename}
                      </p>
                    </div>
                    {stmt.is_balanced ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        BALANCED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        SELISIH
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                    <span>
                      {formatPeriod(stmt.period_month, stmt.period_year)}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(stmt.closing_balance_calculated)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/statements/${stmt.id}`}
                      className="text-center py-2 text-xs font-semibold bg-blue-50 text-blue-900 rounded-full hover:bg-blue-100"
                    >
                      Review
                    </Link>
                    <ExportExcelButton
                      statementId={stmt.id}
                      label="Excel"
                      variant="pill"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Nasabah / File</th>
                      <th className="px-4 py-3 font-semibold">No. Rekening</th>
                      <th className="px-4 py-3 font-semibold">Periode</th>
                      <th className="px-4 py-3 font-semibold text-right">
                        Saldo Akhir
                      </th>
                      <th className="px-4 py-3 font-semibold text-center">
                        Rekonsiliasi
                      </th>
                      <th className="px-4 py-3 font-semibold text-right">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recent.map((stmt) => (
                      <tr key={stmt.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <Link
                            href={`/statements/${stmt.id}`}
                            className="font-medium text-slate-900 hover:text-blue-900"
                          >
                            {stmt.account_holder_name ?? stmt.original_filename}
                          </Link>
                          <p className="text-xs text-slate-500 truncate max-w-[260px]">
                            {stmt.original_filename}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {stmt.account_number ?? "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {formatPeriod(stmt.period_month, stmt.period_year)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatCurrency(stmt.closing_balance_calculated)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {stmt.is_balanced ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              BALANCED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                              <AlertTriangle className="w-3 h-3" />
                              SELISIH
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              href={`/statements/${stmt.id}`}
                              className="px-2.5 py-1 text-xs font-medium bg-blue-50 text-blue-900 rounded-md hover:bg-blue-100"
                            >
                              Review
                            </Link>
                            <ExportExcelButton
                              statementId={stmt.id}
                              label="Excel"
                              variant="compact"
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
