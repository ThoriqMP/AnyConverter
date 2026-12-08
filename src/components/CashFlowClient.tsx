"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowUpDown,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Copy,
  CreditCard,
  FileDown,
  History,
  KeyRound,
  Landmark,
  Lock,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import {
  createCashTransferAction,
  createCashflowReportLinkAction,
  deleteCashTransactionAction,
  deleteCashTransferAction,
  deleteCashflowInvoiceAction,
  deleteCashflowReportLinkAction,
  deleteRecurringRuleAction,
  executeRecurringRuleAction,
  recordCashflowInvoicePaymentAction,
  togglePeriodLockAction,
  upsertCashAccountAction,
  upsertCashTransactionAction,
  upsertCashflowInvoiceAction,
  upsertRecurringRuleAction,
} from "@/app/actions/cashflow";
import {
  computeAccountBalances,
  computeCashflowProjection,
  computeOperationalCashflow,
} from "@/lib/cashflow/engine";
import {
  formatCurrency,
  formatCurrencyInput,
  formatDateShort,
  parseCurrencyInput,
} from "@/lib/format";
import type {
  CashAccount,
  CashAccountType,
  CashTransaction,
  CashTransfer,
  CashTransferType,
  CashflowAuditLog,
  CashflowInvoice,
  CashflowInvoiceKind,
  CashflowInvoicePayment,
  CashflowPeriodLock,
  CashflowRecurringRule,
  CashflowReportLink,
  RecurringFrequency,
} from "@/types/database";

type TabKey =
  | "overview"
  | "transactions"
  | "transfers"
  | "arap"
  | "recurring"
  | "audit";

const ACCOUNT_TYPE_LABELS: Record<CashAccountType, string> = {
  BANK: "Rekening Bank",
  CASH: "Kas Tunai",
  PETTY_CASH: "Petty Cash",
  EWALLET: "E-Wallet",
};

const CATEGORIES = [
  "Penjualan / Pendapatan",
  "Operasional",
  "Gaji & Tunjangan",
  "Transportasi & BBM",
  "Konsumsi & Pantry",
  "ATK & Perlengkapan",
  "Sewa & Utilitas",
  "Pajak & Admin",
  "Piutang / Utang",
  "Lainnya",
];

