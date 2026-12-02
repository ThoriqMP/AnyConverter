"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  Trash2,
  Loader2,
  ExternalLink,
} from "lucide-react";
import type { Statement } from "@/types/database";
import { formatCurrency, formatPeriod } from "@/lib/format";
import { deleteStatementAction } from "@/app/actions/statements";

interface HistoryTableClientProps {
  initialStatements: Statement[];
}

export function HistoryTableClient({
  initialStatements,
}: HistoryTableClientProps) {
  const [statements, setStatements] = useState<Statement[]>(initialStatements);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(stmt: Statement) {
    if (
      !confirm(
        `Hapus "${stmt.original_filename}"? File PDF di storage dan seluruh baris transaksinya akan dihapus permanen.`
      )
    ) {
      return;
    }

    setError(null);
    setDeletingId(stmt.id);
    const res = await deleteStatementAction(stmt.id);
    setDeletingId(null);

    if (res.error) {
      setError(res.error);
      return;
    }

    setStatements((prev) => prev.filter((item) => item.id !== stmt.id));
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Mobile Card List */}
      <div className="sm:hidden space-y-3">
        {statements.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            Belum ada riwayat konversi.{" "}
            <Link
              href="/dashboard"
              className="text-blue-900 font-semibold hover:underline"
            >
              Unggah PDF pertama Anda
            </Link>
            .
          </div>
        ) : (
          statements.map((stmt) => (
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

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5">
                <div>
                  <p className="text-[10px] text-slate-500">Periode</p>
                  <p className="font-medium text-slate-800">
                    {formatPeriod(stmt.period_month, stmt.period_year)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500">Saldo Akhir</p>
                  <p className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(stmt.closing_balance_calculated)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/statements/${stmt.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-semibold bg-blue-50 text-blue-900 rounded-full hover:bg-blue-100"
                >
                  <ExternalLink className="w-3 h-3" />
                  Review
                </Link>
                <a
                  href={`/api/statements/${stmt.id}/export`}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-semibold bg-emerald-50 text-emerald-800 rounded-full hover:bg-emerald-100"
                >
                  <Download className="w-3 h-3" />
                  Excel
                </a>
                <button
                  type="button"
                  disabled={deletingId === stmt.id}
                  onClick={() => void handleDelete(stmt)}
                  className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-full cursor-pointer disabled:opacity-50"
                  title="Hapus"
                >
                  {deletingId === stmt.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden sm:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Nasabah / File PDF</th>
                <th className="px-4 py-3 font-semibold">No. Rekening</th>
                <th className="px-4 py-3 font-semibold">Periode</th>
                <th className="px-4 py-3 font-semibold text-right">
                  Saldo Awal
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  Saldo Akhir
                </th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statements.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Belum ada riwayat konversi.{" "}
                    <Link
                      href="/dashboard"
                      className="text-blue-900 font-semibold hover:underline"
                    >
                      Unggah PDF pertama Anda
                    </Link>
                    .
                  </td>
                </tr>
              ) : (
                statements.map((stmt) => (
                  <tr key={stmt.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link
                        href={`/statements/${stmt.id}`}
                        className="font-semibold text-slate-900 hover:text-blue-900"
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
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {formatPeriod(stmt.period_month, stmt.period_year)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrency(stmt.opening_balance)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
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
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/statements/${stmt.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-blue-50 text-blue-900 rounded-md hover:bg-blue-100"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Review
                        </Link>
                        <a
                          href={`/api/statements/${stmt.id}/export`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 rounded-md hover:bg-emerald-100"
                        >
                          <Download className="w-3 h-3" />
                          Excel
                        </a>
                        <button
                          type="button"
                          disabled={deletingId === stmt.id}
                          onClick={() => void handleDelete(stmt)}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer disabled:opacity-50"
                          title="Hapus Statement & File PDF"
                        >
                          {deletingId === stmt.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
