import Link from "next/link";
import {
  FileSpreadsheet,
  BookOpenCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Download,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localListRules, localListStatements } from "@/lib/local-store";
import { PdfUploadDropzone } from "@/components/PdfUploadDropzone";
import { formatCurrency, formatPeriod } from "@/lib/format";
import type { Statement } from "@/types/database";

export default async function DashboardPage() {
  const { user, workspace } = await requireWorkspace();
  const localDev = isLocalDevMode();

  let statementsCount = 0;
  let rulesCount = 0;
  let recent: Statement[] = [];

  if (localDev) {
    const allStatements = localListStatements();
    statementsCount = allStatements.length;
    rulesCount = localListRules().length;
    recent = allStatements.slice(0, 5);
  } else {
    const supabase = await createClient();
    const [
      { count: stmtCount },
      { count: ruleCount },
      { data: recentStatements },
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
    ]);
    statementsCount = stmtCount ?? 0;
    rulesCount = ruleCount ?? 0;
    recent = (recentStatements ?? []) as Statement[];
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {workspace.name}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Unggah e-Statement PDF BCA untuk ekstraksi mutasi, klasifikasi akun,
            dan ekspor Excel pembukuan.
          </p>
        </div>
      </div>

      {/* Summary Cards (2-col compact on mobile so upload zone fits above the fold) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 truncate">
              Total Statement
            </p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {statementsCount ?? 0}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 truncate">
              Aturan Aktif
            </p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {rulesCount ?? 0}
            </p>
          </div>
          <Link
            href="/rules"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center hover:bg-emerald-100 transition-colors shrink-0"
            title="Kelola Aturan"
          >
            <BookOpenCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-center col-span-2 lg:col-span-1">
          <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-slate-500">
            Isolasi Data Workspace
          </p>
          <p className="text-xs sm:text-sm font-semibold text-emerald-700 mt-1 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Private RLS &amp; Encrypted Storage Aktif
          </p>
        </div>
      </div>

      {/* Upload Zone */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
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
                    <a
                      href={`/api/statements/${stmt.id}/export`}
                      className="inline-flex items-center justify-center gap-1 py-2 text-xs font-semibold bg-emerald-50 text-emerald-800 rounded-full hover:bg-emerald-100"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Excel
                    </a>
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
                            <a
                              href={`/api/statements/${stmt.id}/export`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-50 text-emerald-800 rounded-md hover:bg-emerald-100"
                            >
                              <Download className="w-3 h-3" />
                              Excel
                            </a>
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
