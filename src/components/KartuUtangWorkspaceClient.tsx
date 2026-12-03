"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpDown,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  createDebtTransactionAction,
  createDebtVendorAction,
  deleteDebtTransactionAction,
  recordDebtPaymentAction,
  updateDebtTransactionAction,
} from "@/app/actions/kartu-utang";
import {
  AGING_BUCKET_LABELS,
  DEBT_DOCUMENT_TYPE_LABELS,
  DEBT_STATUS_LABELS,
  buildBranchAnalytics,
  computeDebtTransactionFields,
  formatDebtDocumentType,
  getAgingInfo,
} from "@/lib/kartu-utang/analytics";
import { formatCurrency } from "@/lib/format";
import {
  DEBT_CATEGORY_PRESETS,
  DEBT_DOCUMENT_TYPES,
  type DebtBranch,
  type DebtDocumentType,
  type DebtStatus,
  type DebtTaxType,
  type DebtTransaction,
  type DebtVendor,
} from "@/types/database";

type TabKey = "dashboard" | "transactions" | "vendors" | "due";

function formatThousandDots(raw: string): string {
  if (!raw) return "";
  const clean = raw.replace(/[^\d,]/g, "");
  const [intPart, decPart] = clean.split(",");
  const formattedInt = (intPart || "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

function parseThousandDots(input: string): string {
  const clean = input.replace(/[^\d,]/g, "");
  return clean.replace(",", ".");
}

type PaymentTerm = "CASH" | "30" | "45" | "60" | "CUSTOM";

function addDaysIso(isoDate: string, days: number): string {
  if (!isoDate) return "";
  const ts = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ts)) return "";
  return new Date(ts + days * 86400000).toISOString().slice(0, 10);
}

function getDueDateFromTerm(baseDate: string, term: PaymentTerm): string {
  if (!baseDate || term === "CUSTOM") return "";
  const days = term === "CASH" ? 0 : Number(term);
  return addDaysIso(baseDate, days);
}
type SortField =
  | "vendor_asc"
  | "vendor_desc"
  | "invoice_date_desc"
  | "due_date_asc"
  | "outstanding_desc"
  | "total_desc";

