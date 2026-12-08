"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  FileText,
  HandCoins,
  History,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Search,
  Share2,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  deleteReimbursementAction,
  updateReimbursementStatusAction,
  upsertReimbursementAction,
} from "@/app/actions/reimbursement";
import { recordReimbursementToCashflowAction } from "@/app/actions/cashflow";
import Link from "next/link";
import { SignaturePad } from "@/components/SignaturePad";
import {
  REIMBURSEMENT_STATUS_LABELS,
  REIMBURSEMENT_STATUS_STYLES,
  REIMBURSEMENT_TYPE_LABELS,
  ReimbursementDocument,
} from "@/components/ReimbursementDocument";
import {
  formatCurrency,
  formatCurrencyInput,
  formatDateShort,
  parseCurrencyInput,
} from "@/lib/format";
import type {
  CashAccount,
  CashTransaction,
  CashflowAuditLog,
  ReimbursementRequestWithItems,
  ReimbursementStatus,
  ReimbursementType,
} from "@/types/database";

type FormItem = { description: string; amount: string; notes: string };

const CATEGORY_OPTIONS = [
  "Operasional",
  "Transportasi",
  "Konsumsi",
  "ATK & Perlengkapan",
  "Perjalanan Dinas",
  "Entertainment",
  "Lainnya",
];

const PAYMENT_OPTIONS = ["Transfer Bank", "Tunai", "E-Wallet"];

function todayIso() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 10);
}

function generateRequestNo(type: ReimbursementType, count: number) {
  const d = new Date();
  const prefix = type === "PENGAJUAN" ? "PD" : "RB";
  const ym = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `${prefix}-${ym}-${String(count + 1).padStart(3, "0")}`;
}

