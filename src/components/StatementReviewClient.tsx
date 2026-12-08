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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import { ExportExcelButton } from "@/components/ExportExcelButton";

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
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [mobilePage, setMobilePage] = useState(1);
  const MOBILE_PAGE_SIZE = 25;
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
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

  const mobileTotalPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / MOBILE_PAGE_SIZE)
  );
  const safeMobilePage = Math.min(mobilePage, mobileTotalPages);
  const mobilePageTransactions = useMemo(() => {
    const start = (safeMobilePage - 1) * MOBILE_PAGE_SIZE;
    return filteredTransactions.slice(start, start + MOBILE_PAGE_SIZE);
  }, [filteredTransactions, safeMobilePage]);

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
          <ExportExcelButton
            statementId={statement.id}
            selectedIds={selectedTxIds}
            variant="primary"
          />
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

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-medium">
          {filteredTransactions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const filteredSet = new Set(filteredTransactions.map((t) => t.id));
                const allFilteredSelected = filteredTransactions.every((t) =>
                  selectedTxIds.includes(t.id)
                );
                if (allFilteredSelected) {
                  setSelectedTxIds((prev) => prev.filter((id) => !filteredSet.has(id)));
                } else {
                  setSelectedTxIds((prev) =>
                    Array.from(new Set([...prev, ...filteredTransactions.map((t) => t.id)]))
                  );
                }
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              {filteredTransactions.every((t) => selectedTxIds.includes(t.id))
                ? "Batal Pilih Hasil Filter"
                : `Pilih Semua (${filteredTransactions.length})`}
            </button>
          )}
          {selectedTxIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTxIds([])}
              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
            >
              Bersihkan Pilihan ({selectedTxIds.length})
            </button>
          )}
          <span>
            Terklasifikasi:{" "}
            <span className="font-bold text-blue-900 tabular-nums">
              {totals.classifiedCount} / {transactions.length}
            </span>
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

      {/* Mobile / Tablet Compact Expandable List + Pagination */}
      <div className="lg:hidden space-y-2.5">
        {/* Opening Balance Banner */}
        <div className="bg-[#FFF2CC] border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 tracking-wide">
            SALDO AWAL
          </span>
          <span className="text-xs font-bold font-mono tabular-nums text-slate-900">
            {formatCurrency(statement.opening_balance)}
          </span>
        </div>

        {/* Compact Grouped List */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 shadow-2xs">
          {mobilePageTransactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Tidak ada transaksi yang cocok dengan filter pencarian.
            </div>
          ) : (
            mobilePageTransactions.map((tx) => {
              const saveState = savingIds[tx.id];
              const isDebit = Boolean(tx.debit);
              const isExpanded = expandedTxId === tx.id;

              return (
                <div
                  key={tx.id}
                  className={`transition-colors ${
                    selectedTxIds.includes(tx.id) ? "bg-blue-50/40" : ""
                  }`}
                >
                  {/* Compact 2-line Summary Row (tap to expand/collapse) */}
                  <div className="flex items-center">
                    <label
                      className="pl-3.5 pr-1 py-3 flex items-center cursor-pointer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={selectedTxIds.includes(tx.id)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSelectedTxIds((prev) =>
                            checked
                              ? [...prev, tx.id]
                              : prev.filter((id) => id !== tx.id)
                          );
                        }}
                        aria-label={`Pilih transaksi #${tx.row_number}`}
                        className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTxId((prev) =>
                          prev === tx.id ? null : tx.id
                        )
                      }
                      className={`flex-1 min-w-0 text-left pr-3.5 pl-2 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer ${
                        isExpanded ? "bg-blue-50/50" : "hover:bg-slate-50/80"
                      }`}
                    >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-mono font-semibold text-slate-500">
                          #{tx.row_number}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {formatDateShort(tx.transaction_date)}
                        </span>
                        {tx.account_classification ? (
                          <span className="inline-flex px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-900 border border-blue-200 text-[10px] font-semibold">
                            {tx.account_classification}
                          </span>
                        ) : (
                          <span className="inline-flex w-1.5 h-1.5 rounded-full bg-slate-300" />
                        )}
                        {saveState === "saved" && (
                          <Check className="w-3 h-3 text-emerald-600" />
                        )}
                      </div>
                      <p className="text-xs text-slate-900 truncate font-medium">
                        {tx.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p
                          className={`text-xs font-bold font-mono tabular-nums ${
                            isDebit ? "text-rose-700" : "text-emerald-700"
                          }`}
                        >
                          {isDebit
                            ? `-${formatCurrency(tx.debit)}`
                            : `+${formatCurrency(tx.credit)}`}
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-slate-400">
                          {formatCurrency(tx.running_balance)}
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                          isExpanded ? "rotate-180 text-blue-900" : ""
                        }`}
                      />
                    </div>
                  </button>
                  </div>

                  {/* Expanded Inline Editor */}
                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 pt-2 bg-slate-50/70 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs text-slate-700 leading-relaxed bg-white rounded-xl px-3 py-2 border border-slate-200/80">
                        {tx.description}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={tx.account_classification ?? ""}
                          onChange={(e) =>
                            void handleSaveField(tx.id, {
                              account_classification:
                                (e.target.value as AccountClassification) ||
                                null,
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
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                          />
                          {saveState === "saving" && (
                            <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" />
                          )}
                          {saveState === "saved" && (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[11px] text-slate-500 font-mono">
                          Saldo:{" "}
                          <strong className="text-slate-800">
                            {formatCurrency(tx.running_balance)}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => openRuleModal(tx)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-blue-900 bg-blue-100/80 hover:bg-blue-100 rounded-full cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          Simpan Aturan
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Mobile Pagination Controls */}
        {mobileTotalPages > 1 && (
          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-full px-3 py-2 shadow-2xs">
            <button
              type="button"
              disabled={safeMobilePage <= 1}
              onClick={() => {
                setMobilePage((p) => Math.max(1, p - 1));
                setExpandedTxId(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              Hal <strong>{safeMobilePage}</strong> / {mobileTotalPages} (
              {filteredTransactions.length})
            </span>
            <button
              type="button"
              disabled={safeMobilePage >= mobileTotalPages}
              onClick={() => {
                setMobilePage((p) => Math.min(mobileTotalPages, p + 1));
                setExpandedTxId(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-full bg-blue-900 text-white disabled:opacity-40 cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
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
                  className="px-2.5 py-2 text-center font-bold border-r border-slate-300 w-10"
                >
                  <input
                    type="checkbox"
                    aria-label="Pilih semua transaksi"
                    checked={
                      filteredTransactions.length > 0 &&
                      filteredTransactions.every((t) => selectedTxIds.includes(t.id))
                    }
                    onChange={(e) => {
                      const filteredSet = new Set(filteredTransactions.map((t) => t.id));
                      if (e.target.checked) {
                        setSelectedTxIds((prev) =>
                          Array.from(new Set([...prev, ...filteredTransactions.map((t) => t.id)]))
                        );
                      } else {
                        setSelectedTxIds((prev) => prev.filter((id) => !filteredSet.has(id)));
                      }
                    }}
                    className="w-4 h-4 rounded border-slate-400 text-blue-900 focus:ring-blue-900 cursor-pointer"
                  />
                </th>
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
                <td className="px-3 py-2.5 border-r border-slate-200" colSpan={6}>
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
                    colSpan={10}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Tidak ada transaksi yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const saveState = savingIds[tx.id];
                  const isSelected = selectedTxIds.includes(tx.id);
                  return (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50/80 align-top transition-colors ${
                        isSelected ? "bg-blue-50/50" : ""
                      }`}
                    >
                      <td className="px-2.5 py-2.5 text-center border-r border-slate-100">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSelectedTxIds((prev) =>
                              checked
                                ? [...prev, tx.id]
                                : prev.filter((id) => id !== tx.id)
                            );
                          }}
                          aria-label={`Pilih baris ${tx.row_number}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-900 cursor-pointer"
                        />
                      </td>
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