export function KartuUtangWorkspaceClient({
  branch,
  initialVendors,
  initialTransactions,
}: {
  branch: DebtBranch;
  initialVendors: DebtVendor[];
  initialTransactions: DebtTransaction[];
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [vendors, setVendors] = useState<DebtVendor[]>(initialVendors);
  const [transactions, setTransactions] =
    useState<DebtTransaction[]>(initialTransactions);
  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");

  // Search, Filter & Sort states
  const [searchVendor, setSearchVendor] = useState("");
  const [searchCategory, setSearchCategory] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedTax, setSelectedTax] = useState<"ALL" | DebtTaxType>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | DebtStatus>("ALL");
  const [sortBy, setSortBy] = useState<SortField>("vendor_asc");
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const activeFilterCount =
    (searchCategory.trim() ? 1 : 0) +
    (selectedCategory !== "ALL" ? 1 : 0) +
    (selectedTax !== "ALL" ? 1 : 0) +
    (selectedStatus !== "ALL" ? 1 : 0) +
    (sortBy !== "vendor_asc" ? 1 : 0);
  const hasAnyFilter = Boolean(searchVendor.trim()) || activeFilterCount > 0;

  function resetTxFilters() {
    setSearchVendor("");
    setSearchCategory("");
    setSelectedCategory("ALL");
    setSelectedTax("ALL");
    setSelectedStatus("ALL");
    setSortBy("vendor_asc");
  }

  // Import / Export states
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Modals
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [showTxModal, setShowTxModal] = useState(false);
  const [payingTx, setPayingTx] = useState<DebtTransaction | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);

  // Vendor form
  const [vName, setVName] = useState("");
  const [vCategory, setVCategory] = useState("Umum");
  const [vTaxType, setVTaxType] = useState<DebtTaxType>("PPN");
  const [vAddress, setVAddress] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vBankName, setVBankName] = useState("");
  const [vBankHolder, setVBankHolder] = useState("");
  const [vBankAccount, setVBankAccount] = useState("");
  const [vSaving, setVSaving] = useState(false);

  // Transaction form (create & edit)
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txVendorId, setTxVendorId] = useState("");
  const [txCategory, setTxCategory] = useState("");
  const [txDocType, setTxDocType] = useState<DebtDocumentType>("INVOICE");
  const [showCustomDocType, setShowCustomDocType] = useState(false);
  const [txTaxInvoiceNo, setTxTaxInvoiceNo] = useState("");
  const [txInvoiceNo, setTxInvoiceNo] = useState("");
  const [txInvoiceDate, setTxInvoiceDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [txInvoiceReceivedDate, setTxInvoiceReceivedDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [txPaymentTerm, setTxPaymentTerm] = useState<PaymentTerm>("30");
  const [txDueDate, setTxDueDate] = useState(() =>
    addDaysIso(new Date().toISOString().slice(0, 10), 30)
  );
  const [txProduct, setTxProduct] = useState("");
  const [txQty, setTxQty] = useState("1");
  const [txUnit, setTxUnit] = useState("");
  const [txUnitPrice, setTxUnitPrice] = useState("");
  const [txPpnRate, setTxPpnRate] = useState("11");
  const [txPphRate, setTxPphRate] = useState("0");
  const [txOtherFee, setTxOtherFee] = useState("0");
  const [txNotes, setTxNotes] = useState("");
  const [txSaving, setTxSaving] = useState(false);

  // Inline quick-add vendor inside transaction modal
  const [showInlineVendor, setShowInlineVendor] = useState(false);
  const [inlineVendorName, setInlineVendorName] = useState("");
  const [inlineVendorCategory, setInlineVendorCategory] = useState("Umum");
  const [inlineVendorTax, setInlineVendorTax] = useState<DebtTaxType>("PPN");
  const [inlineVendorSaving, setInlineVendorSaving] = useState(false);

  // Payment modal form
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  const vendorMap = useMemo(
    () => new Map(vendors.map((v) => [v.id, v])),
    [vendors]
  );

  const analytics = useMemo(
    () => buildBranchAnalytics(vendors, transactions),
    [vendors, transactions]
  );

  const txPreview = useMemo(
    () =>
      computeDebtTransactionFields({
        qty: txQty || 0,
        unit_price: txUnitPrice || 0,
        ppn_rate: txPpnRate || 0,
        pph_rate: txPphRate || 0,
        other_fee: txOtherFee || 0,
      }),
    [txQty, txUnitPrice, txPpnRate, txPphRate, txOtherFee]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    vendors.forEach((v) => set.add(v.category || "Umum"));
    transactions.forEach((t) => set.add(t.category || "Umum"));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [vendors, transactions]);

  const docTypeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const dt of DEBT_DOCUMENT_TYPES) {
      map.set(dt, DEBT_DOCUMENT_TYPE_LABELS[dt] ?? dt);
    }
    for (const t of transactions) {
      if (t.document_type && !map.has(t.document_type)) {
        map.set(t.document_type, t.document_type);
      }
    }
    return [...map.entries()];
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const vNeedle = searchVendor.trim().toLowerCase();
    const cNeedle = searchCategory.trim().toLowerCase();

    const list = transactions.filter((tx) => {
      const v = vendorMap.get(tx.vendor_id);
      const vNameStr = (v?.vendor_name ?? "").toLowerCase();
      const catStr = (tx.category || v?.category || "Umum").toLowerCase();

      if (vNeedle && !vNameStr.includes(vNeedle)) return false;
      if (cNeedle && !catStr.includes(cNeedle)) return false;
      if (
        selectedCategory !== "ALL" &&
        (tx.category || v?.category || "Umum") !== selectedCategory
      ) {
        return false;
      }
      if (selectedTax !== "ALL" && (v?.tax_type ?? "PPN") !== selectedTax) {
        return false;
      }
      if (selectedStatus !== "ALL" && tx.status !== selectedStatus) {
        return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const va = vendorMap.get(a.vendor_id)?.vendor_name ?? "";
      const vb = vendorMap.get(b.vendor_id)?.vendor_name ?? "";
      switch (sortBy) {
        case "vendor_asc":
          return va.localeCompare(vb) || (a.invoice_date ?? "").localeCompare(b.invoice_date ?? "");
        case "vendor_desc":
          return vb.localeCompare(va) || (a.invoice_date ?? "").localeCompare(b.invoice_date ?? "");
        case "invoice_date_desc":
          return (b.invoice_date ?? "").localeCompare(a.invoice_date ?? "");
        case "due_date_asc":
          return (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31");
        case "outstanding_desc":
          return Number(b.outstanding_balance) - Number(a.outstanding_balance);
        case "total_desc":
          return Number(b.total_amount) - Number(a.total_amount);
      }
    });
  }, [
    transactions,
    vendorMap,
    searchVendor,
    searchCategory,
    selectedCategory,
    selectedTax,
    selectedStatus,
    sortBy,
  ]);

  async function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportFeedback(null);
    setImportError(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/kartu-utang/${branch.id}/import`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setImportError(json.error || "Gagal mengimpor file Excel.");
      } else {
        setImportFeedback(
          `Berhasil mengimpor ${json.vendorsInserted} vendor & ${json.transactionsInserted} transaksi.`
        );
        router.refresh();
        window.location.reload();
      }
    } catch {
      setImportError("Terjadi kesalahan saat mengunggah file Excel.");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleCreateVendor(e: React.FormEvent) {
    e.preventDefault();
    if (!vName.trim() || vSaving) return;
    setVSaving(true);
    const res = await createDebtVendorAction({
      branchId: branch.id,
      vendor_name: vName,
      category: vCategory,
      tax_type: vTaxType,
      address: vAddress,
      phone: vPhone,
      bank_name: vBankName,
      bank_account_holder: vBankHolder,
      bank_account_number: vBankAccount,
    });
    setVSaving(false);
    if (res.vendor) {
      setVendors((prev) =>
        [...prev, res.vendor!].sort((a, b) =>
          a.vendor_name.localeCompare(b.vendor_name)
        )
      );
      setVName("");
      setVAddress("");
      setVPhone("");
      setVBankName("");
      setVBankHolder("");
      setVBankAccount("");
      setShowVendorModal(false);
    }
  }

  async function handleInlineCreateVendor() {
    if (!inlineVendorName.trim() || inlineVendorSaving) return;
    setInlineVendorSaving(true);
    const res = await createDebtVendorAction({
      branchId: branch.id,
      vendor_name: inlineVendorName,
      category: inlineVendorCategory,
      tax_type: inlineVendorTax,
    });
    setInlineVendorSaving(false);
    if (res.vendor) {
      setVendors((prev) =>
        [...prev, res.vendor!].sort((a, b) =>
          a.vendor_name.localeCompare(b.vendor_name)
        )
      );
      setTxVendorId(res.vendor.id);
      setTxCategory(res.vendor.category);
      setTxPpnRate(res.vendor.tax_type === "PPN" ? "11" : "0");
      setInlineVendorName("");
      setShowInlineVendor(false);
    }
  }

  function openCreateTransactionModal() {
    setEditingTxId(null);
    const first = vendors[0];
    setTxVendorId(first?.id ?? "");
    setTxCategory(first?.category ?? "Umum");
    setTxPpnRate(first?.tax_type === "PPN" ? "11" : "0");
    setTxDocType(
      first?.tax_type === "PPN" ? "INVOICE_FAKTUR_PAJAK" : "INVOICE"
    );
    setShowCustomDocType(false);
    setTxTaxInvoiceNo("");
    setTxInvoiceNo("");
    const today = new Date().toISOString().slice(0, 10);
    setTxInvoiceDate(today);
    setTxInvoiceReceivedDate(today);
    setTxPaymentTerm("30");
    setTxDueDate(addDaysIso(today, 30));
    setTxProduct("");
    setTxQty("1");
    setTxUnit("");
    setTxUnitPrice("");
    setTxPphRate("0");
    setTxOtherFee("0");
    setTxNotes("");
    setShowTxModal(true);
  }

  function openEditTransactionModal(tx: DebtTransaction) {
    setEditingTxId(tx.id);
    setTxVendorId(tx.vendor_id);
    setTxCategory(tx.category || "Umum");
    const doc = tx.document_type ?? "INVOICE";
    setTxDocType(doc);
    setShowCustomDocType(!DEBT_DOCUMENT_TYPES.includes(doc as (typeof DEBT_DOCUMENT_TYPES)[number]));
    setTxTaxInvoiceNo(tx.tax_invoice_no ?? "");
    setTxInvoiceNo(tx.invoice_no ?? "");
    setTxInvoiceDate(tx.invoice_date ?? "");
    setTxInvoiceReceivedDate(tx.invoice_received_date ?? tx.invoice_date ?? "");
    setTxPaymentTerm("CUSTOM");
    setTxDueDate(tx.due_date ?? "");
    setTxProduct(tx.product_name);
    setTxQty(String(Number(tx.qty ?? 1)));
    setTxUnit(tx.unit ?? "");
    setTxUnitPrice(String(Number(tx.unit_price ?? 0)));
    setTxPpnRate(String(Number(tx.ppn_rate ?? 0)));
    const amt = Number(tx.amount ?? 0);
    const pph = Number(tx.pph_amount ?? 0);
    const inferredPphRate =
      amt > 0 && pph > 0 ? Number(((pph / amt) * 100).toFixed(2)) : 0;
    setTxPphRate(String(inferredPphRate));
    setTxOtherFee(String(Number(tx.other_fee ?? 0)));
    setTxNotes(tx.notes ?? "");
    setShowTxModal(true);
  }

  async function handleCreateTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!txVendorId || !txProduct.trim() || txSaving) return;
    setTxSaving(true);
    const v = vendorMap.get(txVendorId);

    if (editingTxId) {
      const res = await updateDebtTransactionAction({
        branchId: branch.id,
        transactionId: editingTxId,
        vendor_id: txVendorId,
        category: txCategory.trim() || v?.category || "Umum",
        document_type: txDocType,
        tax_invoice_no: txTaxInvoiceNo,
        invoice_no: txInvoiceNo,
        invoice_date: txInvoiceDate,
        invoice_received_date: txInvoiceReceivedDate || undefined,
        due_date: txDueDate || undefined,
        product_name: txProduct,
        qty: txQty,
        unit: txUnit,
        unit_price: txUnitPrice || 0,
        ppn_rate: txPpnRate,
        pph_rate: txPphRate,
        other_fee: txOtherFee,
        notes: txNotes,
      });
      setTxSaving(false);
      if (res.transaction) {
        setTransactions((prev) =>
          prev.map((t) => (t.id === res.transaction!.id ? res.transaction! : t))
        );
        setEditingTxId(null);
        setShowTxModal(false);
      }
      return;
    }

    const res = await createDebtTransactionAction({
      branchId: branch.id,
      vendor_id: txVendorId,
      category: txCategory.trim() || v?.category || "Umum",
      document_type: txDocType,
      tax_invoice_no: txTaxInvoiceNo,
      invoice_no: txInvoiceNo,
      invoice_date: txInvoiceDate,
      invoice_received_date: txInvoiceReceivedDate || undefined,
      due_date: txDueDate || undefined,
      product_name: txProduct,
      qty: txQty,
      unit: txUnit,
      unit_price: txUnitPrice || 0,
      ppn_rate: txPpnRate,
      pph_rate: txPphRate,
      other_fee: txOtherFee,
      notes: txNotes,
    });
    setTxSaving(false);
    if (res.transaction) {
      setTransactions((prev) => [res.transaction!, ...prev]);
      setTxInvoiceNo("");
      setTxTaxInvoiceNo("");
      setTxProduct("");
      setTxUnitPrice("");
      setTxNotes("");
      setShowTxModal(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingTx || paySaving) return;
    setPaySaving(true);
    const res = await recordDebtPaymentAction({
      branchId: branch.id,
      transactionId: payingTx.id,
      amount: payAmount,
      payment_date: payDate,
      notes: payNotes,
    });
    setPaySaving(false);
    if (res.transaction) {
      setTransactions((prev) =>
        prev.map((t) => (t.id === res.transaction!.id ? res.transaction! : t))
      );
      setPayingTx(null);
      setPayAmount("");
      setPayNotes("");
    }
  }

  async function handleDeleteTx(txId: string) {
    if (!confirm("Hapus transaksi utang ini?")) return;
    const res = await deleteDebtTransactionAction(branch.id, txId);
    if (res.success) {
      setTransactions((prev) => prev.filter((t) => t.id !== txId));
    }
  }

  const maxTopVendor = Math.max(
    1,
    ...analytics.vendorSummaries.slice(0, 8).map((v) => v.outstanding_balance)
  );
  const maxMonthly = Math.max(
    1,
    ...analytics.monthlyTrend.flatMap((m) => [m.billed, m.paid])
  );

  const selectedVendor = selectedVendorId
    ? vendorMap.get(selectedVendorId) ?? null
    : null;
  const selectedVendorTxs = useMemo(
    () =>
      selectedVendorId
        ? transactions.filter((t) => t.vendor_id === selectedVendorId)
        : [],
    [selectedVendorId, transactions]
  );
  const selectedVendorAnalytics = useMemo(
    () =>
      selectedVendor
        ? buildBranchAnalytics([selectedVendor], selectedVendorTxs)
        : null,
    [selectedVendor, selectedVendorTxs]
  );

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/kartu-utang"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B91A3] hover:text-[#2F4A63] mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Semua Branch Kartu Utang
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[#131B2B] truncate">
            {branch.name}
          </h1>
          {branch.company_name && (
            <p className="text-sm text-slate-500">{branch.company_name}</p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => void handleImportExcel(e)}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {importing ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Upload className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{importing ? "Mengimpor..." : "Import Excel"}</span>
          </button>

          <a
            href={`/api/kartu-utang/${branch.id}/export?mode=dashboard`}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#5B91A3]/50 bg-[#CFEAE0]/70 text-[#131B2B] hover:bg-[#CFEAE0] text-xs font-semibold"
          >
            <Download className="w-4 h-4 shrink-0 text-[#2F4A63]" />
            <span className="truncate">Export Dashboard</span>
          </a>

          <a
            href={`/api/kartu-utang/${branch.id}/export?mode=full`}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#5B91A3] text-white hover:bg-[#2F4A63] text-xs font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span className="truncate">Export Seluruh Data</span>
          </a>

          <button
            type="button"
            onClick={() => setShowVendorModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#A6C8E2]/25 text-[#2F4A63] hover:bg-[#A6C8E2]/45 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Vendor</span>
          </button>

          <button
            type="button"
            onClick={openCreateTransactionModal}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2F4A63] text-white hover:bg-[#131B2B] text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Transaksi</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {importFeedback}
        </div>
      )}
      {importError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
          {importError}
        </div>
      )}

      {/* Sub-navigation Tabs (Desktop) */}
      <div className="hidden md:flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
        {(
          [
            { key: "dashboard", label: "Analitik", fullLabel: "Dashboard Analitik", icon: BarChart3 },
            {
              key: "transactions",
              label: `Transaksi (${transactions.length})`,
              fullLabel: `Semua Transaksi (${transactions.length})`,
              icon: FileSpreadsheet,
            },
            {
              key: "vendors",
              label: `Vendor (${vendors.length})`,
              fullLabel: `Rekap Vendor (${vendors.length})`,
              icon: Users,
            },
            {
              key: "due",
              label: `Jatuh Tempo (${analytics.kpi.unpaid_transactions})`,
              fullLabel: `Jatuh Tempo (${analytics.kpi.unpaid_transactions})`,
              icon: CalendarClock,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${active
                  ? "border-[#2F4A63] text-[#131B2B]"
                  : "border-transparent text-[#5B91A3] hover:text-[#2F4A63]"
                }`}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="sm:hidden">{tab.label}</span>
              <span className="hidden sm:inline">{tab.fullLabel}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD ANALITIK */}
      {activeTab === "dashboard" && (
        <div className="space-y-6">
          {/* KPI Cards (2-col compact on mobile) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3.5 sm:p-5">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#5B91A3] truncate">
                Total Tagihan
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#131B2B] mt-1 tabular-nums truncate">
                {formatCurrency(analytics.kpi.total_billed, { currency: branch.currency })}
              </p>
              <p className="text-[11px] sm:text-xs text-[#2F4A63]/70 mt-1">
                {analytics.kpi.total_transactions} transaksi
              </p>
            </div>

            <div className="bg-white border border-[#B7D894] rounded-2xl p-3.5 sm:p-5 bg-[#CFEAE0]/20">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#2F4A63] truncate">
                Sudah Dibayar
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#2F4A63] mt-1 tabular-nums truncate">
                {formatCurrency(analytics.kpi.total_paid, { currency: branch.currency })}
              </p>
              <p className="text-[11px] sm:text-xs text-[#5B91A3] mt-1">
                {analytics.kpi.total_billed > 0
                  ? `${((analytics.kpi.total_paid / analytics.kpi.total_billed) * 100).toFixed(1)}% terbayar`
                  : "0% terbayar"}
              </p>
            </div>

            <div className="bg-white border border-[#619DC6]/60 rounded-2xl p-3.5 sm:p-5 bg-[#A6C8E2]/15">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#2F4A63] truncate">
                Sisa Saldo Aktif
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#131B2B] mt-1 tabular-nums truncate">
                {formatCurrency(analytics.kpi.total_outstanding, { currency: branch.currency })}
              </p>
              <p className="text-[11px] sm:text-xs text-[#5B91A3] mt-1">
                {analytics.kpi.active_vendors} vendor aktif
              </p>
            </div>

            <div className="bg-white border border-[#8E1523]/30 rounded-2xl p-3.5 sm:p-5 bg-[#8E1523]/5">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#8E1523] truncate">
                Jatuh Tempo
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#8E1523] mt-1 tabular-nums truncate">
                {formatCurrency(analytics.kpi.total_overdue, { currency: branch.currency })}
              </p>
              <p className="text-[11px] sm:text-xs text-[#8E1523]/80 mt-1">
                {analytics.kpi.overdue_ratio.toFixed(1)}% dari sisa
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Aging Utang Chart */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-4">
                Analisa Umur Utang (Aging Breakdown)
              </h3>
              <div className="space-y-3">
                {(
                  ["NOT_DUE", "0_30", "31_60", "61_90", "OVER_90"] as const
                ).map((bucket) => {
                  const item = analytics.aging[bucket];
                  const pct =
                    analytics.kpi.total_outstanding > 0
                      ? (item.amount / analytics.kpi.total_outstanding) * 100
                      : 0;
                  const barColor =
                    bucket === "OVER_90"
                      ? "bg-[#8E1523]"
                      : bucket === "61_90"
                        ? "bg-[#2F4A63]"
                        : bucket === "31_60"
                          ? "bg-[#5B91A3]"
                          : bucket === "0_30"
                            ? "bg-[#619DC6]"
                            : "bg-[#B7D894]";
                  return (
                    <div key={bucket} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          {AGING_BUCKET_LABELS[bucket]} ({item.count} inv)
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatCurrency(item.amount, { currency: branch.currency })} (
                          {pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Vendors Chart */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-4">
                Top Vendor — Sisa Saldo Utang Terbesar
              </h3>
              {analytics.vendorSummaries.filter((v) => v.outstanding_balance > 0)
                .length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  Belum ada sisa utang aktif.
                </p>
              ) : (
                <div className="space-y-3">
                  {analytics.vendorSummaries
                    .filter((v) => v.outstanding_balance > 0)
                    .slice(0, 8)
                    .map((v) => {
                      const pct = (v.outstanding_balance / maxTopVendor) * 100;
                      return (
                        <div key={v.vendor_id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedVendorId(v.vendor_id)}
                              className="font-semibold text-slate-700 hover:text-blue-900 truncate text-left cursor-pointer"
                            >
                              {v.vendor_name}
                            </button>
                            <span className="font-bold text-slate-900 tabular-nums shrink-0">
                              {formatCurrency(
                                v.outstanding_balance,
                                { currency: branch.currency }
                              )}
                            </span>
                          </div>
                          <div className="h-2 bg-[#A6C8E2]/25 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#2F4A63] rounded-full"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Monthly Trend Chart */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Tren Bulanan: Tagihan vs Pembayaran
                </h3>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-[#2F4A63]">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#2F4A63] inline-block" />
                    Tagihan
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#5B91A3]">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#5B91A3] inline-block" />
                    Bayar
                  </span>
                </div>
              </div>
              {analytics.monthlyTrend.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  Belum ada data transaksi bertanggal.
                </p>
              ) : (
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-44 pt-4">
                  {analytics.monthlyTrend.map((m) => {
                    const hBilled = Math.max(4, (m.billed / maxMonthly) * 100);
                    const hPaid = Math.max(4, (m.paid / maxMonthly) * 100);
                    return (
                      <div
                        key={m.month}
                        className="flex flex-col items-center gap-1.5 h-full justify-end"
                        title={`${m.month}\nTagihan: ${formatCurrency(m.billed, { currency: branch.currency })}\nBayar: ${formatCurrency(m.paid, { currency: branch.currency })}`}
                      >
                        <div className="flex items-end gap-0.5 w-full justify-center flex-1">
                          <div
                            className="w-2.5 bg-[#2F4A63] rounded-t-xs"
                            style={{ height: `${hBilled}%` }}
                          />
                          <div
                            className="w-2.5 bg-[#5B91A3] rounded-t-xs"
                            style={{ height: `${hPaid}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-slate-500 rotate-0">
                          {m.month.slice(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Category & Tax Breakdown */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-4">
                Komposisi per Kategori & Pajak
              </h3>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3">
                  <p className="text-[11px] font-semibold text-blue-800 uppercase">
                    PPN ({analytics.taxBreakdown.PPN.count} inv)
                  </p>
                  <p className="text-sm font-bold text-blue-950 tabular-nums mt-0.5">
                    {formatCurrency(
                      analytics.taxBreakdown.PPN.outstanding,
                      { currency: branch.currency }
                    )}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-slate-600 uppercase">
                    Non-PPN ({analytics.taxBreakdown.NON_PPN.count} inv)
                  </p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(
                      analytics.taxBreakdown.NON_PPN.outstanding,
                      { currency: branch.currency }
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {analytics.categorySummaries.map((cat) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                  >
                    <span className="font-semibold text-slate-700">
                      {cat.category} ({cat.invoice_count})
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatCurrency(cat.outstanding_balance, { currency: branch.currency })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SEMUA TRANSAKSI (SEARCH BY VENDOR, SEARCH BY KATEGORI, SORTING BY VENDOR) */}
      {activeTab === "transactions" && (
        <div className="space-y-4">
          {/* Filter & Search Toolbar */}
          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3 sm:p-4 space-y-2.5">
            {/* Row 1: Search Vendor + Mobile Filter Toggle + Desktop Search Category */}
            <div className="flex items-center gap-2 md:grid md:grid-cols-12 md:gap-3">
              <div className="relative flex-1 md:col-span-6">
                <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchVendor}
                  onChange={(e) => setSearchVendor(e.target.value)}
                  placeholder="Search by Vendor..."
                  className="w-full h-9 pl-9 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] placeholder:text-slate-400 focus:outline-none focus:border-[#2F4A63]"
                />
                {searchVendor && (
                  <button
                    type="button"
                    onClick={() => setSearchVendor("")}
                    aria-label="Hapus pencarian vendor"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#131B2B]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowMobileFilters((prev) => !prev)}
                className={`md:hidden inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold shrink-0 transition-colors cursor-pointer ${showMobileFilters || activeFilterCount > 0
                    ? "border-[#2F4A63] bg-[#2F4A63] text-white"
                    : "border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63]"
                  }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-white text-[#2F4A63]">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <div className="hidden md:block md:col-span-6 relative">
                <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchCategory}
                  onChange={(e) => setSearchCategory(e.target.value)}
                  placeholder="Search by Kategori..."
                  className="w-full h-9 pl-9 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] placeholder:text-slate-400 focus:outline-none focus:border-[#2F4A63]"
                />
                {searchCategory && (
                  <button
                    type="button"
                    onClick={() => setSearchCategory("")}
                    aria-label="Hapus pencarian kategori"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#131B2B]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Dropdowns & Sort */}
            <div
              className={`${showMobileFilters ? "grid" : "hidden"
                } md:grid grid-cols-2 md:grid-cols-12 gap-2 md:gap-3 pt-1 md:pt-0`}
            >
              <div className="col-span-2 md:hidden relative">
                <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchCategory}
                  onChange={(e) => setSearchCategory(e.target.value)}
                  placeholder="Search by Kategori..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] placeholder:text-slate-400 focus:outline-none focus:border-[#2F4A63]"
                />
              </div>

              <div className="relative col-span-1 md:col-span-3">
                <Filter className="w-3.5 h-3.5 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full h-9 appearance-none pl-8 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="ALL">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative col-span-1 md:col-span-2">
                <select
                  value={selectedTax}
                  onChange={(e) =>
                    setSelectedTax(e.target.value as "ALL" | DebtTaxType)
                  }
                  className="w-full h-9 appearance-none pl-3 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="ALL">Semua Pajak</option>
                  <option value="PPN">PPN</option>
                  <option value="NON_PPN">Non-PPN</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative col-span-1 md:col-span-3">
                <select
                  value={selectedStatus}
                  onChange={(e) =>
                    setSelectedStatus(e.target.value as "ALL" | DebtStatus)
                  }
                  className="w-full h-9 appearance-none pl-3 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="UNPAID">Belum Lunas</option>
                  <option value="PARTIAL">Sebagian</option>
                  <option value="OVERDUE">Jatuh Tempo</option>
                  <option value="PAID">Lunas</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div
                className={`relative col-span-1 ${hasAnyFilter ? "md:col-span-3" : "md:col-span-4"
                  }`}
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortField)}
                  className="w-full h-9 appearance-none pl-8 pr-8 rounded-xl border border-[#A6C8E2] text-xs bg-white font-semibold text-[#2F4A63] focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="vendor_asc">Sort Vendor (A–Z)</option>
                  <option value="vendor_desc">Sort Vendor (Z–A)</option>
                  <option value="invoice_date_desc">Tgl Invoice Terbaru</option>
                  <option value="due_date_asc">Jatuh Tempo Terdekat</option>
                  <option value="outstanding_desc">Sisa Saldo Terbesar</option>
                  <option value="total_desc">Total Tagihan Terbesar</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetTxFilters}
                  className="col-span-2 md:col-span-1 h-9 inline-flex items-center justify-center gap-1 px-2.5 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] hover:bg-[#A6C8E2]/25 text-xs font-semibold cursor-pointer"
                  title="Reset Filter"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="md:hidden">Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Card List (Transactions - 2 Columns) */}
          <div className="md:hidden grid grid-cols-2 gap-2.5">
            {filteredTransactions.length === 0 ? (
              <div className="col-span-2 bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-400">
                Tidak ada transaksi yang sesuai filter.
              </div>
            ) : (
              filteredTransactions.slice(0, 100).map((tx) => {
                const v = vendorMap.get(tx.vendor_id);
                const statusBadge =
                  tx.status === "PAID"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : tx.status === "OVERDUE"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : tx.status === "PARTIAL"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-100 text-slate-700 border-slate-200";
                return (
                  <div
                    key={tx.id}
                    className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded-full text-[9px] font-semibold border ${statusBadge}`}
                      >
                        {DEBT_STATUS_LABELS[tx.status]}
                      </span>

                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedVendorId(tx.vendor_id)}
                          className="text-xs font-bold text-slate-900 hover:text-[#2F4A63] text-left line-clamp-2 leading-snug w-full"
                        >
                          {v?.vendor_name ?? "-"}
                        </button>
                        <p className="text-[10px] text-slate-500 truncate mt-0.5 font-mono">
                          {tx.invoice_no || "-"}
                        </p>
                      </div>

                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-snug">
                        {tx.product_name}
                      </p>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="min-w-0">
                        <span className="text-[9px] uppercase tracking-wider text-slate-400 block">
                          Saldo Utang
                        </span>
                        <span className="text-xs font-bold text-slate-900 tabular-nums block truncate">
                          {formatCurrency(Number(tx.outstanding_balance), {
                            currency: branch.currency,
                          })}
                        </span>
                        <span className="text-[10px] text-slate-400 tabular-nums block truncate">
                          Total:{" "}
                          {formatCurrency(Number(tx.total_amount), {
                            currency: branch.currency,
                          })}
                        </span>
                        <span className="text-[10px] text-slate-500 block truncate">
                          Tempo: {tx.due_date || "-"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        {Number(tx.outstanding_balance) > 0.01 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingTx(tx);
                              setPayAmount(tx.outstanding_balance);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Bayar
                          </button>
                        ) : (
                          <span />
                        )}
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openEditTransactionModal(tx)}
                            className="p-1 rounded-lg text-slate-500 hover:text-[#2F4A63] hover:bg-[#A6C8E2]/30 cursor-pointer"
                            title="Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTx(tx.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Transactions Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-3 py-3">Kategori</th>
                    <th className="px-3 py-3">No. Invoice</th>
                    <th className="px-3 py-3">Tgl Invoice</th>
                    <th className="px-3 py-3">Jatuh Tempo</th>
                    <th className="px-3 py-3">Produk / Jasa</th>
                    <th className="px-3 py-3 text-right">Total Tagihan</th>
                    <th className="px-3 py-3 text-right">Dibayar</th>
                    <th className="px-3 py-3 text-right">Saldo Utang</th>
                    <th className="px-3 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={11}
                        className="px-4 py-10 text-center text-slate-400"
                      >
                        Tidak ada transaksi yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.slice(0, 300).map((tx) => {
                      const v = vendorMap.get(tx.vendor_id);
                      const statusBadge =
                        tx.status === "PAID"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : tx.status === "OVERDUE"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : tx.status === "PARTIAL"
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-slate-100 text-slate-700 border-slate-200";
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            <button
                              type="button"
                              onClick={() => setSelectedVendorId(tx.vendor_id)}
                              className="hover:text-blue-900 text-left cursor-pointer"
                            >
                              {v?.vendor_name ?? "-"}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {tx.category || v?.category || "Umum"}
                          </td>
                          <td className="px-3 py-3 font-mono text-slate-700">
                            {tx.invoice_no || "-"}
                          </td>
                          <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                            {tx.invoice_date || "-"}
                          </td>
                          <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                            {tx.due_date || "-"}
                          </td>
                          <td className="px-3 py-3 text-slate-800 max-w-[220px] truncate">
                            {tx.product_name}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                            {formatCurrency(
                              Number(tx.total_amount),
                              { currency: branch.currency }
                            )}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-emerald-700">
                            {formatCurrency(
                              Number(tx.payment_amount),
                              { currency: branch.currency }
                            )}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums font-bold text-slate-900">
                            {formatCurrency(
                              Number(tx.outstanding_balance),
                              { currency: branch.currency }
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge}`}
                            >
                              {DEBT_STATUS_LABELS[tx.status]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {Number(tx.outstanding_balance) > 0.01 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingTx(tx);
                                    setPayAmount(tx.outstanding_balance);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#A6C8E2]/30 text-[#2F4A63] hover:bg-[#A6C8E2]/50 font-semibold cursor-pointer"
                                >
                                  Bayar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditTransactionModal(tx)}
                                className="p-1 rounded-lg text-slate-500 hover:text-[#2F4A63] hover:bg-[#A6C8E2]/30 cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteTx(tx.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {filteredTransactions.length > 300 && (
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
                Menampilkan 300 dari {filteredTransactions.length} transaksi.
                Gunakan filter atau Export Excel untuk melihat seluruh data.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REKAP VENDOR */}
      {activeTab === "vendors" && (
        <>
          <div className="md:hidden grid grid-cols-2 gap-2.5">
            {analytics.vendorSummaries.map((v) => (
              <div
                key={v.vendor_id}
                className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1">
                    <p className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                      {v.vendor_name}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[10px] text-slate-500 truncate">
                      {v.category}
                    </p>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-slate-100 text-slate-700 shrink-0">
                      {v.tax_type === "NON_PPN" ? "Non-PPN" : "PPN"}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                  <div>
                    <span className="text-[10px] text-slate-400 block">
                      Sisa Saldo ({v.invoice_count} inv)
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums block truncate">
                      {formatCurrency(v.outstanding_balance, {
                        currency: branch.currency,
                      })}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedVendorId(v.vendor_id)}
                  className="w-full py-1.5 px-2 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] hover:bg-[#A6C8E2]/50 text-[11px] font-semibold cursor-pointer"
                >
                  Lihat Detail
                </button>
              </div>
            ))}
          </div>

          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="px-4 py-3">Nama Vendor</th>
                    <th className="px-3 py-3">Kategori</th>
                    <th className="px-3 py-3 text-center">Pajak</th>
                    <th className="px-3 py-3 text-center">Invoice</th>
                    <th className="px-3 py-3 text-right">Total Tagihan</th>
                    <th className="px-3 py-3 text-right">Sudah Dibayar</th>
                    <th className="px-3 py-3 text-right">Sisa Saldo Utang</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.vendorSummaries.map((v) => (
                    <tr key={v.vendor_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {v.vendor_name}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{v.category}</td>
                      <td className="px-3 py-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                          {v.tax_type === "NON_PPN" ? "Non-PPN" : "PPN"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums">
                        {v.invoice_count}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatCurrency(v.total_amount, { currency: branch.currency })}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-emerald-700">
                        {formatCurrency(v.paid_amount, { currency: branch.currency })}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-bold text-slate-900">
                        {formatCurrency(v.outstanding_balance, { currency: branch.currency })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedVendorId(v.vendor_id)}
                          className="px-2.5 py-1 rounded-lg bg-[#A6C8E2]/30 text-[#2F4A63] hover:bg-[#A6C8E2]/50 font-semibold cursor-pointer"
                        >
                          Lihat Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 4: JATUH TEMPO */}
      {activeTab === "due" && (
        <>
          <div className="md:hidden space-y-3">
            {transactions
              .filter((t) => Number(t.outstanding_balance) > 0.01)
              .sort((a, b) =>
                (a.due_date || "9999-12-31").localeCompare(
                  b.due_date || "9999-12-31"
                )
              )
              .map((tx) => {
                const v = vendorMap.get(tx.vendor_id);
                const { daysOverdue, bucket } = getAgingInfo(
                  tx.due_date,
                  tx.invoice_date,
                  tx.outstanding_balance
                );
                return (
                  <div
                    key={tx.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {v?.vendor_name ?? "-"}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {tx.invoice_no || "-"} • JT: {tx.due_date || "-"}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${daysOverdue > 90
                            ? "bg-red-100 text-red-700"
                            : daysOverdue > 0
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                      >
                        {daysOverdue > 0
                          ? `${daysOverdue} hr (${AGING_BUCKET_LABELS[bucket]})`
                          : "Belum JT"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">
                          Harus Dibayar
                        </span>
                        <span className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(Number(tx.outstanding_balance), {
                            currency: branch.currency,
                          })}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPayingTx(tx);
                          setPayAmount(tx.outstanding_balance);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Bayar
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-3 py-3">No. Invoice</th>
                    <th className="px-3 py-3">Jatuh Tempo</th>
                    <th className="px-3 py-3 text-center">Umur</th>
                    <th className="px-3 py-3 text-right">Sisa Harus Dibayar</th>
                    <th className="px-3 py-3">Rekening Pembayaran</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions
                    .filter((t) => Number(t.outstanding_balance) > 0.01)
                    .sort((a, b) =>
                      (a.due_date || "9999-12-31").localeCompare(
                        b.due_date || "9999-12-31"
                      )
                    )
                    .map((tx) => {
                      const v = vendorMap.get(tx.vendor_id);
                      const { daysOverdue, bucket } = getAgingInfo(
                        tx.due_date,
                        tx.invoice_date,
                        tx.outstanding_balance
                      );
                      const bankInfo = [
                        v?.bank_name,
                        v?.bank_account_holder,
                        v?.bank_account_number,
                      ]
                        .filter(Boolean)
                        .join(" • ");
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {v?.vendor_name ?? "-"}
                          </td>
                          <td className="px-3 py-3 font-mono text-slate-700">
                            {tx.invoice_no || "-"}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {tx.due_date || "-"}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${daysOverdue > 90
                                  ? "bg-red-100 text-red-700"
                                  : daysOverdue > 0
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                            >
                              {daysOverdue > 0
                                ? `${daysOverdue} hr (${AGING_BUCKET_LABELS[bucket]})`
                                : "Belum JT"}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums font-bold text-slate-900">
                            {formatCurrency(
                              Number(tx.outstanding_balance),
                              { currency: branch.currency }
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {bankInfo || tx.notes || "-"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setPayingTx(tx);
                                setPayAmount(tx.outstanding_balance);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white hover:bg-[#131B2B] font-semibold cursor-pointer"
                            >
                              <Wallet className="w-3 h-3" />
                              Bayar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL: TAMBAH VENDOR */}
      {showVendorModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Tambah Vendor Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowVendorModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateVendor} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Vendor / PT *
                </label>
                <input
                  required
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  placeholder="cth. PT SAMATOR GAS INDUSTRI"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <input
                    value={vCategory}
                    onChange={(e) => setVCategory(e.target.value)}
                    placeholder="cth. Gas & Cryogenic"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipe Pajak
                  </label>
                  <select
                    value={vTaxType}
                    onChange={(e) => setVTaxType(e.target.value as DebtTaxType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="PPN">PPN (11%)</option>
                    <option value="NON_PPN">Non-PPN</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat
                </label>
                <input
                  value={vAddress}
                  onChange={(e) => setVAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Telepon
                  </label>
                  <input
                    value={vPhone}
                    onChange={(e) => setVPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Bank
                  </label>
                  <input
                    value={vBankName}
                    onChange={(e) => setVBankName(e.target.value)}
                    placeholder="cth. BANK BCA"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Atas Nama Rekening (A/N)
                  </label>
                  <input
                    value={vBankHolder}
                    onChange={(e) => setVBankHolder(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Rekening (A/C)
                  </label>
                  <input
                    value={vBankAccount}
                    onChange={(e) => setVBankAccount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowVendorModal(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={vSaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {vSaving ? "Menyimpan..." : "Simpan Vendor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CATAT TRANSAKSI */}
      {showTxModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTxId ? "Edit Transaksi Utang" : "Catat Transaksi Utang"}
              </h2>
              <button
                type="button"
                onClick={() => setShowTxModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTransaction} className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Vendor *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInlineVendor((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    {showInlineVendor ? "Tutup" : "Tambah Vendor Baru"}
                  </button>
                </div>

                {showInlineVendor && (
                  <div className="mb-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                    <p className="text-[11px] font-bold text-blue-900">
                      Tambah Vendor Cepat
                    </p>
                    <input
                      type="text"
                      value={inlineVendorName}
                      onChange={(e) => setInlineVendorName(e.target.value)}
                      placeholder="Nama Vendor / PT *"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={inlineVendorCategory}
                        onChange={(e) => setInlineVendorCategory(e.target.value)}
                        placeholder="Kategori"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs"
                      />
                      <select
                        value={inlineVendorTax}
                        onChange={(e) =>
                          setInlineVendorTax(e.target.value as DebtTaxType)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs"
                      >
                        <option value="PPN">PPN (11%)</option>
                        <option value="NON_PPN">Non-PPN</option>
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowInlineVendor(false)}
                        className="px-2.5 py-1 rounded-lg text-xs text-slate-600 hover:bg-white/70 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={inlineVendorSaving || !inlineVendorName.trim()}
                        onClick={() => void handleInlineCreateVendor()}
                        className="px-3 py-1 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      >
                        {inlineVendorSaving ? "Menyimpan..." : "Simpan & Pilih"}
                      </button>
                    </div>
                  </div>
                )}

                <select
                  required
                  value={txVendorId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTxVendorId(id);
                    const v = vendorMap.get(id);
                    if (v) {
                      setTxCategory(v.category);
                      setTxPpnRate(v.tax_type === "PPN" ? "11" : "0");
                      setTxDocType(
                        v.tax_type === "PPN" ? "INVOICE_FAKTUR_PAJAK" : "INVOICE"
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">-- Pilih Vendor --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vendor_name} ({v.tax_type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori Biaya
                  </label>
                  <input
                    list="debt-category-presets"
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    placeholder="cth. Gas & Cryogenic"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <datalist id="debt-category-presets">
                    {DEBT_CATEGORY_PRESETS.map((preset) => (
                      <option key={preset} value={preset} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Jenis Dokumen
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCustomDocType((prev) => {
                          const next = !prev;
                          if (next) setTxDocType("");
                          else setTxDocType("INVOICE");
                          return next;
                        });
                      }}
                      className="text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                    >
                      {showCustomDocType ? "Pilih Default" : "+ Custom"}
                    </button>
                  </div>
                  {showCustomDocType ? (
                    <input
                      type="text"
                      value={txDocType}
                      onChange={(e) => setTxDocType(e.target.value)}
                      placeholder="cth. Surat Jalan / Berita Acara"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  ) : (
                    <select
                      value={txDocType}
                      onChange={(e) => {
                        if (e.target.value === "__CUSTOM__") {
                          setShowCustomDocType(true);
                          setTxDocType("");
                        } else {
                          setTxDocType(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {docTypeOptions.map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Tambah Jenis Dokumen...</option>
                    </select>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Invoice / Dokumen
                  </label>
                  <input
                    value={txInvoiceNo}
                    onChange={(e) => setTxInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Faktur Pajak (Opsional)
                  </label>
                  <input
                    value={txTaxInvoiceNo}
                    onChange={(e) => setTxTaxInvoiceNo(e.target.value)}
                    placeholder="cth. 010.000-26.00000001"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tgl Invoice
                  </label>
                  <input
                    type="date"
                    value={txInvoiceDate}
                    onChange={(e) => setTxInvoiceDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tgl Terima Invoice (Acuan)
                  </label>
                  <input
                    type="date"
                    value={txInvoiceReceivedDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTxInvoiceReceivedDate(val);
                      if (txPaymentTerm !== "CUSTOM") {
                        setTxDueDate(getDueDateFromTerm(val, txPaymentTerm));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Term Pembayaran (TOP)
                  </label>
                  <select
                    value={txPaymentTerm}
                    onChange={(e) => {
                      const term = e.target.value as PaymentTerm;
                      setTxPaymentTerm(term);
                      if (term !== "CUSTOM") {
                        const base = txInvoiceReceivedDate || txInvoiceDate;
                        setTxDueDate(getDueDateFromTerm(base, term));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="CASH">Cash (H+0)</option>
                    <option value="30">30 Hari (H+30)</option>
                    <option value="45">45 Hari (H+45)</option>
                    <option value="60">60 Hari (H+60)</option>
                    <option value="CUSTOM">Pilih Manual</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jatuh Tempo (Otomatis)
                  </label>
                  <input
                    type="date"
                    value={txDueDate}
                    onChange={(e) => {
                      setTxDueDate(e.target.value);
                      setTxPaymentTerm("CUSTOM");
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Produk / Jasa *
                </label>
                <input
                  required
                  value={txProduct}
                  onChange={(e) => setTxProduct(e.target.value)}
                  placeholder="cth. LIQUID N2 / Jasa Sewa"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={txQty}
                    onChange={(e) => setTxQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Satuan
                  </label>
                  <input
                    value={txUnit}
                    onChange={(e) => setTxUnit(e.target.value)}
                    placeholder="tbg / kg"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unit Price *
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={formatThousandDots(txUnitPrice.replace(".", ","))}
                    onChange={(e) => setTxUnitPrice(parseThousandDots(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PPN (%)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={txPpnRate}
                    onChange={(e) => setTxPpnRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Potongan PPh (%)
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="0"
                    value={txPphRate}
                    onChange={(e) => setTxPphRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Biaya Lain
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={formatThousandDots(txOtherFee.replace(".", ","))}
                    onChange={(e) => setTxOtherFee(parseThousandDots(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Keterangan
                </label>
                <input
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* Live Calculation Preview */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal (Qty × Unit Price)</span>
                  <span className="tabular-nums font-medium">
                    {formatCurrency(Number(txPreview.amount), {
                      currency: branch.currency,
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>+ PPN ({txPpnRate || 0}%)</span>
                  <span className="tabular-nums font-medium">
                    {formatCurrency(Number(txPreview.ppn_amount), {
                      currency: branch.currency,
                    })}
                  </span>
                </div>
                {Number(txPreview.pph_amount) > 0 && (
                  <div className="flex items-center justify-between text-red-600">
                    <span>- Potongan PPh ({txPphRate || 0}%)</span>
                    <span className="tabular-nums font-medium">
                      -{formatCurrency(Number(txPreview.pph_amount), {
                        currency: branch.currency,
                      })}
                    </span>
                  </div>
                )}
                {Number(txOtherFee || 0) > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>+ Biaya Lain</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrency(Number(txOtherFee || 0), {
                        currency: branch.currency,
                      })}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-blue-900">
                  <span>Total Tagihan</span>
                  <span className="tabular-nums">
                    {formatCurrency(Number(txPreview.total_amount), {
                      currency: branch.currency,
                    })}
                  </span>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowTxModal(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={txSaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {txSaving
                    ? "Menyimpan..."
                    : editingTxId
                      ? "Simpan Perubahan"
                      : "Simpan Transaksi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CATAT PEMBAYARAN */}
      {payingTx && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Catat Pembayaran Utang
              </h2>
              <button
                type="button"
                onClick={() => setPayingTx(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Invoice <strong>{payingTx.invoice_no || payingTx.product_name}</strong>{" "}
              — Sisa saldo:{" "}
              <strong>
                {formatCurrency(
                  Number(payingTx.outstanding_balance),
                  { currency: branch.currency }
                )}
              </strong>
            </p>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Bayar *
                </label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={formatThousandDots(payAmount.replace(".", ","))}
                  onChange={(e) => setPayAmount(parseThousandDots(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Bayar *
                </label>
                <input
                  required
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Pembayaran
                </label>
                <input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="cth. Transfer BCA"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setPayingTx(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={paySaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {paySaving ? "Menyimpan..." : "Simpan Pembayaran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DRILL-DOWN KARTU UTANG VENDOR (MINI-DASHBOARD + DETAIL TRANSAKSI) */}
      {selectedVendor && selectedVendorAnalytics && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-5xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5">
            {/* Vendor Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900 truncate">
                    {selectedVendor.vendor_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedVendor.category} •{" "}
                    {selectedVendor.tax_type === "NON_PPN" ? "Non-PPN" : "PPN"}
                    {selectedVendor.address ? ` • ${selectedVendor.address}` : ""}
                    {selectedVendor.phone ? ` • ${selectedVendor.phone}` : ""}
                  </p>
                  {(selectedVendor.bank_name ||
                    selectedVendor.bank_account_number) && (
                      <p className="text-xs text-blue-900 font-medium mt-1">
                        Rekening:{" "}
                        {[
                          selectedVendor.bank_name,
                          selectedVendor.bank_account_holder
                            ? `A/N ${selectedVendor.bank_account_holder}`
                            : null,
                          selectedVendor.bank_account_number
                            ? `A/C ${selectedVendor.bank_account_number}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVendorId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mini-Dashboard KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Total Tagihan
                </p>
                <p className="text-sm sm:text-base font-bold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(selectedVendorAnalytics.kpi.total_billed, {
                    currency: branch.currency,
                  })}
                </p>
                <p className="text-[11px] text-slate-500">
                  {selectedVendorAnalytics.kpi.total_transactions} transaksi
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Sudah Dibayar
                </p>
                <p className="text-sm sm:text-base font-bold text-emerald-700 tabular-nums mt-0.5">
                  {formatCurrency(selectedVendorAnalytics.kpi.total_paid, {
                    currency: branch.currency,
                  })}
                </p>
                <p className="text-[11px] text-slate-500">
                  {selectedVendorAnalytics.kpi.total_billed > 0
                    ? `${((selectedVendorAnalytics.kpi.total_paid / selectedVendorAnalytics.kpi.total_billed) * 100).toFixed(1)}% terbayar`
                    : "0% terbayar"}
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-900">
                  Sisa Saldo Utang
                </p>
                <p className="text-sm sm:text-base font-bold text-blue-900 tabular-nums mt-0.5">
                  {formatCurrency(
                    selectedVendorAnalytics.kpi.total_outstanding,
                    { currency: branch.currency }
                  )}
                </p>
                <p className="text-[11px] text-blue-800">
                  {selectedVendorAnalytics.kpi.unpaid_transactions} belum lunas
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/40 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-red-700">
                  Jatuh Tempo
                </p>
                <p className="text-sm sm:text-base font-bold text-red-700 tabular-nums mt-0.5">
                  {formatCurrency(selectedVendorAnalytics.kpi.total_overdue, {
                    currency: branch.currency,
                  })}
                </p>
                <p className="text-[11px] text-red-600">
                  {selectedVendorAnalytics.kpi.overdue_ratio.toFixed(1)}% dari sisa
                </p>
              </div>
            </div>

            {/* Mini Aging Breakdown */}
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Aging Utang Vendor
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  ["NOT_DUE", "0_30", "31_60", "61_90", "OVER_90"] as const
                ).map((bucket) => {
                  const item = selectedVendorAnalytics.aging[bucket];
                  return (
                    <div
                      key={bucket}
                      className={`rounded-lg p-2 border text-xs ${bucket === "OVER_90" && item.amount > 0
                          ? "bg-red-50 border-red-200"
                          : "bg-slate-50 border-slate-200"
                        }`}
                    >
                      <span className="text-[10px] text-slate-500 block">
                        {AGING_BUCKET_LABELS[bucket]} ({item.count})
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatCurrency(item.amount, {
                          currency: branch.currency,
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mobile Transaction Cards */}
            <div className="md:hidden space-y-2.5">
              {selectedVendorTxs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Belum ada transaksi untuk vendor ini.
                </p>
              ) : (
                selectedVendorTxs.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-semibold text-slate-900">
                          {t.invoice_no || "-"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDebtDocumentType(t.document_type)} •{" "}
                          {t.invoice_date || "-"}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {DEBT_STATUS_LABELS[t.status]}
                      </span>
                    </div>
                    <p className="text-slate-700">{t.product_name}</p>
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">
                          Sisa Saldo
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatCurrency(Number(t.outstanding_balance), {
                            currency: branch.currency,
                          })}
                        </span>
                      </div>
                      {Number(t.outstanding_balance) > 0.01 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingTx(t);
                            setPayAmount(t.outstanding_balance);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2F4A63] text-white text-xs font-semibold cursor-pointer"
                        >
                          Bayar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Transaction Table */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Dokumen</th>
                    <th className="px-3 py-2.5">No. Invoice</th>
                    <th className="px-3 py-2.5">Tgl Invoice</th>
                    <th className="px-3 py-2.5">Jatuh Tempo</th>
                    <th className="px-3 py-2.5">Produk / Jasa</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-3 py-2.5 text-right">Dibayar</th>
                    <th className="px-3 py-2.5 text-right">Saldo</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedVendorTxs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-3 py-8 text-center text-slate-400"
                      >
                        Belum ada transaksi untuk vendor ini.
                      </td>
                    </tr>
                  ) : (
                    selectedVendorTxs.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                          {formatDebtDocumentType(t.document_type)}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {t.invoice_no || "-"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {t.invoice_date || "-"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {t.due_date || "-"}
                        </td>
                        <td className="px-3 py-2 max-w-[200px] truncate">
                          {t.product_name}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatCurrency(Number(t.total_amount), {
                            currency: branch.currency,
                          })}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                          {formatCurrency(Number(t.payment_amount), {
                            currency: branch.currency,
                          })}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-bold">
                          {formatCurrency(Number(t.outstanding_balance), {
                            currency: branch.currency,
                          })}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {DEBT_STATUS_LABELS[t.status]}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {Number(t.outstanding_balance) > 0.01 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingTx(t);
                                setPayAmount(t.outstanding_balance);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white hover:bg-[#131B2B] font-semibold cursor-pointer"
                            >
                              Bayar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Branch Floating Bottom Navigation Dock */}
      <div className="md:hidden fixed bottom-3 inset-x-0 z-40 px-3 pointer-events-none">
        <nav
          aria-label="Navigasi branch kartu utang"
          className="pointer-events-auto mx-auto w-full max-w-lg rounded-full bg-white/95 backdrop-blur-lg border border-[#A6C8E2]/90 shadow-[0_14px_36px_-8px_rgba(19,27,43,0.28)] px-2 py-1.5 grid grid-cols-5 items-center gap-1"
        >
          <Link
            href="/kartu-utang"
            className="min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-full text-[11px] leading-none font-semibold text-[#8E1523] hover:bg-red-50 transition-colors"
            title="Kembali ke Semua Branch"
          >
            <ArrowLeft className="w-5 h-5 shrink-0" />
            <span className="truncate max-w-full">Back</span>
          </Link>

          {(
            [
              { key: "dashboard", label: "Analitik", icon: BarChart3 },
              { key: "transactions", label: "Transaksi", icon: FileSpreadsheet },
              { key: "vendors", label: "Vendor", icon: Users },
              { key: "due", label: "Tempo", icon: CalendarClock },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-full text-[11px] leading-none font-semibold transition-all duration-200 cursor-pointer ${active
                    ? "bg-[#2F4A63] text-white shadow-sm"
                    : "text-[#2F4A63]/85 hover:text-[#131B2B] hover:bg-[#A6C8E2]/25"
                  }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