export function ReimbursementClient({
  initialRequests,
  cashAccounts,
  initialRecordedCashflows,
  initialCashflowLogs,
  companyName,
  companyLogo,
  defaultRequesterName,
  defaultSignature,
}: {
  initialRequests: ReimbursementRequestWithItems[];
  cashAccounts: CashAccount[];
  initialRecordedCashflows: CashTransaction[];
  initialCashflowLogs: CashflowAuditLog[];
  companyName: string;
  companyLogo: string | null;
  defaultRequesterName: string;
  defaultSignature: string | null;
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [recordedByReqId, setRecordedByReqId] = useState<
    Record<string, CashTransaction>
  >(() => {
    const map: Record<string, CashTransaction> = {};
    for (const tx of initialRecordedCashflows) {
      if (tx.source_id) map[tx.source_id] = tx;
    }
    return map;
  });
  const [cashflowLogs, setCashflowLogs] =
    useState<CashflowAuditLog[]>(initialCashflowLogs);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"ALL" | ReimbursementType>("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | ReimbursementStatus>("ALL");

  // Form modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fType, setFType] = useState<ReimbursementType>("REIMBURSEMENT");
  const [fNo, setFNo] = useState("");
  const [fDate, setFDate] = useState(todayIso());
  const [fRequester, setFRequester] = useState(defaultRequesterName);
  const [fDivision, setFDivision] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fCategory, setFCategory] = useState("Operasional");
  const [fPayment, setFPayment] = useState("Transfer Bank");
  const [fBank, setFBank] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [fItems, setFItems] = useState<FormItem[]>([
    { description: "", amount: "", notes: "" },
  ]);
  const [fAttachments, setFAttachments] = useState<string[]>([]);
  const [fSignature, setFSignature] = useState<string | null>(defaultSignature);
  const [saving, setSaving] = useState<null | "draft" | "submit">(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Detail / share / record to cash flow
  const [viewing, setViewing] = useState<ReimbursementRequestWithItems | null>(null);
  const [sharing, setSharing] = useState<ReimbursementRequestWithItems | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [recordingReq, setRecordingReq] =
    useState<ReimbursementRequestWithItems | null>(null);
  const [cfAccountId, setCfAccountId] = useState(cashAccounts[0]?.id ?? "");
  const [cfDate, setCfDate] = useState(todayIso());
  const [cfAmount, setCfAmount] = useState("");
  const [cfCategory, setCfCategory] = useState("Operasional");
  const [cfDesc, setCfDesc] = useState("");
  const [cfReason, setCfReason] = useState("");
  const [cfSaving, setCfSaving] = useState(false);
  const [cfError, setCfError] = useState<string | null>(null);

  function openRecordCashflowModal(r: ReimbursementRequestWithItems) {
    const existing = recordedByReqId[r.id];
    setRecordingReq(r);
    setCfAccountId(existing?.account_id ?? cashAccounts[0]?.id ?? "");
    setCfDate(existing?.tx_date ?? todayIso());
    setCfAmount(String(existing?.amount ?? r.total_amount ?? "").replace(/\.00$/, ""));
    setCfCategory(existing?.category ?? r.category ?? "Operasional");
    setCfDesc(
      existing?.description ??
        `[${REIMBURSEMENT_TYPE_LABELS[r.request_type]}] ${r.request_no} — ${r.title}`
    );
    setCfReason("");
    setCfError(null);
  }

  async function handleSaveToCashflow(e: React.FormEvent) {
    e.preventDefault();
    if (!recordingReq) return;
    const prevRef = String(
      recordedByReqId[recordingReq.id]?.amount ?? recordingReq.total_amount ?? ""
    ).replace(/\.00$/, "");
    if (
      Number(cfAmount || 0) !== Number(prevRef || 0) &&
      cfReason.trim().length < 3
    ) {
      setCfError(
        "Sertakan alasan perubahan nominal (minimal 3 karakter) untuk tercatat di log."
      );
      return;
    }
    setCfSaving(true);
    setCfError(null);
    const res = await recordReimbursementToCashflowAction({
      request_id: recordingReq.id,
      account_id: cfAccountId,
      tx_date: cfDate,
      amount: cfAmount,
      category: cfCategory,
      description: cfDesc,
      reason: cfReason.trim() || null,
    });
    setCfSaving(false);
    if (res.error || !res.transaction) {
      setCfError(res.error || "Gagal mencatat ke Cash Flow.");
      return;
    }
    const savedTx = res.transaction;
    setRecordedByReqId((prev) => ({ ...prev, [recordingReq.id]: savedTx }));
    setRequests((prev) =>
      prev.map((x) =>
        x.id === recordingReq.id ? { ...x, status: "PAID" } : x
      )
    );
    if (viewing?.id === recordingReq.id) {
      setViewing((v) => (v ? { ...v, status: "PAID" } : v));
    }
    if (res.auditLog) {
      setCashflowLogs((prev) => [res.auditLog!, ...prev]);
    }
    setRecordingReq(null);
    showToast("Tercatat di Cash Flow & log tersimpan.");
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (filterType !== "ALL" && r.request_type !== filterType) return false;
      if (filterStatus !== "ALL" && r.status !== filterStatus) return false;
      if (q) {
        const hay = `${r.request_no} ${r.title} ${r.requester_name} ${r.category ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, search, filterType, filterStatus]);

  const summary = useMemo(() => {
    const sum = (status: ReimbursementStatus[]) =>
      requests
        .filter((r) => status.includes(r.status))
        .reduce((acc, r) => acc + Number(r.total_amount || 0), 0);
    return {
      pending: sum(["PENDING_SIGN"]),
      pendingCount: requests.filter((r) => r.status === "PENDING_SIGN").length,
      approved: sum(["APPROVED"]),
      approvedCount: requests.filter((r) => r.status === "APPROVED").length,
      paid: sum(["PAID"]),
      paidCount: requests.filter((r) => r.status === "PAID").length,
    };
  }, [requests]);

  const formTotal = fItems.reduce((acc, it) => acc + Number(it.amount || 0), 0);

  function openCreate(type: ReimbursementType) {
    setEditingId(null);
    setFType(type);
    setFNo(
      generateRequestNo(
        type,
        requests.filter((r) => r.request_type === type).length
      )
    );
    setFDate(todayIso());
    setFRequester(defaultRequesterName);
    setFDivision("");
    setFTitle("");
    setFCategory("Operasional");
    setFPayment("Transfer Bank");
    setFBank("");
    setFNotes("");
    setFItems([{ description: "", amount: "", notes: "" }]);
    setFAttachments([]);
    setFSignature(defaultSignature);
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(r: ReimbursementRequestWithItems) {
    setEditingId(r.id);
    setFType(r.request_type);
    setFNo(r.request_no);
    setFDate(r.request_date);
    setFRequester(r.requester_name);
    setFDivision(r.requester_division ?? "");
    setFTitle(r.title);
    setFCategory(r.category ?? "Operasional");
    setFPayment(r.payment_method ?? "Transfer Bank");
    setFBank(r.bank_account_info ?? "");
    setFNotes(r.notes ?? "");
    setFItems(
      r.items.length > 0
        ? r.items.map((it) => ({
          description: it.description,
          amount: String(Number(it.amount)),
          notes: it.notes ?? "",
        }))
        : [{ description: "", amount: "", notes: "" }]
    );
    setFAttachments(r.attachments ?? []);
    setFSignature(r.creator_signature_data_url ?? defaultSignature);
    setFormError(null);
    setShowForm(true);
  }

  function handleAttachment(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    for (const file of files) {
      if (!["image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
        setFormError("Lampiran harus berupa gambar PNG/JPG.");
        continue;
      }
      if (file.size > 800_000) {
        setFormError("Ukuran lampiran maksimal 800KB per file.");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const result = reader.result;
          setFAttachments((prev) => (prev.length >= 5 ? prev : [...prev, result]));
        }
      };
      reader.readAsDataURL(file);
    }
  }

  async function handleSave(isDraft: boolean) {
    setFormError(null);
    const validItems = fItems.filter((it) => it.description.trim());
    if (validItems.length === 0) {
      setFormError("Isi minimal 1 rincian item.");
      return;
    }
    if (!isDraft && !fSignature) {
      setFormError("Bubuhkan tanda tangan pemohon sebelum mengirim pengajuan.");
      return;
    }
    setSaving(isDraft ? "draft" : "submit");
    const res = await upsertReimbursementAction({
      id: editingId,
      request_no: fNo,
      request_type: fType,
      request_date: fDate,
      requester_name: fRequester,
      requester_division: fDivision,
      title: fTitle,
      category: fCategory,
      payment_method: fPayment,
      bank_account_info: fBank,
      notes: fNotes,
      is_draft: isDraft,
      attachments: fAttachments,
      creator_signature_data_url: fSignature,
      items: validItems.map((it) => ({
        description: it.description,
        amount: it.amount || "0",
        notes: it.notes,
      })),
    });
    setSaving(null);
    if (res.error || !res.request) {
      setFormError(res.error || "Gagal menyimpan pengajuan.");
      return;
    }
    const saved = res.request;
    setRequests((prev) => {
      const exists = prev.some((r) => r.id === saved.id);
      return exists
        ? prev.map((r) => (r.id === saved.id ? saved : r))
        : [saved, ...prev];
    });
    setShowForm(false);
    if (isDraft) {
      showToast("Draft pengajuan disimpan.");
    } else {
      showToast("Pengajuan dikirim. Bagikan link TTD ke penyetuju.");
      setSharing(saved);
      setCopied(false);
    }
  }

  async function handleDelete(r: ReimbursementRequestWithItems) {
    if (!confirm(`Hapus ${REIMBURSEMENT_TYPE_LABELS[r.request_type]} ${r.request_no}?`)) {
      return;
    }
    setBusyId(r.id);
    const res = await deleteReimbursementAction(r.id);
    setBusyId(null);
    if (res.error) {
      showToast(res.error);
      return;
    }
    setRequests((prev) => prev.filter((x) => x.id !== r.id));
    showToast("Pengajuan dihapus.");
  }

  async function handleMarkPaid(r: ReimbursementRequestWithItems) {
    setBusyId(r.id);
    const res = await updateReimbursementStatusAction(r.id, "PAID");
    setBusyId(null);
    if (res.error || !res.request) {
      showToast(res.error || "Gagal memperbarui status.");
      return;
    }
    const updated = res.request;
    setRequests((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    if (viewing?.id === updated.id) setViewing(updated);
    showToast("Ditandai sudah dibayar.");
  }

  function signLink(r: ReimbursementRequestWithItems) {
    if (typeof window === "undefined" || !r.sign_token) return "";
    return `${window.location.origin}/sign/reimbursement/${r.sign_token}`;
  }

  async function copyLink(r: ReimbursementRequestWithItems) {
    const link = signLink(r);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Gagal menyalin link.");
    }
  }

  function shareWhatsApp(r: ReimbursementRequestWithItems) {
    const text = `Halo, mohon persetujuan & tanda tangan untuk ${REIMBURSEMENT_TYPE_LABELS[r.request_type]} ${r.request_no} (${r.title}) senilai Rp ${formatCurrency(r.total_amount)}.\n\nBuka link berikut untuk meninjau & tanda tangan:\n${signLink(r)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  return (
    <div className="space-y-4">
      {/* BENTO TOP SECTION: Header + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 bg-white border border-[#A6C8E2]/80 rounded-3xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
              Approval Keuangan
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#131B2B] mt-0.5">
              Pengajuan &amp; Reimbursement
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#5B91A3] mt-1.5">
            Ajukan dana atau klaim biaya, tanda tangani, dan kirim link TTD ke penyetuju.
          </p>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#A6C8E2]/80 rounded-3xl p-3.5 sm:p-4 flex flex-col justify-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B91A3] px-0.5">
            Buat Dokumen Baru
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => openCreate("PENGAJUAN")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] text-xs sm:text-sm font-bold hover:bg-[#A6C8E2]/25 active:scale-[0.98] transition-all cursor-pointer"
            >
              <HandCoins className="w-4 h-4 shrink-0" />
              <span className="truncate">Pengajuan Dana</span>
            </button>
            <button
              type="button"
              onClick={() => openCreate("REIMBURSEMENT")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-[#2F4A63] text-white text-xs sm:text-sm font-bold hover:bg-[#131B2B] active:scale-[0.98] transition-all cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Reimbursement</span>
            </button>
          </div>
        </div>
      </div>

      {/* BENTO SUMMARY GRID: Highlight Pending + 2 Secondary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <SummaryCard
          label="Menunggu TTD"
          count={summary.pendingCount}
          amount={summary.pending}
          className="col-span-2 border-amber-200/90 bg-amber-50/50"
          labelClass="text-amber-700"
          featured
        />
        <SummaryCard
          label="Disetujui"
          sublabel="Belum dibayar"
          count={summary.approvedCount}
          amount={summary.approved}
          className="col-span-1 border-[#B7D894] bg-[#CFEAE0]/25"
          labelClass="text-[#2F4A63]"
        />
        <SummaryCard
          label="Sudah Dibayar"
          sublabel="Selesai"
          count={summary.paidCount}
          amount={summary.paid}
          className="col-span-1 border-[#619DC6]/70 bg-[#A6C8E2]/20"
          labelClass="text-[#131B2B]"
        />
      </div>

      {/* BENTO FILTER BAR */}
      <div className="bg-white border border-[#A6C8E2]/80 rounded-3xl p-3 sm:p-4 grid grid-cols-2 md:grid-cols-12 gap-2">
        <div className="relative col-span-2 md:col-span-6">
          <Search className="w-4 h-4 text-[#5B91A3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor, keperluan, atau pemohon..."
            className="w-full h-10 pl-9 pr-3 rounded-2xl border border-[#A6C8E2]/80 bg-[#F4F8FB]/60 text-xs sm:text-sm text-[#131B2B] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#2F4A63]"
          />
        </div>
        <FilterSelect
          className="col-span-1 md:col-span-3"
          value={filterType}
          onChange={(v) => setFilterType(v as "ALL" | ReimbursementType)}
          options={[
            ["ALL", "Semua Jenis"],
            ["PENGAJUAN", "Pengajuan Dana"],
            ["REIMBURSEMENT", "Reimbursement"],
          ]}
        />
        <FilterSelect
          className="col-span-1 md:col-span-3"
          value={filterStatus}
          onChange={(v) => setFilterStatus(v as "ALL" | ReimbursementStatus)}
          options={[
            ["ALL", "Semua Status"],
            ...(Object.entries(REIMBURSEMENT_STATUS_LABELS) as [string, string][]),
          ]}
        />
      </div>

      {/* BENTO LIST / TABLE */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#A6C8E2]/80 rounded-3xl p-8 sm:p-10 text-center space-y-2">
          <Receipt className="w-8 h-8 text-[#A6C8E2] mx-auto" />
          <p className="text-sm font-bold text-[#131B2B]">
            Belum ada pengajuan
          </p>
          <p className="text-xs text-[#5B91A3]">
            Klik <strong>Reimbursement</strong> atau <strong>Pengajuan Dana</strong> untuk membuat dokumen baru.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Bento Cards - Tetap 2 Kolom */}
          <div className="md:hidden grid grid-cols-2 gap-2">
            {filtered.map((r) => (
              <div
                key={r.id}
                className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-2.5 flex flex-col justify-between gap-2 shadow-[0_2px_10px_-6px_rgba(19,27,43,0.18)] min-w-0"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="px-1.5 py-0.5 rounded-md bg-[#F4F8FB] border border-[#A6C8E2]/60 text-[9px] font-bold uppercase tracking-wider text-[#2F4A63] truncate">
                      {r.request_type === "PENGAJUAN" ? "Pengajuan" : "Reimburse"}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full border text-[9px] font-semibold truncate shrink-0 ${REIMBURSEMENT_STATUS_STYLES[r.status]}`}
                    >
                      {REIMBURSEMENT_STATUS_LABELS[r.status]}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewing(r)}
                    className="text-xs font-bold text-[#131B2B] text-left line-clamp-2 leading-snug w-full pt-0.5 cursor-pointer"
                  >
                    {r.title}
                  </button>

                  <p className="text-[10px] font-mono text-slate-600 truncate">
                    {r.request_no}
                  </p>
                  <p className="text-[10px] text-[#5B91A3] truncate">
                    {formatDateShort(r.request_date)} • {r.requester_name}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-1.5 min-w-0">
                  <p className="text-xs font-bold text-[#131B2B] tabular-nums truncate">
                    Rp {formatCurrency(r.total_amount)}
                  </p>
                  <RowActions
                    r={r}
                    busy={busyId === r.id}
                    isRecordedInCashflow={Boolean(recordedByReqId[r.id])}
                    onView={() => setViewing(r)}
                    onShare={() => {
                      setSharing(r);
                      setCopied(false);
                    }}
                    onRecordCashflow={() => openRecordCashflowModal(r)}
                    onEdit={() => openEdit(r)}
                    onDelete={() => void handleDelete(r)}
                    compact
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-[#A6C8E2]/80 rounded-3xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left">No. / Tanggal</th>
                  <th className="px-4 py-3 text-left">Jenis</th>
                  <th className="px-4 py-3 text-left">Keperluan</th>
                  <th className="px-4 py-3 text-left">Pemohon</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F4F8FB]/60">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-[#131B2B]">{r.request_no}</p>
                      <p className="text-[11px] text-[#5B91A3]">
                        {formatDateShort(r.request_date)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#2F4A63] font-semibold">
                      {REIMBURSEMENT_TYPE_LABELS[r.request_type]}
                    </td>
                    <td className="px-4 py-3 max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => setViewing(r)}
                        className="font-semibold text-[#131B2B] hover:text-[#2F4A63] text-left truncate block w-full cursor-pointer"
                      >
                        {r.title}
                      </button>
                      <p className="text-[11px] text-slate-500 truncate">
                        {r.category || "-"} • {r.items.length} item
                      </p>
                    </td>
                    <td className="px-4 py-3">{r.requester_name}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      Rp {formatCurrency(r.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${REIMBURSEMENT_STATUS_STYLES[r.status]}`}
                      >
                        {REIMBURSEMENT_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <RowActions
                        r={r}
                        busy={busyId === r.id}
                        isRecordedInCashflow={Boolean(recordedByReqId[r.id])}
                        onView={() => setViewing(r)}
                        onShare={() => {
                          setSharing(r);
                          setCopied(false);
                        }}
                        onRecordCashflow={() => openRecordCashflowModal(r)}
                        onEdit={() => openEdit(r)}
                        onDelete={() => void handleDelete(r)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* FORM MODAL */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-[#131B2B]">
                  {editingId ? "Edit" : "Buat"} {REIMBURSEMENT_TYPE_LABELS[fType]}
                </h2>
                <p className="text-[11px] text-[#5B91A3]">
                  {fType === "REIMBURSEMENT"
                    ? "Klaim penggantian biaya yang sudah Anda keluarkan."
                    : "Permintaan dana sebelum pengeluaran dilakukan."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 sm:px-6 py-4 space-y-4">
              {/* Type toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F4F8FB] border border-[#A6C8E2]/60">
                {(["REIMBURSEMENT", "PENGAJUAN"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setFType(t);
                      if (!editingId) {
                        setFNo(
                          generateRequestNo(
                            t,
                            requests.filter((r) => r.request_type === t).length
                          )
                        );
                      }
                    }}
                    className={`py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${fType === t
                        ? "bg-[#2F4A63] text-white shadow-sm"
                        : "text-[#2F4A63] hover:bg-white"
                      }`}
                  >
                    {REIMBURSEMENT_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Nomor *">
                  <input value={fNo} onChange={(e) => setFNo(e.target.value)} className={inputCls} />
                </Field>
                <Field label="Tanggal *">
                  <input
                    type="date"
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    className={inputCls}
                  />
                </Field>
                <Field label="Nama Pemohon *">
                  <input
                    value={fRequester}
                    onChange={(e) => setFRequester(e.target.value)}
                    className={inputCls}
                  />
                </Field>
                <Field label="Divisi / Bagian">
                  <input
                    value={fDivision}
                    onChange={(e) => setFDivision(e.target.value)}
                    placeholder="cth. Operasional"
                    className={inputCls}
                  />
                </Field>
                <div className="col-span-2">
                  <Field label="Keperluan / Judul *">
                    <input
                      value={fTitle}
                      onChange={(e) => setFTitle(e.target.value)}
                      placeholder={
                        fType === "REIMBURSEMENT"
                          ? "cth. Biaya bensin & tol kunjungan klien"
                          : "cth. Pembelian ATK kantor bulan Desember"
                      }
                      className={inputCls}
                    />
                  </Field>
                </div>
                <Field label="Kategori">
                  <select
                    value={fCategory}
                    onChange={(e) => setFCategory(e.target.value)}
                    className={inputCls}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Metode Pembayaran">
                  <select
                    value={fPayment}
                    onChange={(e) => setFPayment(e.target.value)}
                    className={inputCls}
                  >
                    {PAYMENT_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                {fPayment !== "Tunai" && (
                  <div className="col-span-2">
                    <Field label="Rekening / Akun Tujuan">
                      <input
                        value={fBank}
                        onChange={(e) => setFBank(e.target.value)}
                        placeholder="cth. BCA 1234567890 a.n. Budi Santoso"
                        className={inputCls}
                      />
                    </Field>
                  </div>
                )}
              </div>

              {/* Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#131B2B]">Rincian Biaya *</p>
                  <button
                    type="button"
                    onClick={() =>
                      setFItems((prev) => [...prev, { description: "", amount: "", notes: "" }])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F4A63] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris
                  </button>
                </div>
                {fItems.map((it, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-start bg-[#F4F8FB] border border-[#A6C8E2]/50 rounded-2xl p-2.5"
                  >
                    <input
                      value={it.description}
                      onChange={(e) =>
                        setFItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                        )
                      }
                      placeholder="Uraian"
                      className={`${inputCls} col-span-12 sm:col-span-5 bg-white`}
                    />
                    <input
                      value={it.notes}
                      onChange={(e) =>
                        setFItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x))
                        )
                      }
                      placeholder="Keterangan (opsional)"
                      className={`${inputCls} col-span-7 sm:col-span-3 bg-white`}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formatCurrencyInput(it.amount)}
                      onChange={(e) => {
                        const parsed = parseCurrencyInput(e.target.value);
                        setFItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, amount: parsed } : x))
                        );
                      }}
                      placeholder="0"
                      className={`${inputCls} col-span-4 sm:col-span-3 bg-white text-right tabular-nums`}
                    />
                    <button
                      type="button"
                      disabled={fItems.length === 1}
                      onClick={() => setFItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 h-9 flex items-center justify-center text-slate-400 hover:text-[#8E1523] disabled:opacity-30 cursor-pointer"
                      title="Hapus baris"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#2F4A63] text-white">
                  <span className="text-xs font-semibold">Total</span>
                  <span className="text-sm font-bold tabular-nums">
                    Rp {formatCurrency(formTotal)}
                  </span>
                </div>
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#131B2B]">
                  Lampiran Bukti / Nota ({fAttachments.length}/5)
                </p>
                <div className="flex flex-wrap gap-2">
                  {fAttachments.map((src, i) => (
                    <div key={i} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={`Lampiran ${i + 1}`}
                        className="w-16 h-16 object-cover rounded-xl border border-[#A6C8E2]"
                      />
                      <button
                        type="button"
                        onClick={() => setFAttachments((prev) => prev.filter((_, j) => j !== i))}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#8E1523] text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {fAttachments.length < 5 && (
                    <label className="w-16 h-16 rounded-xl border border-dashed border-[#5B91A3] bg-[#F4F8FB] text-[#2F4A63] flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-[#A6C8E2]/20">
                      <ImagePlus className="w-4 h-4" />
                      <span className="text-[9px] font-semibold">Upload</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        multiple
                        className="hidden"
                        onChange={handleAttachment}
                      />
                    </label>
                  )}
                </div>
              </div>

              <Field label="Catatan">
                <textarea
                  rows={2}
                  value={fNotes}
                  onChange={(e) => setFNotes(e.target.value)}
                  placeholder="Informasi tambahan untuk penyetuju (opsional)"
                  className={`${inputCls} h-auto py-2`}
                />
              </Field>

              <div className="space-y-1.5">
                <SignaturePad
                  value={fSignature}
                  onChange={setFSignature}
                  label="Tanda Tangan Pemohon"
                />
                {defaultSignature && fSignature === defaultSignature && (
                  <p className="text-[11px] text-[#5B91A3]">
                    Menggunakan tanda tangan default dari Profile.
                  </p>
                )}
              </div>

              {formError && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}
            </div>

            <div className="sticky bottom-0 bg-white border-t border-slate-100 px-5 sm:px-6 py-3 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => void handleSave(true)}
                className="px-4 py-2 rounded-xl border border-[#A6C8E2] text-[#2F4A63] text-sm font-semibold hover:bg-[#F4F8FB] disabled:opacity-60 cursor-pointer"
              >
                {saving === "draft" ? "Menyimpan..." : "Simpan Draft"}
              </button>
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => void handleSave(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] disabled:opacity-60 cursor-pointer"
              >
                {saving === "submit" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                Kirim &amp; Buat Link TTD
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white z-10 flex items-center justify-between px-5 sm:px-6 py-3 border-b border-slate-100">
              <span
                className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${REIMBURSEMENT_STATUS_STYLES[viewing.status]}`}
              >
                {REIMBURSEMENT_STATUS_LABELS[viewing.status]}
              </span>
              <div className="flex items-center gap-1.5">
                {(viewing.status === "APPROVED" || viewing.status === "PAID") && (
                  <button
                    type="button"
                    onClick={() => openRecordCashflowModal(viewing)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    {recordedByReqId[viewing.id]
                      ? "Ubah Nilai Cash Flow"
                      : "Catat ke Cash Flow"}
                  </button>
                )}
                {viewing.status === "APPROVED" && (
                  <button
                    type="button"
                    disabled={busyId === viewing.id}
                    onClick={() => void handleMarkPaid(viewing)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#CFEAE0] text-[#131B2B] text-xs font-semibold hover:bg-[#B7D894] cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Tandai Dibayar
                  </button>
                )}
                {viewing.sign_token && (
                  <a
                    href={`/sign/reimbursement/${viewing.sign_token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#A6C8E2] text-[#2F4A63] text-xs font-semibold hover:bg-[#F4F8FB]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Cetak
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 sm:p-6 space-y-5">
              <ReimbursementDocument
                request={viewing}
                companyName={companyName}
                companyLogo={companyLogo}
              />

              {cashflowLogs.some((l) => l.entity_id === viewing.id) && (
                <div className="rounded-2xl border border-[#A6C8E2]/80 bg-[#F4F8FB] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2F4A63]">
                    <History className="w-3.5 h-3.5" />
                    Log Pencatatan &amp; Perubahan Cash Flow
                  </div>
                  <div className="space-y-1.5">
                    {cashflowLogs
                      .filter((l) => l.entity_id === viewing.id)
                      .map((log) => (
                        <div
                          key={log.id}
                          className="bg-white rounded-xl border border-slate-200 px-3 py-2 text-xs space-y-0.5"
                        >
                          <p className="font-semibold text-[#131B2B]">{log.summary}</p>
                          <p className="text-[10px] text-[#5B91A3]">
                            Oleh: {log.actor_email || "System"} •{" "}
                            {new Date(log.created_at).toLocaleString("id-ID", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CATAT / UBAH NILAI CASH FLOW */}
      {recordingReq && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#131B2B]">
                  {recordedByReqId[recordingReq.id]
                    ? "Ubah Nilai Cash Flow"
                    : "Catat ke Cash Flow"}
                </h2>
                <p className="text-xs text-[#5B91A3]">
                  {recordingReq.request_no} • Nominal Pengajuan: Rp{" "}
                  {formatCurrency(recordingReq.total_amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecordingReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cashAccounts.length === 0 ? (
              <div className="rounded-2xl border border-[#A6C8E2] bg-[#F4F8FB] p-4 text-xs text-[#2F4A63] space-y-2">
                <p>
                  Belum ada <strong>Akun Kas / Bank</strong> di modul Cash Flow. Buat akun
                  kas terlebih dahulu agar pencatatan masuk ke saldo akun yang tepat.
                </p>
                <Link
                  href="/cash-flow"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2F4A63] text-white font-semibold"
                >
                  Buka Cash Flow &amp; Tambah Akun →
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSaveToCashflow} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Akun Kas / Bank *
                    </label>
                    <select
                      value={cfAccountId}
                      onChange={(e) => setCfAccountId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                    >
                      {cashAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Tanggal *
                    </label>
                    <input
                      type="date"
                      required
                      value={cfDate}
                      onChange={(e) => setCfDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Nominal Masuk Cash Flow (Rp) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={formatCurrencyInput(cfAmount)}
                      onChange={(e) => setCfAmount(parseCurrencyInput(e.target.value))}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Kategori
                    </label>
                    <input
                      required
                      value={cfCategory}
                      onChange={(e) => setCfCategory(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#131B2B] mb-1">
                    Deskripsi *
                  </label>
                  <input
                    required
                    value={cfDesc}
                    onChange={(e) => setCfDesc(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#131B2B] mb-1">
                    Alasan / Catatan Perubahan Nominal (wajib jika nominal diubah)
                  </label>
                  <input
                    value={cfReason}
                    onChange={(e) => setCfReason(e.target.value)}
                    placeholder="cth. Penyesuaian nominal sesuai struk/transfer aktual"
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                  />
                </div>

                {cfError && (
                  <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                    {cfError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={cfSaving}
                  className="w-full h-10 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] disabled:opacity-60 cursor-pointer"
                >
                  {cfSaving
                    ? "Menyimpan..."
                    : recordedByReqId[recordingReq.id]
                      ? "Simpan Perubahan ke Cash Flow"
                      : "Catat ke Cash Flow"}
                </button>
              </form>
            )}

            {cashflowLogs.some((l) => l.entity_id === recordingReq.id) && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
                  Riwayat Log Pencatatan &amp; Perubahan
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {cashflowLogs
                    .filter((l) => l.entity_id === recordingReq.id)
                    .map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#F4F8FB] border border-[#A6C8E2]/60 px-3 py-2 text-[11px]"
                      >
                        <p className="font-semibold text-[#131B2B]">{log.summary}</p>
                        <p className="text-[10px] text-[#5B91A3]">
                          Oleh: {log.actor_email || "System"} •{" "}
                          {new Date(log.created_at).toLocaleString("id-ID", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SHARE LINK MODAL */}
      {sharing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#2F4A63] text-white flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#131B2B]">
                    Kirim Link TTD ke Penyetuju
                  </h2>
                  <p className="text-[11px] text-[#5B91A3]">
                    {sharing.request_no} • Rp {formatCurrency(sharing.total_amount)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSharing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sharing.status === "DRAFT" ? (
              <p className="text-xs text-[#2F4A63] bg-[#F4F8FB] border border-[#A6C8E2] rounded-2xl p-3">
                Pengajuan ini masih <strong>Draft</strong>. Buka <strong>Edit</strong> lalu
                klik <strong>Kirim &amp; Buat Link TTD</strong> agar link bisa ditandatangani.
              </p>
            ) : (
              <>
                <div className="rounded-2xl border border-[#B7D894] bg-[#CFEAE0]/30 p-3 text-xs text-[#131B2B] space-y-1">
                  <p className="font-bold">👉 Link ini untuk atasan / penyetuju</p>
                  <p className="text-[#2F4A63]">
                    Penyetuju cukup membuka link, meninjau rincian, lalu tanda tangan
                    untuk <strong>Setujui</strong> atau <strong>Tolak</strong> — tanpa perlu
                    login atau membuat akun.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={signLink(sharing)}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[11px] font-mono text-[#2F4A63]"
                  />
                  <button
                    type="button"
                    onClick={() => void copyLink(sharing)}
                    className="h-9 inline-flex items-center gap-1 px-3 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Tersalin" : "Salin"}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => shareWhatsApp(sharing)}
                  className="w-full py-2.5 rounded-2xl bg-[#25D366] text-white text-sm font-semibold hover:brightness-95 cursor-pointer"
                >
                  Kirim via WhatsApp
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#131B2B] text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

const inputCls =
  "w-full h-9 px-3 rounded-xl border border-[#A6C8E2] text-sm text-[#131B2B] focus:outline-none focus:border-[#2F4A63]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[#131B2B] mb-1">{label}</label>
      {children}
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
  className?: string;
}) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-10 appearance-none pl-3 pr-8 rounded-2xl border border-[#A6C8E2]/80 bg-[#F4F8FB]/60 text-xs sm:text-sm text-[#131B2B] focus:bg-white focus:outline-none focus:border-[#2F4A63] cursor-pointer"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );
}

function SummaryCard({
  label,
  sublabel,
  count,
  amount,
  className,
  labelClass,
  featured = false,
}: {
  label: string;
  sublabel?: string;
  count: number;
  amount: number;
  className: string;
  labelClass: string;
  featured?: boolean;
}) {
  return (
    <div className={`border rounded-3xl p-3.5 sm:p-4 flex flex-col justify-between ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-[11px] font-bold uppercase tracking-wider truncate ${labelClass}`}>
            {label} ({count})
          </p>
          {sublabel && (
            <p className="text-[10px] text-[#5B91A3] truncate">{sublabel}</p>
          )}
        </div>
        {featured && (
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
            Perlu TTD
          </span>
        )}
      </div>
      <p
        className={`${featured ? "text-lg sm:text-xl" : "text-sm sm:text-base"
          } font-bold text-[#131B2B] tabular-nums mt-2 truncate`}
      >
        Rp {formatCurrency(amount)}
      </p>
    </div>
  );
}

function RowActions({
  r,
  busy,
  isRecordedInCashflow,
  onView,
  onShare,
  onRecordCashflow,
  onEdit,
  onDelete,
  compact = false,
}: {
  r: ReimbursementRequestWithItems;
  busy: boolean;
  isRecordedInCashflow: boolean;
  onView: () => void;
  onShare: () => void;
  onRecordCashflow: () => void;
  onEdit: () => void;
  onDelete: () => void;
  compact?: boolean;
}) {
  const locked = r.status === "APPROVED" || r.status === "PAID";
  const canRecord = r.status === "APPROVED" || r.status === "PAID";
  const iconCls = compact ? "w-3 h-3" : "w-3.5 h-3.5";

  return (
    <div
      className={`flex items-center ${compact ? "justify-between gap-1" : "justify-end gap-1"
        } shrink-0`}
    >
      <div className="flex items-center gap-1">
        {r.status === "PENDING_SIGN" ? (
          <button
            type="button"
            onClick={onShare}
            className={`inline-flex items-center gap-1 rounded-lg bg-[#2F4A63] text-white font-semibold hover:bg-[#131B2B] cursor-pointer ${compact ? "px-2 py-1 text-[10px]" : "px-2.5 py-1.5 text-[11px]"
              }`}
          >
            <Share2 className="w-3 h-3 shrink-0" />
            <span>{compact ? "TTD" : "Link TTD"}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onView}
            className="p-1.5 rounded-lg bg-[#F4F8FB] text-[#2F4A63] hover:bg-[#A6C8E2]/35 cursor-pointer"
            title="Lihat"
          >
            <Eye className={iconCls} />
          </button>
        )}
        {canRecord && (
          <button
            type="button"
            onClick={onRecordCashflow}
            className={`inline-flex items-center gap-1 rounded-lg font-semibold cursor-pointer ${
              isRecordedInCashflow
                ? "bg-[#CFEAE0] text-[#131B2B] hover:bg-[#B7D894]"
                : "bg-[#2F4A63] text-white hover:bg-[#131B2B]"
            } ${compact ? "px-1.5 py-1 text-[10px]" : "px-2.5 py-1.5 text-[11px]"}`}
            title={
              isRecordedInCashflow
                ? "Sudah dicatat di Cash Flow (klik untuk ubah nilai)"
                : "Catat ke Cash Flow"
            }
          >
            <Wallet className="w-3 h-3 shrink-0" />
            <span>{isRecordedInCashflow ? "CF ✓" : "Catat"}</span>
          </button>
        )}
      </div>
      <div className="flex items-center gap-0.5">
        {!locked && (
          <button
            type="button"
            onClick={onEdit}
            className="p-1 rounded-lg text-slate-500 hover:text-[#2F4A63] hover:bg-[#A6C8E2]/30 cursor-pointer"
            title="Edit"
          >
            <Pencil className={iconCls} />
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          className="p-1 rounded-lg text-slate-400 hover:text-[#8E1523] hover:bg-red-50 cursor-pointer"
          title="Hapus"
        >
          {busy ? (
            <Loader2 className={`${iconCls} animate-spin`} />
          ) : (
            <Trash2 className={iconCls} />
          )}
        </button>
      </div>
    </div>
  );
}