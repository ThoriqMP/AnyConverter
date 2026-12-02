"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Download,
  Sparkles,
  Search,
  Check,
  Loader2,
  X,
} from "lucide-react";
import {
  ACCOUNT_CLASSIFICATIONS,
  type AccountClassification,
  type Statement,
  type StatementTransaction,
} from "@/types/database";
import { formatCurrency, formatDateShort, formatPeriod } from "@/lib/format";
import {
  saveRuleFromTransactionAction,
  updateTransactionAction,
} from "@/app/actions/statements";

interface StatementReviewClientProps {
  statement: Statement;
  initialTransactions: StatementTransaction[];
}

interface RuleModalState {
  open: boolean;
  keyword: string;
  account_classification: AccountClassification;
  default_note: string;
  priority: number;
}

/**
 * Suggests a concise, reusable keyword from a BCA transaction description.
 */
function suggestKeyword(description: string): string {
  const cleaned = description
    .replace(/\b\d{4}\/[A-Z0-9/=-]+\b/g, " ")
    .replace(/\b\d+(?:[.,]\d+)+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned.split(" ").filter((w) => w.length >= 2);
  return words.slice(0, 3).join(" ") || description.slice(0, 30);
}

export function StatementReviewClient({
  statement,
  initialTransactions,
}: StatementReviewClientProps) {
  const [transactions, setTransactions] =
    useState<StatementTransaction[]>(initialTransactions);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [savingIds, setSavingIds] = useState<Record<string, "saving" | "saved">>(
    {}
  );
  const [toast, setToast] = useState<string | null>(null);
  const [ruleModal, setRuleModal] = useState<RuleModalState>({
    open: false,
    keyword: "",
    account_classification: "Beban",
    default_note: "",
    priority: 10,
  });
  const [submittingRule, setSubmittingRule] = useState(false);

  const totals = useMemo(() => {
    let debit = new Decimal(0);
    let credit = new Decimal(0);
    let classifiedCount = 0;

    for (const tx of transactions) {
      if (tx.debit) debit = debit.plus(tx.debit);
      if (tx.credit) credit = credit.plus(tx.credit);
      if (tx.account_classification) classifiedCount += 1;
    }

    return {
      debit: debit.toFixed(2),
      credit: credit.toFixed(2),
      classifiedCount,
    };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterClass === "UNCLASSIFIED" && tx.account_classification) {
        return false;
      }
      if (
        filterClass !== "ALL" &&
        filterClass !== "UNCLASSIFIED" &&
        tx.account_classification !== filterClass
      ) {
        return false;
      }
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        (tx.note ?? "").toLowerCase().includes(q) ||
        (tx.account_classification ?? "").toLowerCase().includes(q)
      );
    });
  }, [transactions, searchQuery, filterClass]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }

  async function handleSaveField(
    txId: string,
    patch: {
      account_classification?: AccountClassification | null;
      note?: string | null;
    }
  ) {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, ...patch } : tx))
    );
    setSavingIds((prev) => ({ ...prev, [txId]: "saving" }));

    const result = await updateTransactionAction({
      transactionId: txId,
      ...patch,
    });

    if (result.error) {
      showToast(`Gagal menyimpan: ${result.error}`);
      setSavingIds((prev) => {
        const next = { ...prev };
        delete next[txId];
        return next;
      });
      return;
    }

    setSavingIds((prev) => ({ ...prev, [txId]: "saved" }));
    setTimeout(() => {
      setSavingIds((prev) => {
        if (prev[txId] !== "saved") return prev;
        const next = { ...prev };
        delete next[txId];
        return next;
      });
    }, 1500);
  }

  function openRuleModal(tx: StatementTransaction) {
    setRuleModal({
      open: true,
      keyword: suggestKeyword(tx.description),
      account_classification: tx.account_classification ?? "Beban",
      default_note: tx.note ?? "",
      priority: 10,
    });
  }

  async function handleSubmitRule(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingRule(true);

    const res = await saveRuleFromTransactionAction({
      statementId: statement.id,
      keyword: ruleModal.keyword,
      account_classification: ruleModal.account_classification,
      default_note: ruleModal.default_note || null,
      priority: ruleModal.priority,
    });

    setSubmittingRule(false);

    if (res.error) {
      showToast(`Gagal menyimpan aturan: ${res.error}`);
      return;
    }

    const updatedSet = new Set(res.updatedIds ?? []);
    if (updatedSet.size > 0) {
      setTransactions((prev) =>
        prev.map((tx) =>
          updatedSet.has(tx.id)
            ? {
                ...tx,
                account_classification: ruleModal.account_classification,
                note: ruleModal.default_note.trim() || null,
              }
            : tx
        )
      );
    }

    setRuleModal((prev) => ({ ...prev, open: false }));
    showToast(
      `Aturan "${ruleModal.keyword}" disimpan & diterapkan ke ${res.appliedCount ?? 0} transaksi.`
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Riwayat
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {statement.account_holder_name ?? statement.original_filename}
            </h1>
            {statement.is_balanced ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                BALANCED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                <AlertTriangle className="w-3.5 h-3.5" />
                SELISIH TERDETEKSI
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">
            No. Rekening:{" "}
            <span className="font-mono font-semibold text-slate-900">
              {statement.account_number ?? "-"}
            </span>{" "}
            &middot; Periode:{" "}
            <span className="font-semibold text-slate-900">
              {formatPeriod(statement.period_month, statement.period_year)}
            </span>{" "}
            &middot; Mata Uang:{" "}
            <span className="font-semibold text-slate-900">
              {statement.currency}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={`/api/statements/${statement.id}/export`}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export ke Excel (.xlsx)
          </a>
        </div>
      </div>

      {/* Balance Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-amber-900 uppercase tracking-wider">
            Saldo Awal
          </p>
          <p className="text-sm sm:text-base lg:text-lg font-bold font-mono tabular-nums text-slate-900 mt-1 truncate">
            {formatCurrency(statement.opening_balance)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider">
            Total Debit
          </p>
          <p className="text-sm sm:text-base lg:text-lg font-bold font-mono tabular-nums text-rose-700 mt-1 truncate">
            {formatCurrency(totals.debit)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider">
            Total Kredit
          </p>
          <p className="text-sm sm:text-base lg:text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1 truncate">
            {formatCurrency(totals.credit)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wider">
            Saldo Akhir
          </p>
          <p className="text-sm sm:text-base lg:text-lg font-bold font-mono tabular-nums text-blue-950 mt-1 truncate">
            {formatCurrency(statement.closing_balance_calculated)}
          </p>
          {statement.closing_balance_pdf && (
            <p className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 font-mono truncate">
              PDF: {formatCurrency(statement.closing_balance_pdf)}
            </p>
          )}
        </div>
      </div>

      {/* Filter & Progress Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari deskripsi transaksi atau keterangan..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
          >
            <option value="ALL">Semua Klasifikasi ({transactions.length})</option>
            <option value="UNCLASSIFIED">
              Belum Diklasifikasi ({transactions.length - totals.classifiedCount})
            </option>
            {ACCOUNT_CLASSIFICATIONS.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-600 font-medium">
          Terklasifikasi:{" "}
          <span className="font-bold text-blue-900 tabular-nums">
            {totals.classifiedCount} / {transactions.length}
          </span>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-sm px-4 py-3 rounded-xl shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Mobile / Tablet Card List (no horizontal scroll needed) */}
      <div className="lg:hidden space-y-3">
        {/* Opening Balance Card */}
        <div className="bg-[#FFF2CC] border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 tracking-wide">
            SALDO AWAL
          </span>
          <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
            {formatCurrency(statement.opening_balance)}
          </span>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            Tidak ada transaksi yang cocok dengan filter pencarian.
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const saveState = savingIds[tx.id];
            const isDebit = Boolean(tx.debit);
            return (
              <div
                key={tx.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-2xs"
              >
                {/* Header: Row # + Date + Amount */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono text-[11px] font-semibold">
                      #{tx.row_number}
                    </span>
                    <span className="text-xs font-mono text-slate-600">
                      {formatDateShort(tx.transaction_date)}
                    </span>
                  </div>

                  <div className="text-right">
                    <p
                      className={`text-sm font-bold font-mono tabular-nums ${
                        isDebit ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {isDebit
                        ? `- ${formatCurrency(tx.debit)}`
                        : `+ ${formatCurrency(tx.credit)}`}
                    </p>
                    <p className="text-[10px] font-medium text-slate-400">
                      {isDebit ? "Mutasi Debit" : "Mutasi Kredit"}
                    </p>
                  </div>
                </div>

                {/* Full Description */}
                <p className="text-xs text-slate-800 leading-relaxed bg-slate-50/90 rounded-xl px-3 py-2 border border-slate-100">
                  {tx.description}
                </p>

                {/* Running Balance */}
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500 font-medium">
                    Saldo Berjalan
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatCurrency(tx.running_balance)}
                  </span>
                </div>

                {/* Inline Classification & Note Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                  <select
                    value={tx.account_classification ?? ""}
                    onChange={(e) =>
                      void handleSaveField(tx.id, {
                        account_classification:
                          (e.target.value as AccountClassification) || null,
                      })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  >
                    <option value="">-- Pilih Klasifikasi Akun --</option>
                    {ACCOUNT_CLASSIFICATIONS.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex items-center gap-1.5">
                    <input
                      type="text"
                      defaultValue={tx.note ?? ""}
                      key={`m-${tx.id}-${tx.note ?? ""}`}
                      placeholder="Tambah keterangan..."
                      onBlur={(e) => {
                        const nextVal = e.target.value.trim() || null;
                        if (nextVal !== (tx.note ?? null)) {
                          void handleSaveField(tx.id, { note: nextVal });
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                    />
                    {saveState === "saving" && (
                      <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" />
                    )}
                    {saveState === "saved" && (
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => openRuleModal(tx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-full transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Simpan sebagai Aturan
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Interactive Financial Table */}
      <div className="hidden lg:block bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-[#D9E1F2] text-[#1F4E78] border-b border-slate-300">
                <th
                  rowSpan={2}
                  className="px-3 py-2 text-center font-bold border-r border-slate-300 w-12"
                >
                  No.
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2 text-center font-bold border-r border-slate-300 w-24"
                >
                  Tanggal
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2 text-center font-bold border-r border-slate-300 min-w-[260px]"
                >
                  Deskripsi
                </th>
                <th
                  colSpan={2}
                  className="px-3 py-1.5 text-center font-bold border-b border-r border-slate-300"
                >
                  Mutasi
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2 text-center font-bold border-r border-slate-300 w-36"
                >
                  Saldo
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2 text-center font-bold border-r border-slate-300 w-44"
                >
                  Klasifikasi Akun
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2 text-center font-bold border-r border-slate-300 min-w-[180px]"
                >
                  Keterangan
                </th>
                <th rowSpan={2} className="px-3 py-2 text-center font-bold w-28">
                  Aturan
                </th>
              </tr>
              <tr className="bg-[#D9E1F2] text-[#1F4E78] border-b border-slate-300">
                <th className="px-3 py-1.5 text-center font-bold border-r border-slate-300 w-32">
                  Debit
                </th>
                <th className="px-3 py-1.5 text-center font-bold border-r border-slate-300 w-32">
                  Kredit
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {/* Opening Balance Row */}
              <tr className="bg-[#FFF2CC] font-semibold text-slate-900">
                <td className="px-3 py-2.5 border-r border-slate-200" colSpan={5}>
                  SALDO AWAL
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums border-r border-slate-200">
                  {formatCurrency(statement.opening_balance)}
                </td>
                <td className="px-3 py-2.5 border-r border-slate-200" colSpan={3} />
              </tr>

              {filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Tidak ada transaksi yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const saveState = savingIds[tx.id];
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/80 align-top transition-colors"
                    >
                      <td className="px-3 py-2.5 text-center text-slate-500 font-mono border-r border-slate-100">
                        {tx.row_number}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap font-mono text-slate-700 border-r border-slate-100">
                        {formatDateShort(tx.transaction_date)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-900 border-r border-slate-100 leading-relaxed">
                        {tx.description}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap border-r border-slate-100">
                        {tx.debit ? formatCurrency(tx.debit) : ""}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap border-r border-slate-100">
                        {tx.credit ? formatCurrency(tx.credit) : ""}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap border-r border-slate-100">
                        {formatCurrency(tx.running_balance)}
                      </td>
                      <td className="px-2 py-2 border-r border-slate-100">
                        <select
                          value={tx.account_classification ?? ""}
                          onChange={(e) =>
                            void handleSaveField(tx.id, {
                              account_classification:
                                (e.target.value as AccountClassification) ||
                                null,
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                        >
                          <option value="">-- Pilih Akun --</option>
                          {ACCOUNT_CLASSIFICATIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2 border-r border-slate-100">
                        <div className="relative flex items-center gap-1">
                          <input
                            type="text"
                            defaultValue={tx.note ?? ""}
                            key={`${tx.id}-${tx.note ?? ""}`}
                            placeholder="Tambah keterangan..."
                            onBlur={(e) => {
                              const nextVal = e.target.value.trim() || null;
                              if (nextVal !== (tx.note ?? null)) {
                                void handleSaveField(tx.id, { note: nextVal });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                            className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                          />
                          {saveState === "saving" && (
                            <Loader2 className="w-3.5 h-3.5 text-blue-700 animate-spin shrink-0" />
                          )}
                          {saveState === "saved" && (
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => openRuleModal(tx)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          title="Simpan sebagai aturan klasifikasi otomatis"
                        >
                          <Sparkles className="w-3 h-3" />
                          Simpan Aturan
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Save as Rule Modal */}
      {ruleModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Simpan sebagai Aturan Otomatis
              </h3>
              <button
                type="button"
                onClick={() => setRuleModal((p) => ({ ...p, open: false }))}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Aturan ini akan disimpan ke workspace Anda dan langsung diterapkan
              ke seluruh transaksi pada statement ini yang mengandung kata kunci
              tersebut.
            </p>

            <form onSubmit={handleSubmitRule} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Kata Kunci (Case-Insensitive)
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={ruleModal.keyword}
                  onChange={(e) =>
                    setRuleModal((p) => ({ ...p, keyword: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Klasifikasi Akun
                </label>
                <select
                  value={ruleModal.account_classification}
                  onChange={(e) =>
                    setRuleModal((p) => ({
                      ...p,
                      account_classification: e.target
                        .value as AccountClassification,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                >
                  {ACCOUNT_CLASSIFICATIONS.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Keterangan Default (Opsional)
                </label>
                <input
                  type="text"
                  value={ruleModal.default_note}
                  onChange={(e) =>
                    setRuleModal((p) => ({ ...p, default_note: e.target.value }))
                  }
                  placeholder="Contoh: Pembayaran Supplier"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Prioritas (Lebih besar = diprioritaskan)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={ruleModal.priority}
                  onChange={(e) =>
                    setRuleModal((p) => ({
                      ...p,
                      priority: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRuleModal((p) => ({ ...p, open: false }))}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingRule}
                  className="px-4 py-2 text-sm font-semibold bg-blue-900 text-white rounded-lg hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                >
                  {submittingRule && <Loader2 className="w-4 h-4 animate-spin" />}
                  Simpan &amp; Terapkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