export function CashFlowClient({
  workspaceName,
  isAdmin,
  todayIso,
  initialAccounts,
  initialTransfers,
  initialTransactions,
  initialInvoices,
  initialRecurringRules,
  initialPeriodLocks,
  initialAuditLogs,
  initialReportLinks,
  existingDebtSummary,
}: {
  workspaceName: string;
  isAdmin: boolean;
  todayIso: string;
  initialAccounts: CashAccount[];
  initialTransfers: CashTransfer[];
  initialTransactions: CashTransaction[];
  initialInvoices: CashflowInvoice[];
  initialInvoicePayments: CashflowInvoicePayment[];
  initialRecurringRules: CashflowRecurringRule[];
  initialPeriodLocks: CashflowPeriodLock[];
  initialAuditLogs: CashflowAuditLog[];
  initialReportLinks: CashflowReportLink[];
  existingDebtSummary: {
    totalOutstanding: number;
    unpaidCount: number;
    due30d: number;
  };
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [accounts, setAccounts] = useState<CashAccount[]>(initialAccounts);
  const [transfers, setTransfers] = useState<CashTransfer[]>(initialTransfers);
  const [transactions, setTransactions] =
    useState<CashTransaction[]>(initialTransactions);
  const [invoices, setInvoices] = useState<CashflowInvoice[]>(initialInvoices);
  const [recurringRules, setRecurringRules] =
    useState<CashflowRecurringRule[]>(initialRecurringRules);
  const [periodLocks, setPeriodLocks] =
    useState<CashflowPeriodLock[]>(initialPeriodLocks);
  const [auditLogs, setAuditLogs] =
    useState<CashflowAuditLog[]>(initialAuditLogs);
  const [reportLinks, setReportLinks] =
    useState<CashflowReportLink[]>(initialReportLinks);

  // Share Report Link modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [repTitle, setRepTitle] = useState("Laporan Cash Flow Periodik");
  const [repFrom, setRepFrom] = useState(`${todayIso.slice(0, 7)}-01`);
  const [repTo, setRepTo] = useState(todayIso);
  const [repAccId, setRepAccId] = useState("ALL");
  const [repAccessCode, setRepAccessCode] = useState("");
  const [repExpiresDays, setRepExpiresDays] = useState("30");

  // Filters for Transactions
  const [search, setSearch] = useState("");
  const [filterAccountId, setFilterAccountId] = useState("ALL");
  const [filterDirection, setFilterDirection] = useState<"ALL" | "IN" | "OUT">(
    "ALL"
  );
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Account Modal
  const [showAccModal, setShowAccModal] = useState(false);
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<CashAccountType>("BANK");
  const [accOpening, setAccOpening] = useState("0");
  const [accMaxTx, setAccMaxTx] = useState("");
  const [accNotes, setAccNotes] = useState("");

  // Transaction Modal
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txAccountId, setTxAccountId] = useState(initialAccounts[0]?.id ?? "");
  const [txDate, setTxDate] = useState(todayIso);
  const [txDirection, setTxDirection] = useState<"IN" | "OUT">("OUT");
  const [txAmount, setTxAmount] = useState("");
  const [txCategory, setTxCategory] = useState("Operasional");
  const [txProject, setTxProject] = useState("");
  const [txDivision, setTxDivision] = useState("");
  const [txDesc, setTxDesc] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("anyconverter_cashflow_last_tx");
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<{
        accountId: string;
        category: string;
        project: string;
        division: string;
        description: string;
      }>;
      if (saved.accountId && accounts.some((a) => a.id === saved.accountId)) {
        setTxAccountId(saved.accountId);
      }
      if (saved.category) setTxCategory(saved.category);
      if (saved.project) setTxProject(saved.project);
      if (saved.division) setTxDivision(saved.division);
      if (saved.description) setTxDesc(saved.description);
    } catch {
      // Ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { recentProjects, recentDivisions, recentDescriptions } = useMemo(() => {
    const pSet = new Set<string>();
    const dSet = new Set<string>();
    const descSet = new Set<string>();
    for (const t of transactions) {
      if (t.project_tag) pSet.add(t.project_tag);
      if (t.division_tag) dSet.add(t.division_tag);
      if (t.description) descSet.add(t.description);
    }
    return {
      recentProjects: Array.from(pSet).slice(0, 20),
      recentDivisions: Array.from(dSet).slice(0, 20),
      recentDescriptions: Array.from(descSet).slice(0, 25),
    };
  }, [transactions]);

  // Transfer Modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [trFromId, setTrFromId] = useState(initialAccounts[0]?.id ?? "");
  const [trToId, setTrToId] = useState(initialAccounts[1]?.id ?? "");
  const [trDate, setTrDate] = useState(todayIso);
  const [trAmount, setTrAmount] = useState("");
  const [trType, setTrType] = useState<CashTransferType>(
    "PETTY_CASH_REPLENISHMENT"
  );
  const [trNotes, setTrNotes] = useState("");

  // AR/AP Modal + Payment Modal
  const [showInvModal, setShowInvModal] = useState(false);
  const [invKind, setInvKind] = useState<CashflowInvoiceKind>("RECEIVABLE");
  const [invParty, setInvParty] = useState("");
  const [invNo, setInvNo] = useState("");
  const [invIssue, setInvIssue] = useState(todayIso);
  const [invDue, setInvDue] = useState(todayIso);
  const [invAmount, setInvAmount] = useState("");
  const [invCategory, setInvCategory] = useState("Penjualan / Pendapatan");
  const [invProject, setInvProject] = useState("");
  const [invNotes, setInvNotes] = useState("");

  const [payingInv, setPayingInv] = useState<CashflowInvoice | null>(null);
  const [payAccountId, setPayAccountId] = useState(initialAccounts[0]?.id ?? "");
  const [payDate, setPayDate] = useState(todayIso);
  const [payAmount, setPayAmount] = useState("");
  const [payNotes, setPayNotes] = useState("");

  // Recurring Modal
  const [showRecModal, setShowRecModal] = useState(false);
  const [recAccountId, setRecAccountId] = useState(initialAccounts[0]?.id ?? "");
  const [recDirection, setRecDirection] = useState<"IN" | "OUT">("OUT");
  const [recTitle, setRecTitle] = useState("");
  const [recCategory, setRecCategory] = useState("Operasional");
  const [recProject, setRecProject] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recFreq, setRecFreq] = useState<RecurringFrequency>("MONTHLY");
  const [recNextDate, setRecNextDate] = useState(todayIso);

  // Lock Period form
  const [lockYear, setLockYear] = useState(Number(todayIso.slice(0, 4)));
  const [lockMonth, setLockMonth] = useState(Number(todayIso.slice(5, 7)));
  const [lockReason, setLockReason] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const accountSummaries = useMemo(
    () => computeAccountBalances(accounts, transactions, transfers),
    [accounts, transactions, transfers]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filterAccountId !== "ALL" && t.account_id !== filterAccountId) {
        return false;
      }
      if (filterDirection !== "ALL" && t.direction !== filterDirection) {
        return false;
      }
      if (filterCategory !== "ALL" && t.category !== filterCategory) {
        return false;
      }
      if (dateFrom && t.tx_date < dateFrom) return false;
      if (dateTo && t.tx_date > dateTo) return false;
      if (q) {
        const hay = `${t.description} ${t.category} ${t.project_tag ?? ""} ${t.division_tag ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    search,
    filterAccountId,
    filterDirection,
    filterCategory,
    dateFrom,
    dateTo,
  ]);

  const opsSummary = useMemo(
    () => computeOperationalCashflow(filteredTransactions),
    [filteredTransactions]
  );

  const projection = useMemo(
    () =>
      computeCashflowProjection({
        accountSummaries,
        invoices,
        externalPayablesDue30d: existingDebtSummary.due30d,
        recurringRules,
        todayIso,
      }),
    [accountSummaries, invoices, existingDebtSummary.due30d, recurringRules, todayIso]
  );

  const maxMonthlyVal = useMemo(() => {
    let m = 1;
    for (const p of opsSummary.monthly) {
      m = Math.max(m, p.inflow, p.outflow);
    }
    return m;
  }, [opsSummary.monthly]);

  const dueReminders = useMemo(() => {
    return invoices.filter((i) => i.status !== "PAID").slice(0, 5);
  }, [invoices]);

  // Handlers
  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const res = await upsertCashAccountAction({
      id: editingAccId,
      name: accName,
      account_type: accType,
      opening_balance: accOpening || "0",
      max_tx_limit: accType === "PETTY_CASH" ? accMaxTx || null : null,
      notes: accNotes,
    });
    setBusy(false);
    if (res.error || !res.account) {
      setErrMsg(res.error || "Gagal menyimpan akun.");
      return;
    }
    const saved = res.account;
    setAccounts((prev) =>
      prev.some((a) => a.id === saved.id)
        ? prev.map((a) => (a.id === saved.id ? saved : a))
        : [...prev, saved]
    );
    if (!txAccountId) setTxAccountId(saved.id);
    if (!payAccountId) setPayAccountId(saved.id);
    if (!recAccountId) setRecAccountId(saved.id);
    setShowAccModal(false);
    notify("Akun kas disimpan.");
  }

  async function handleSaveTx(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const res = await upsertCashTransactionAction({
      id: editingTxId,
      account_id: txAccountId,
      tx_date: txDate,
      direction: txDirection,
      amount: txAmount,
      category: txCategory,
      project_tag: txProject,
      division_tag: txDivision,
      description: txDesc,
    });
    setBusy(false);
    if (res.error || !res.transaction) {
      setErrMsg(res.error || "Gagal menyimpan transaksi.");
      return;
    }
    const saved = res.transaction;
    try {
      window.localStorage.setItem(
        "anyconverter_cashflow_last_tx",
        JSON.stringify({
          accountId: txAccountId,
          category: txCategory,
          project: txProject,
          division: txDivision,
          description: txDesc,
        })
      );
    } catch {
      // Ignore storage errors
    }
    setTransactions((prev) =>
      prev.some((t) => t.id === saved.id)
        ? prev.map((t) => (t.id === saved.id ? saved : t))
        : [saved, ...prev]
    );
    if (res.auditLog) {
      setAuditLogs((prev) => [res.auditLog!, ...prev]);
    }
    setShowTxModal(false);
    notify("Transaksi cash flow disimpan.");
  }

  async function handleDeleteTx(id: string) {
    if (!confirm("Hapus transaksi ini?")) return;
    setBusy(true);
    const res = await deleteCashTransactionAction(id);
    setBusy(false);
    if (res.error) {
      notify(res.error);
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    notify("Transaksi dihapus.");
  }

  async function handleSaveTransfer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const res = await createCashTransferAction({
      from_account_id: trFromId,
      to_account_id: trToId,
      transfer_date: trDate,
      amount: trAmount,
      transfer_type: trType,
      notes: trNotes,
    });
    setBusy(false);
    if (res.error || !res.transfer) {
      setErrMsg(res.error || "Gagal mencatat transfer.");
      return;
    }
    setTransfers((prev) => [res.transfer!, ...prev]);
    setShowTransferModal(false);
    notify("Transfer / Replenishment dicatat.");
  }

  async function handleDeleteTransfer(id: string) {
    if (!confirm("Hapus catatan transfer ini?")) return;
    const res = await deleteCashTransferAction(id);
    if (res.error) {
      notify(res.error);
      return;
    }
    setTransfers((prev) => prev.filter((t) => t.id !== id));
    notify("Transfer dihapus.");
  }

  async function handleSaveInvoice(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const res = await upsertCashflowInvoiceAction({
      kind: invKind,
      party_name: invParty,
      invoice_no: invNo,
      issue_date: invIssue,
      due_date: invDue,
      total_amount: invAmount,
      category: invCategory,
      project_tag: invProject,
      notes: invNotes,
    });
    setBusy(false);
    if (res.error || !res.invoice) {
      setErrMsg(res.error || "Gagal menyimpan AR/AP.");
      return;
    }
    setInvoices((prev) => [res.invoice!, ...prev]);
    setShowInvModal(false);
    notify("Tagihan AR/AP ditambahkan.");
    router.refresh();
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInv) return;
    setBusy(true);
    setErrMsg(null);
    const res = await recordCashflowInvoicePaymentAction({
      invoice_id: payingInv.id,
      account_id: payAccountId,
      payment_date: payDate,
      amount: payAmount,
      notes: payNotes,
    });
    setBusy(false);
    if (res.error) {
      setErrMsg(res.error || "Gagal mencatat pembayaran.");
      return;
    }
    setPayingInv(null);
    notify("Pembayaran dicatat & saldo akun diperbarui.");
    router.refresh();
  }

  async function handleSaveRecurring(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const res = await upsertRecurringRuleAction({
      account_id: recAccountId,
      direction: recDirection,
      title: recTitle,
      category: recCategory,
      project_tag: recProject,
      amount: recAmount,
      frequency: recFreq,
      next_run_date: recNextDate,
    });
    setBusy(false);
    if (res.error || !res.rule) {
      setErrMsg(res.error || "Gagal menyimpan jadwal berulang.");
      return;
    }
    setRecurringRules((prev) => [...prev, res.rule!]);
    setShowRecModal(false);
    notify("Jadwal transaksi berulang disimpan.");
    router.refresh();
  }

  async function handleExecuteRecurring(id: string) {
    setBusy(true);
    const res = await executeRecurringRuleAction(id);
    setBusy(false);
    if (res.error) {
      notify(res.error);
      return;
    }
    notify("Transaksi berulang diposting ke buku kas.");
    router.refresh();
  }

  async function handleLockToggle(lock: boolean, y: number, m: number, reason: string) {
    setBusy(true);
    const res = await togglePeriodLockAction({
      period_year: y,
      period_month: m,
      lock,
      reason,
    });
    setBusy(false);
    if (res.error) {
      notify(res.error);
      return;
    }
    if (lock && res.lockRow) {
      setPeriodLocks((prev) => [
        res.lockRow!,
        ...prev.filter((l) => !(l.period_year === y && l.period_month === m)),
      ]);
      setLockReason("");
      notify(`Periode ${String(m).padStart(2, "0")}/${y} dikunci (Tutup Buku).`);
    } else {
      setPeriodLocks((prev) =>
        prev.filter((l) => !(l.period_year === y && l.period_month === m))
      );
      notify(`Periode ${String(m).padStart(2, "0")}/${y} dibuka kembali.`);
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5B91A3]">
            Cash Flow &amp; Petty Cash Terpadu
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#131B2B]">
            {workspaceName}
          </h1>
          <p className="text-sm text-[#5B91A3] mt-0.5">
            Multi-akun kas/bank/petty cash, transfer internal tanpa double-count,
            AR/AP, transaksi berulang, tutup buku &amp; audit trail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/cash-flow/export"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-white text-[#2F4A63] hover:bg-[#F4F8FB] text-xs font-semibold"
          >
            <FileDown className="w-4 h-4" />
            Export Excel
          </a>
          <button
            type="button"
            onClick={() => {
              setErrMsg(null);
              setShowReportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-white text-[#2F4A63] hover:bg-[#F4F8FB] text-xs font-semibold cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Link Laporan
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingAccId(null);
              setAccName("");
              setAccType("BANK");
              setAccOpening("0");
              setAccMaxTx("");
              setAccNotes("");
              setErrMsg(null);
              setShowAccModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] hover:bg-[#A6C8E2]/30 text-xs font-semibold cursor-pointer"
          >
            <Landmark className="w-4 h-4" />+ Akun Kas
          </button>
          {accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setTrFromId(accounts[0]?.id ?? "");
                setTrToId(accounts[1]?.id ?? "");
                setTrAmount("");
                setTrNotes("");
                setErrMsg(null);
                setShowTransferModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#5B91A3] text-white hover:bg-[#2F4A63] text-xs font-semibold cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              Transfer / Isi Kas
            </button>
          )}
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingTxId(null);
                if (!txAccountId || !accounts.some((a) => a.id === txAccountId)) {
                  setTxAccountId(accounts[0].id);
                }
                setTxDate(todayIso);
                setTxAmount("");
                setErrMsg(null);
                setShowTxModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F4A63] text-white hover:bg-[#131B2B] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Catat Cash In/Out
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#619DC6] bg-[#A6C8E2]/15 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2F4A63]">
            Total Likuiditas ({accounts.length} Akun)
          </p>
          <p className="text-base sm:text-xl font-bold text-[#131B2B] mt-1 tabular-nums truncate">
            Rp {formatCurrency(projection.currentLiquidity)}
          </p>
        </div>
        <div className="bg-white border border-[#B7D894] bg-[#CFEAE0]/20 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2F4A63]">
            Cash In Operasional
          </p>
          <p className="text-base sm:text-xl font-bold text-[#2F4A63] mt-1 tabular-nums truncate">
            Rp {formatCurrency(opsSummary.totalIn)}
          </p>
        </div>
        <div className="bg-white border border-[#8E1523]/30 bg-[#8E1523]/5 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E1523]">
            Cash Out Operasional
          </p>
          <p className="text-base sm:text-xl font-bold text-[#8E1523] mt-1 tabular-nums truncate">
            Rp {formatCurrency(opsSummary.totalOut)}
          </p>
        </div>
        <div className="bg-white border border-[#A6C8E2] rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B91A3]">
            Net Cash Flow
          </p>
          <p
            className={`text-base sm:text-xl font-bold mt-1 tabular-nums truncate ${
              opsSummary.netCashFlow >= 0 ? "text-[#2F4A63]" : "text-[#8E1523]"
            }`}
          >
            Rp {formatCurrency(opsSummary.netCashFlow)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
        {(
          [
            { key: "overview", label: "Dashboard & Proyeksi", icon: BarChart3 },
            { key: "transactions", label: `Cash In/Out (${transactions.length})`, icon: Wallet },
            { key: "transfers", label: `Transfer & Kas (${transfers.length})`, icon: ArrowLeftRight },
            { key: "arap", label: `AR / AP (${invoices.length})`, icon: CreditCard },
            { key: "recurring", label: `Berulang (${recurringRules.length})`, icon: Repeat },
            { key: "audit", label: "Tutup Buku & Audit", icon: ShieldCheck },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
                active
                  ? "border-[#2F4A63] text-[#131B2B]"
                  : "border-transparent text-[#5B91A3] hover:text-[#2F4A63]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          {/* Accounts Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#131B2B]">
                Saldo Multi-Akun (Bank, Kas, Petty Cash, E-Wallet)
              </h2>
              <Link
                href="/petty-cash"
                className="text-xs font-semibold text-[#2F4A63] hover:underline"
              >
                Buka Modul Bukti Petty Cash PDF →
              </Link>
            </div>
            {accountSummaries.length === 0 ? (
              <div className="bg-white border border-dashed border-[#A6C8E2] rounded-2xl p-8 text-center text-xs text-[#5B91A3]">
                Belum ada akun kas. Klik <strong>+ Akun Kas</strong> untuk menambahkan
                rekening bank, kas tunai, atau akun petty cash.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {accountSummaries.map((s) => (
                  <div
                    key={s.account.id}
                    className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#F4F8FB] border border-[#A6C8E2] text-[10px] font-bold text-[#2F4A63]">
                          {ACCOUNT_TYPE_LABELS[s.account.account_type]}
                        </span>
                        <p className="text-sm font-bold text-[#131B2B] mt-1 truncate">
                          {s.account.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccId(s.account.id);
                          setAccName(s.account.name);
                          setAccType(s.account.account_type);
                          setAccOpening(String(s.account.opening_balance ?? "0").replace(/\.00$/, ""));
                          setAccMaxTx(String(s.account.max_tx_limit ?? "").replace(/\.00$/, ""));
                          setAccNotes(s.account.notes ?? "");
                          setErrMsg(null);
                          setShowAccModal(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#2F4A63] hover:bg-[#F4F8FB] cursor-pointer"
                        title="Edit Akun"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-lg font-bold text-[#131B2B] tabular-nums">
                      Rp {formatCurrency(s.currentBalance)}
                    </p>
                    {s.account.account_type === "PETTY_CASH" &&
                      s.account.max_tx_limit && (
                        <p className="text-[11px] text-[#5B91A3]">
                          Plafon maks./transaksi: Rp{" "}
                          {formatCurrency(s.account.max_tx_limit)}
                        </p>
                      )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Projection + Monthly Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#131B2B]">
                Proyeksi Arus Kas 30 Hari Ke Depan
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#5B91A3]">Likuiditas Saat Ini</span>
                  <span className="font-semibold tabular-nums">
                    Rp {formatCurrency(projection.currentLiquidity)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#2F4A63]">+ Estimasi Piutang (AR)</span>
                  <span className="font-semibold text-[#2F4A63] tabular-nums">
                    + Rp {formatCurrency(projection.upcomingReceivables30d)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8E1523]">− Estimasi Utang (AP + Kartu Utang)</span>
                  <span className="font-semibold text-[#8E1523] tabular-nums">
                    − Rp {formatCurrency(projection.upcomingPayables30d)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B91A3]">± Jadwal Berulang (30 hari)</span>
                  <span className="font-semibold tabular-nums">
                    Rp {formatCurrency(projection.upcomingRecurringNet30d)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex justify-between text-sm font-bold text-[#131B2B]">
                  <span>Proyeksi Saldo Akhir (H+30)</span>
                  <span className="tabular-nums">
                    Rp {formatCurrency(projection.projectedBalance30d)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#131B2B]">
                Tren Bulanan (Cash In vs Cash Out)
              </h3>
              {opsSummary.monthly.length === 0 ? (
                <p className="text-xs text-[#5B91A3]">
                  Belum ada data transaksi operasional.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {opsSummary.monthly.slice(-6).map((m) => (
                    <div key={m.month} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-[#131B2B]">{m.month}</span>
                        <span className="tabular-nums text-[#5B91A3]">
                          Net: Rp {formatCurrency(m.net)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#2F4A63] rounded-full"
                            style={{ width: `${(m.inflow / maxMonthlyVal) * 100}%` }}
                          />
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#8E1523] rounded-full"
                            style={{ width: `${(m.outflow / maxMonthlyVal) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Reminders */}
          {dueReminders.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                <CalendarClock className="w-4 h-4" />
                Pengingat Tagihan &amp; Piutang Terdekat
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {dueReminders.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-amber-100 bg-amber-50/50 p-3 text-xs flex justify-between items-center gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#131B2B] truncate">
                        {inv.party_name}
                      </p>
                      <p className="text-[11px] text-[#5B91A3]">
                        {inv.kind === "RECEIVABLE" ? "Piutang" : "Utang"} • Tempo{" "}
                        {formatDateShort(inv.due_date)}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums shrink-0">
                      Rp {formatCurrency(inv.outstanding_balance)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CASH IN / OUT */}
      {tab === "transactions" && (
        <div className="space-y-4">
          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3 sm:p-4 grid grid-cols-2 md:grid-cols-12 gap-2 md:gap-3">
            <div className="relative col-span-2 md:col-span-4">
              <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari deskripsi, kategori, proyek/divisi..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#A6C8E2] text-xs"
              />
            </div>
            <select
              value={filterAccountId}
              onChange={(e) => setFilterAccountId(e.target.value)}
              className="col-span-1 md:col-span-2 h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs bg-white"
            >
              <option value="ALL">Semua Akun</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={filterDirection}
              onChange={(e) =>
                setFilterDirection(e.target.value as "ALL" | "IN" | "OUT")
              }
              className="col-span-1 md:col-span-2 h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs bg-white"
            >
              <option value="ALL">Semua Mutasi</option>
              <option value="IN">Cash In</option>
              <option value="OUT">Cash Out</option>
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="col-span-2 md:col-span-2 h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs bg-white"
            >
              <option value="ALL">Semua Kategori</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <div className="col-span-2 md:col-span-2 grid grid-cols-2 gap-1.5">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 px-2 rounded-xl border border-[#A6C8E2] text-[11px]"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 px-2 rounded-xl border border-[#A6C8E2] text-[11px]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left">Tanggal</th>
                  <th className="px-4 py-3 text-left">Akun</th>
                  <th className="px-4 py-3 text-left">Deskripsi &amp; Tag</th>
                  <th className="px-4 py-3 text-left">Kategori</th>
                  <th className="px-4 py-3 text-right">Masuk</th>
                  <th className="px-4 py-3 text-right">Keluar</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada transaksi sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F4F8FB]/60">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDateShort(t.tx_date)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#2F4A63]">
                        {accountMap.get(t.account_id)?.name ?? "-"}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#131B2B]">
                          {t.description}
                        </p>
                        {(t.project_tag || t.division_tag) && (
                          <p className="text-[10px] text-[#5B91A3]">
                            {[t.project_tag, t.division_tag]
                              .filter(Boolean)
                              .join(" • ")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">{t.category}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#2F4A63] tabular-nums">
                        {t.direction === "IN"
                          ? `Rp ${formatCurrency(t.amount)}`
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#8E1523] tabular-nums">
                        {t.direction === "OUT"
                          ? `Rp ${formatCurrency(t.amount)}`
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTxId(t.id);
                            setTxAccountId(t.account_id);
                            setTxDate(t.tx_date);
                            setTxDirection(t.direction);
                            setTxAmount(String(t.amount ?? "").replace(/\.00$/, ""));
                            setTxCategory(t.category);
                            setTxProject(t.project_tag ?? "");
                            setTxDivision(t.division_tag ?? "");
                            setTxDesc(t.description);
                            setErrMsg(null);
                            setShowTxModal(true);
                          }}
                          className="p-1 text-slate-500 hover:text-[#2F4A63] cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-4 h-4 inline" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTx(t.id)}
                          className="p-1 text-slate-400 hover:text-[#8E1523] cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TRANSFERS & REPLENISHMENT */}
      {tab === "transfers" && (
        <div className="space-y-3">
          <div className="bg-[#F4F8FB] border border-[#A6C8E2] rounded-2xl p-3.5 text-xs text-[#2F4A63]">
            Transfer antar-akun dan pengisian ulang (<em>replenishment</em>) Petty Cash
            otomatis memindahkan saldo antar akun dan <strong>tidak dihitung</strong> sebagai
            pemasukan/pengeluaran di laporan Cash Flow.
          </div>
          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left">Tanggal</th>
                  <th className="px-4 py-3 text-left">Dari Akun</th>
                  <th className="px-4 py-3 text-left">Ke Akun</th>
                  <th className="px-4 py-3 text-left">Jenis</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Belum ada catatan transfer antar-akun.
                    </td>
                  </tr>
                ) : (
                  transfers.map((tr) => (
                    <tr key={tr.id}>
                      <td className="px-4 py-3">{formatDateShort(tr.transfer_date)}</td>
                      <td className="px-4 py-3 font-semibold">
                        {accountMap.get(tr.from_account_id)?.name ?? "-"}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {accountMap.get(tr.to_account_id)?.name ?? "-"}
                      </td>
                      <td className="px-4 py-3">
                        {tr.transfer_type === "PETTY_CASH_REPLENISHMENT"
                          ? "Replenishment Petty Cash"
                          : "Transfer Internal"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        Rp {formatCurrency(tr.amount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteTransfer(tr.id)}
                          className="p-1 text-slate-400 hover:text-[#8E1523] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AR / AP */}
      {tab === "arap" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#2F4A63] bg-[#F4F8FB] border border-[#A6C8E2] rounded-xl px-3 py-2">
              Integrasi Kartu Utang Existing:{" "}
              <strong>{existingDebtSummary.unpaidCount} transaksi belum lunas</strong>{" "}
              (Rp {formatCurrency(existingDebtSummary.totalOutstanding)}) •{" "}
              <Link href="/kartu-utang" className="font-bold underline">
                Kelola di Kartu Utang
              </Link>
            </div>
            <button
              type="button"
              onClick={() => {
                setInvKind("RECEIVABLE");
                setInvParty("");
                setInvNo("");
                setInvAmount("");
                setErrMsg(null);
                setShowInvModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Piutang / Utang
            </button>
          </div>

          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left">Jenis</th>
                  <th className="px-4 py-3 text-left">Pihak / No. Invoice</th>
                  <th className="px-4 py-3 text-left">Jatuh Tempo</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Sisa</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada data Piutang/Utang di modul Cash Flow.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-bold">
                        {inv.kind === "RECEIVABLE" ? "Piutang (AR)" : "Utang (AP)"}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#131B2B]">
                          {inv.party_name}
                        </p>
                        <p className="text-[11px] text-[#5B91A3]">
                          {inv.invoice_no || "-"} • {inv.category}
                        </p>
                      </td>
                      <td className="px-4 py-3">{formatDateShort(inv.due_date)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        Rp {formatCurrency(inv.total_amount)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        Rp {formatCurrency(inv.outstanding_balance)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-[#F4F8FB] border border-[#A6C8E2] text-[10px] font-bold">
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        {inv.status !== "PAID" && accounts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingInv(inv);
                              setPayAccountId(accounts[0].id);
                              setPayDate(todayIso);
                              setPayAmount(String(inv.outstanding_balance ?? "").replace(/\.00$/, ""));
                              setPayNotes("");
                              setErrMsg(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Bayar / Terima
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteCashflowInvoiceAction(inv.id).then(() => {
                            setInvoices((p) => p.filter((x) => x.id !== inv.id));
                          })}
                          className="p-1 text-slate-400 hover:text-[#8E1523] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: RECURRING */}
      {tab === "recurring" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              disabled={accounts.length === 0}
              onClick={() => {
                setRecAccountId(accounts[0]?.id ?? "");
                setRecTitle("");
                setRecAmount("");
                setErrMsg(null);
                setShowRecModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Jadwal Berulang
            </button>
          </div>
          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left">Judul</th>
                  <th className="px-4 py-3 text-left">Akun</th>
                  <th className="px-4 py-3 text-left">Frekuensi</th>
                  <th className="px-4 py-3 text-left">Jadwal Berikutnya</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recurringRules.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Belum ada jadwal transaksi berulang.
                    </td>
                  </tr>
                ) : (
                  recurringRules.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold">
                        {r.title}{" "}
                        <span className="text-[10px] text-[#5B91A3]">
                          ({r.direction})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {accountMap.get(r.account_id)?.name ?? "-"}
                      </td>
                      <td className="px-4 py-3">{r.frequency}</td>
                      <td className="px-4 py-3">{formatDateShort(r.next_run_date)}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        Rp {formatCurrency(r.amount)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleExecuteRecurring(r.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#CFEAE0] text-[#131B2B] text-[11px] font-semibold cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          Posting
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteRecurringRuleAction(r.id).then(() =>
                              setRecurringRules((p) => p.filter((x) => x.id !== r.id))
                            )
                          }
                          className="p-1 text-slate-400 hover:text-[#8E1523] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: PERIOD LOCK & AUDIT */}
      {tab === "audit" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#2F4A63]" />
              <h3 className="text-sm font-bold text-[#131B2B]">
                Tutup Buku (Lock Period)
              </h3>
            </div>
            <p className="text-xs text-[#5B91A3]">
              Periode yang dikunci tidak dapat ditambah, diubah, atau dihapus
              transaksinya. {isAdmin ? "Role Admin dapat membuka kunci." : ""}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                max={12}
                value={lockMonth}
                onChange={(e) => setLockMonth(Number(e.target.value))}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs"
                placeholder="Bulan"
              />
              <input
                type="number"
                min={2020}
                max={2099}
                value={lockYear}
                onChange={(e) => setLockYear(Number(e.target.value))}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs"
                placeholder="Tahun"
              />
              <button
                type="button"
                disabled={busy || lockReason.trim().length < 3}
                onClick={() =>
                  void handleLockToggle(true, lockYear, lockMonth, lockReason)
                }
                className="h-9 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Kunci Periode
              </button>
            </div>
            <input
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              placeholder="Alasan tutup buku (min. 3 karakter)..."
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs"
            />
            <div className="space-y-2 pt-2">
              {periodLocks.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F8FB] border border-[#A6C8E2]/60 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#131B2B]">
                      {String(l.period_month).padStart(2, "0")}/{l.period_year}
                    </p>
                    <p className="text-[11px] text-[#5B91A3]">{l.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleLockToggle(
                        false,
                        l.period_year,
                        l.period_month,
                        "Revisi tutup buku"
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#A6C8E2] bg-white text-[#2F4A63] text-[11px] font-semibold cursor-pointer"
                  >
                    <Unlock className="w-3 h-3" />
                    Buka
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#2F4A63]" />
              <h3 className="text-sm font-bold text-[#131B2B]">
                Audit Trail Aktivitas
              </h3>
            </div>
            <div className="space-y-2 max-h-[380px] overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#5B91A3]">Belum ada catatan audit.</p>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl border border-slate-100 text-xs space-y-0.5"
                  >
                    <div className="flex justify-between text-[10px] text-[#5B91A3]">
                      <span className="font-bold">
                        {log.entity_type} • {log.action}
                      </span>
                      <span>
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </span>
                    </div>
                    <p className="text-[#131B2B] font-medium">{log.summary}</p>
                    {log.actor_email && (
                      <p className="text-[10px] text-slate-400">{log.actor_email}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ACCOUNT */}
      {showAccModal && (
        <Modal
          title={editingAccId ? "Edit Akun Kas" : "Tambah Akun Kas"}
          onClose={() => setShowAccModal(false)}
        >
          <form onSubmit={handleSaveAccount} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Nama Akun *</label>
              <input
                required
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="cth. BCA Operasional / Petty Cash Pusat"
                className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Tipe Akun *</label>
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as CashAccountType)}
                  className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                >
                  <option value="BANK">Rekening Bank</option>
                  <option value="CASH">Kas Tunai</option>
                  <option value="PETTY_CASH">Petty Cash</option>
                  <option value="EWALLET">E-Wallet</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Saldo Awal (Rp)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formatCurrencyInput(accOpening)}
                  onChange={(e) => setAccOpening(parseCurrencyInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
                />
              </div>
            </div>
            {accType === "PETTY_CASH" && (
              <div>
                <label className="block font-semibold mb-1">
                  Plafon Maksimal per Transaksi (Opsional, Rp)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formatCurrencyInput(accMaxTx)}
                  onChange={(e) => setAccMaxTx(parseCurrencyInput(e.target.value))}
                  placeholder="cth. 500.000"
                  className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
                />
              </div>
            )}
            {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold cursor-pointer"
            >
              {busy ? "Menyimpan..." : "Simpan Akun"}
            </button>
          </form>
        </Modal>
      )}

      {/* MODAL: TRANSACTION */}
      {showTxModal && (
        <Modal
          title={editingTxId ? "Edit Cash In / Cash Out" : "Catat Cash In / Cash Out"}
          onClose={() => setShowTxModal(false)}
        >
          <form onSubmit={handleSaveTx} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={txAccountId}
                onChange={(e) => setTxAccountId(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <select
                value={txDirection}
                onChange={(e) => setTxDirection(e.target.value as "IN" | "OUT")}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                <option value="OUT">Cash Out (Keluar)</option>
                <option value="IN">Cash In (Masuk)</option>
              </select>
              <input
                type="text"
                inputMode="decimal"
                required
                value={formatCurrencyInput(txAmount)}
                onChange={(e) => setTxAmount(parseCurrencyInput(e.target.value))}
                placeholder="Nominal (Rp) *"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
              />
              <select
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                className="col-span-2 h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                list="cashflow-project-tags"
                value={txProject}
                onChange={(e) => setTxProject(e.target.value)}
                placeholder="Tag Proyek (opsional)"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <datalist id="cashflow-project-tags">
                {recentProjects.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
              <input
                list="cashflow-division-tags"
                value={txDivision}
                onChange={(e) => setTxDivision(e.target.value)}
                placeholder="Tag Divisi (opsional)"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <datalist id="cashflow-division-tags">
                {recentDivisions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <input
              list="cashflow-descriptions"
              required
              value={txDesc}
              onChange={(e) => setTxDesc(e.target.value)}
              placeholder="Deskripsi transaksi *"
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
            />
            <datalist id="cashflow-descriptions">
              {recentDescriptions.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
            {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold cursor-pointer"
            >
              {busy ? "Menyimpan..." : "Simpan Transaksi"}
            </button>
          </form>
        </Modal>
      )}

      {/* MODAL: TRANSFER */}
      {showTransferModal && (
        <Modal
          title="Transfer Antar-Akun / Replenishment"
          onClose={() => setShowTransferModal(false)}
        >
          <form onSubmit={handleSaveTransfer} className="space-y-3 text-xs">
            <select
              value={trType}
              onChange={(e) => setTrType(e.target.value as CashTransferType)}
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
            >
              <option value="PETTY_CASH_REPLENISHMENT">
                Replenishment (Isi Ulang) Petty Cash
              </option>
              <option value="INTERNAL_TRANSFER">Transfer Internal Antar-Akun</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={trFromId}
                onChange={(e) => setTrFromId(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    Dari: {a.name}
                  </option>
                ))}
              </select>
              <select
                value={trToId}
                onChange={(e) => setTrToId(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    Ke: {a.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={trDate}
                onChange={(e) => setTrDate(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                type="text"
                inputMode="decimal"
                required
                value={formatCurrencyInput(trAmount)}
                onChange={(e) => setTrAmount(parseCurrencyInput(e.target.value))}
                placeholder="Nominal (Rp) *"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
              />
            </div>
            <input
              value={trNotes}
              onChange={(e) => setTrNotes(e.target.value)}
              placeholder="Catatan (opsional)"
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
            />
            {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold cursor-pointer"
            >
              {busy ? "Menyimpan..." : "Simpan Transfer"}
            </button>
          </form>
        </Modal>
      )}

      {/* MODAL: INVOICE AR/AP */}
      {showInvModal && (
        <Modal
          title="Tambah Piutang / Utang (AR/AP)"
          onClose={() => setShowInvModal(false)}
        >
          <form onSubmit={handleSaveInvoice} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={invKind}
                onChange={(e) => setInvKind(e.target.value as CashflowInvoiceKind)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                <option value="RECEIVABLE">Piutang (AR)</option>
                <option value="PAYABLE">Utang (AP)</option>
              </select>
              <input
                value={invNo}
                onChange={(e) => setInvNo(e.target.value)}
                placeholder="No. Invoice"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                required
                value={invParty}
                onChange={(e) => setInvParty(e.target.value)}
                placeholder="Nama Customer / Vendor *"
                className="col-span-2 h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                type="date"
                required
                value={invIssue}
                onChange={(e) => setInvIssue(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                type="date"
                required
                value={invDue}
                onChange={(e) => setInvDue(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                type="text"
                inputMode="decimal"
                required
                value={formatCurrencyInput(invAmount)}
                onChange={(e) => setInvAmount(parseCurrencyInput(e.target.value))}
                placeholder="Total Tagihan (Rp) *"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
              />
              <select
                value={invCategory}
                onChange={(e) => setInvCategory(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold cursor-pointer"
            >
              Simpan AR/AP
            </button>
          </form>
        </Modal>
      )}

      {/* MODAL: RECORD PAYMENT */}
      {payingInv && (
        <Modal
          title={`${payingInv.kind === "RECEIVABLE" ? "Terima Pembayaran Piutang" : "Bayar Utang"} — ${payingInv.party_name}`}
          onClose={() => setPayingInv(null)}
        >
          <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
            <select
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  Akun: {a.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                type="text"
                inputMode="decimal"
                required
                value={formatCurrencyInput(payAmount)}
                onChange={(e) => setPayAmount(parseCurrencyInput(e.target.value))}
                placeholder="Nominal (Rp) *"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
              />
            </div>
            <input
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="Catatan cicilan/pelunasan"
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
            />
            {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold cursor-pointer"
            >
              {busy ? "Memproses..." : "Simpan Pembayaran"}
            </button>
          </form>
        </Modal>
      )}

      {/* MODAL: RECURRING */}
      {showRecModal && (
        <Modal
          title="Jadwal Transaksi Berulang"
          onClose={() => setShowRecModal(false)}
        >
          <form onSubmit={handleSaveRecurring} className="space-y-3 text-xs">
            <input
              required
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Nama transaksi rutin (cth. Sewa Kantor)"
              className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={recAccountId}
                onChange={(e) => setRecAccountId(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                value={recDirection}
                onChange={(e) => setRecDirection(e.target.value as "IN" | "OUT")}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                <option value="OUT">Cash Out</option>
                <option value="IN">Cash In</option>
              </select>
              <select
                value={recFreq}
                onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                <option value="WEEKLY">Mingguan</option>
                <option value="MONTHLY">Bulanan</option>
                <option value="YEARLY">Tahunan</option>
              </select>
              <input
                type="date"
                required
                value={recNextDate}
                onChange={(e) => setRecNextDate(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2]"
              />
              <input
                type="text"
                inputMode="decimal"
                required
                value={formatCurrencyInput(recAmount)}
                onChange={(e) => setRecAmount(parseCurrencyInput(e.target.value))}
                placeholder="Nominal (Rp) *"
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
              />
              <select
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value)}
                className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold cursor-pointer"
            >
              Simpan Jadwal
            </button>
          </form>
        </Modal>
      )}

      {/* MODAL: SHARE CUSTOM PERIODIC REPORT LINK */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#131B2B]">
                  Buat Link Laporan Cash Flow (Tanpa Login)
                </h2>
                <p className="text-xs text-[#5B91A3]">
                  Tentukan periode laporan &amp; token kredensial untuk dibagikan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setErrMsg(null);
                const res = await createCashflowReportLinkAction({
                  title: repTitle,
                  date_from: repFrom,
                  date_to: repTo,
                  account_id: repAccId === "ALL" ? null : repAccId,
                  access_code: repAccessCode.trim() || null,
                  expires_days: Number(repExpiresDays) || 0,
                });
                setBusy(false);
                if (res.error || !res.link) {
                  setErrMsg(res.error || "Gagal membuat link laporan.");
                  return;
                }
                setReportLinks((prev) => [res.link!, ...prev]);
                setRepAccessCode("");
                notify("Link laporan & token kredensial dibuat.");
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">Judul Laporan *</label>
                <input
                  required
                  value={repTitle}
                  onChange={(e) => setRepTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Dari Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={repFrom}
                    onChange={(e) => setRepFrom(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sampai Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={repTo}
                    onChange={(e) => setRepTo(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Filter Akun</label>
                  <select
                    value={repAccId}
                    onChange={(e) => setRepAccId(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                  >
                    <option value="ALL">Semua Akun</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Masa Berlaku</label>
                  <select
                    value={repExpiresDays}
                    onChange={(e) => setRepExpiresDays(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                  >
                    <option value="7">7 Hari</option>
                    <option value="30">30 Hari</option>
                    <option value="90">90 Hari</option>
                    <option value="0">Tanpa Batas</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Token Kredensial Akses (kosongkan untuk buat otomatis)
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={repAccessCode}
                    onChange={(e) => setRepAccessCode(e.target.value)}
                    placeholder="cth. AUDIT2026 (min. 4 karakter)"
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#A6C8E2] font-mono uppercase"
                  />
                </div>
              </div>
              {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full h-9 rounded-xl bg-[#2F4A63] text-white font-semibold hover:bg-[#131B2B] cursor-pointer"
              >
                {busy ? "Membuat..." : "Buat Link & Token Laporan"}
              </button>
            </form>

            {reportLinks.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
                  Daftar Link Laporan ({reportLinks.length})
                </p>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {reportLinks.map((rl) => {
                    const url =
                      typeof window !== "undefined"
                        ? `${window.location.origin}/report/cash-flow/${rl.share_token}`
                        : `/report/cash-flow/${rl.share_token}`;
                    return (
                      <div
                        key={rl.id}
                        className="rounded-xl border border-[#A6C8E2]/70 bg-[#F4F8FB] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-[#131B2B] truncate">
                              {rl.title}
                            </p>
                            <p className="text-[11px] text-[#5B91A3]">
                              {formatDateShort(rl.date_from)} s/d{" "}
                              {formatDateShort(rl.date_to)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteCashflowReportLinkAction(rl.id).then(() =>
                                setReportLinks((p) => p.filter((x) => x.id !== rl.id))
                              )
                            }
                            className="p-1 text-slate-400 hover:text-[#8E1523] cursor-pointer"
                            title="Hapus link"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="px-2 py-0.5 rounded-lg bg-white border border-[#A6C8E2] font-mono text-[11px] font-bold text-[#2F4A63]">
                            Token: {rl.access_code}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(
                                `${rl.title}\nPeriode: ${rl.date_from} s/d ${rl.date_to}\nLink: ${url}\nToken Akses: ${rl.access_code}`
                              );
                              notify("Link & Token berhasil disalin.");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Salin Link + Token
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#131B2B] text-white text-xs font-semibold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#CFEAE0]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#131B2B]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
