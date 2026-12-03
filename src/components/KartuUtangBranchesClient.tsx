"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  WalletCards,
  Building2,
  ArrowRight,
  Trash2,
  Loader2,
  X,
} from "lucide-react";
import {
  createDebtBranchAction,
  deleteDebtBranchAction,
} from "@/app/actions/kartu-utang";
import { formatCurrency } from "@/lib/format";
import type { DebtBranch } from "@/types/database";

export interface BranchListItem extends DebtBranch {
  vendorCount: number;
  transactionCount: number;
  totalOutstanding: number;
}

export function KartuUtangBranchesClient({
  initialBranches,
}: {
  initialBranches: BranchListItem[];
}) {
  const router = useRouter();
  const [branches, setBranches] = useState<BranchListItem[]>(initialBranches);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setError(null);

    const res = await createDebtBranchAction({
      name,
      company_name: companyName,
      description,
      currency: "IDR",
    });

    setSubmitting(false);
    if (res.error || !res.branch) {
      setError(res.error || "Gagal membuat branch.");
      return;
    }

    const newItem: BranchListItem = {
      ...res.branch,
      vendorCount: 0,
      transactionCount: 0,
      totalOutstanding: 0,
    };
    setBranches((prev) => [newItem, ...prev]);
    setName("");
    setCompanyName("");
    setDescription("");
    setShowCreate(false);
    router.push(`/kartu-utang/${res.branch.id}`);
  }

  async function handleDelete(branchId: string, branchName: string) {
    if (!confirm(`Hapus branch "${branchName}" beserta seluruh data vendor dan transaksinya?`)) {
      return;
    }
    setDeletingId(branchId);
    const res = await deleteDebtBranchAction(branchId);
    setDeletingId(null);
    if (res.success) {
      setBranches((prev) => prev.filter((b) => b.id !== branchId));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#131B2B]">
            Branch Kartu Utang
          </h1>
          <p className="text-sm text-[#2F4A63]/80 mt-0.5">
            Buat branch terpisah di dalam workspace untuk mengelola kartu utang,
            analitik aging, dan ekspor Excel rapi.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Buat Branch Baru
        </button>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Buat Branch Kartu Utang
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Branch *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth. Kartu Utang PT SAS 2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Perusahaan / Entitas
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="cth. PT Sentosa Air Solusindo"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Keterangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Catatan periode atau cabang operasional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Buat Branch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {branches.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-900 flex items-center justify-center mx-auto mb-3">
            <WalletCards className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            Belum ada Branch Kartu Utang
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 mb-5">
            Buat branch baru untuk mulai mencatat utang vendor atau mengimpor
            file Excel Kartu Utang yang sudah ada.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Branch Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {branches.map((branch) => (
            <div
              key={branch.id}
              className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3 sm:p-5 flex flex-col justify-between hover:border-[#619DC6] transition-colors shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
                      <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/kartu-utang/${branch.id}`}
                        className="text-xs sm:text-base font-bold text-[#131B2B] hover:text-[#2F4A63] line-clamp-2 sm:truncate block leading-snug"
                      >
                        {branch.name}
                      </Link>
                      {branch.company_name && (
                        <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                          {branch.company_name}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === branch.id}
                    onClick={() => void handleDelete(branch.id, branch.name)}
                    className="p-1 sm:p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                    title="Hapus Branch"
                  >
                    {deletingId === branch.id ? (
                      <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    )}
                  </button>
                </div>

                {branch.description && (
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-2 sm:mt-3 line-clamp-2">
                    {branch.description}
                  </p>
                )}

                <div className="mt-2.5 sm:mt-4 pt-2.5 sm:pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-3">
                  <div className="min-w-0">
                    <p className="text-[9px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                      Sisa Saldo Utang
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums mt-0.5 truncate">
                      {formatCurrency(branch.totalOutstanding, { currency: branch.currency })}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                      Vendor / Transaksi
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-slate-700 tabular-nums mt-0.5">
                      {branch.vendorCount} / {branch.transactionCount}
                    </p>
                  </div>
                </div>
              </div>

              <Link
                href={`/kartu-utang/${branch.id}`}
                className="mt-3 sm:mt-4 inline-flex items-center justify-center gap-1.5 w-full py-1.5 sm:py-2 rounded-xl bg-[#A6C8E2]/25 hover:bg-[#2F4A63] text-[#2F4A63] hover:text-white text-[11px] sm:text-xs font-semibold transition-colors"
              >
                <span className="sm:hidden">Buka Branch</span>
                <span className="hidden sm:inline">Buka Dashboard Branch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
