"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  FileDown,
  Filter,
  History,
  ImagePlus,
  Loader2,
  PenLine,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
  Vault,
  X,
} from "lucide-react";
import {
  approvePettyCashVoucherAction,
  createPettyCashVaultAction,
  deletePettyCashVoucherAction,
  ensurePettyCashSignTokenAction,
  saveCreatorSignatureAction,
  savePettyCashPdfSettingsAction,
  updatePettyCashVaultAction,
  updatePettyCashVaultBalanceAction,
  upsertPettyCashVoucherAction,
} from "@/app/actions/petty-cash";
import { SignaturePad } from "@/components/SignaturePad";
import { formatCurrency, formatDateShort } from "@/lib/format";
import {
  computePettyCashLedger,
  formatTerbilangRupiah,
} from "@/lib/petty-cash/ledger";
import {
  ACCOUNT_CLASSIFICATIONS,
  type AccountClassification,
  type PettyCashDirection,
  type PettyCashOrientation,
  type PettyCashPaperSize,
  type PettyCashPdfSettings,
  type PettyCashStylePreset,
  type PettyCashVault,
  type PettyCashVaultLog,
  type PettyCashVoucherStatus,
  type PettyCashVoucherWithItems,
} from "@/types/database";

function formatDots(raw: string): string {
  if (!raw) return "";
  const clean = raw.replace(/[^\d,]/g, "");
  const [intPart, decPart] = clean.split(",");
  const formattedInt = (intPart || "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

function parseDots(input: string): string {
  return input.replace(/[^\d,]/g, "").replace(",", ".");
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format foto tidak didukung."));
      img.onload = () => {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas tidak tersedia."));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function PettyCashClient({
  initialVaults,
  initialVouchersByVault,
  initialLogsByVault,
  initialSettings,
  defaultCreatorName = null,
  defaultCreatorSignature = null,
}: {
  initialVaults: PettyCashVault[];
  initialVouchersByVault: Record<string, PettyCashVoucherWithItems[]>;
  initialLogsByVault: Record<string, PettyCashVaultLog[]>;
  initialSettings: PettyCashPdfSettings;
  defaultCreatorName?: string | null;
  defaultCreatorSignature?: string | null;
}) {
  const [vaults, setVaults] = useState<PettyCashVault[]>(initialVaults);
  const [selectedVaultId, setSelectedVaultId] = useState<string>(
    initialVaults[0]?.id ?? ""
  );
  const [vouchersByVault, setVouchersByVault] = useState<
    Record<string, PettyCashVoucherWithItems[]>
  >(initialVouchersByVault);
  const [logsByVault, setLogsByVault] =
    useState<Record<string, PettyCashVaultLog[]>>(initialLogsByVault);
  const [settings, setSettings] =
    useState<PettyCashPdfSettings>(initialSettings);

  // Filters
  const [search, setSearch] = useState("");
  const [filterDirection, setFilterDirection] = useState<"ALL" | PettyCashDirection>("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | PettyCashVoucherStatus>("ALL");
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const activeFilterCount =
    (filterDirection !== "ALL" ? 1 : 0) +
    (filterStatus !== "ALL" ? 1 : 0) +
    (filterClass !== "ALL" ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0);
  const hasAnyFilter = Boolean(search.trim()) || activeFilterCount > 0;

  function resetFilters() {
    setSearch("");
    setFilterDirection("ALL");
    setFilterStatus("ALL");
    setFilterClass("ALL");
    setDateFrom("");
    setDateTo("");
  }

  // Modals
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [showEditBalanceModal, setShowEditBalanceModal] = useState(false);
  const [showVaultLogsModal, setShowVaultLogsModal] = useState(false);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [showPdfSettingsModal, setShowPdfSettingsModal] = useState(false);

  // Edit Balance Form
  const [editBalanceValue, setEditBalanceValue] = useState("0");
  const [editBalanceReason, setEditBalanceReason] = useState("");
  const [editBalanceSaving, setEditBalanceSaving] = useState(false);
  const [editBalanceError, setEditBalanceError] = useState<string | null>(null);

  // Vault Form (Create & Edit)
  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);
  const [vaultName, setVaultName] = useState("Brankas OPS");
  const [vaultDesc, setVaultDesc] = useState("");
  const [vaultOpening, setVaultOpening] = useState("0");
  const [vaultSaving, setVaultSaving] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [draftVaultName, setDraftVaultName] = useState("");

  // Voucher Form (Create & Edit)
  const [editingVoucherId, setEditingVoucherId] = useState<string | null>(null);
  const [vcNo, setVcNo] = useState("");
  const [vcDate, setVcDate] = useState(new Date().toISOString().slice(0, 10));
  const [vcDirection, setVcDirection] = useState<PettyCashDirection>("OUT");
  const [vcDesc, setVcDesc] = useState("");
  const [vcBudgetCode, setVcBudgetCode] = useState("");
  const [vcClassification, setVcClassification] = useState<AccountClassification | "">("Beban");
  const [vcCreatedBy, setVcCreatedBy] = useState("");
  const [vcApprovedBy, setVcApprovedBy] = useState("");
  const [vcStatus, setVcStatus] = useState<PettyCashVoucherStatus>("APPROVED");
  const [vcNotes, setVcNotes] = useState("");
  const [vcItems, setVcItems] = useState<Array<{ description: string; amount: string }>>([
    { description: "", amount: "" },
  ]);
  const [vcAttachments, setVcAttachments] = useState<string[]>([]);
  const [vcCreatorSig, setVcCreatorSig] = useState<string | null>(null);
  const [copiedSignId, setCopiedSignId] = useState<string | null>(null);
  const [vcSaving, setVcSaving] = useState(false);

  // Quick Creator Signature Modal (from row action)
  const [signingCreatorVoucher, setSigningCreatorVoucher] =
    useState<PettyCashVoucherWithItems | null>(null);
  const [printingVoucher, setPrintingVoucher] =
    useState<PettyCashVoucherWithItems | null>(null);
  const [quickCreatorName, setQuickCreatorName] = useState("");
  const [quickCreatorSig, setQuickCreatorSig] = useState<string | null>(null);
  const [quickCreatorSaving, setQuickCreatorSaving] = useState(false);
  const [vcError, setVcError] = useState<string | null>(null);

  // PDF Settings Form (live preview bound directly to `draftSettings`)
  const [draftSettings, setDraftSettings] =
    useState<PettyCashPdfSettings>(initialSettings);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const activeVault = vaults.find((v) => v.id === selectedVaultId) ?? null;
  const activeVouchers = useMemo(
    () => (selectedVaultId ? vouchersByVault[selectedVaultId] ?? [] : []),
    [selectedVaultId, vouchersByVault]
  );

  const ledger = useMemo(
    () =>
      computePettyCashLedger(
        activeVault?.opening_balance ?? 0,
        activeVouchers
      ),
    [activeVault, activeVouchers]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.rows.filter((r) => {
      if (filterDirection !== "ALL" && r.direction !== filterDirection) {
        return false;
      }
      if (filterStatus !== "ALL" && r.status !== filterStatus) {
        return false;
      }
      if (
        filterClass !== "ALL" &&
        (r.account_classification ?? "") !== filterClass
      ) {
        return false;
      }
      if (dateFrom && r.voucher_date < dateFrom) return false;
      if (dateTo && r.voucher_date > dateTo) return false;
      if (q) {
        const hay = `${r.voucher_no} ${r.general_description} ${r.budget_code ?? ""} ${r.notes ?? ""} ${r.items.map((i) => i.description).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ledger.rows, search, filterDirection, filterStatus, filterClass, dateFrom, dateTo]);

  const filteredSummary = useMemo(() => {
    let opening = ledger.openingBalance;
    if (dateFrom) {
      for (const r of ledger.rows) {
        if (r.voucher_date < dateFrom && r.status !== "DRAFT") {
          const amt = Number(r.total_amount || 0);
          opening += r.direction === "IN" ? amt : -amt;
        }
      }
    }

    let totalIn = 0;
    let totalOut = 0;
    const includeDrafts = filterStatus === "DRAFT";
    for (const r of filteredRows) {
      if (!includeDrafts && r.status === "DRAFT") continue;
      const amt = Number(r.total_amount || 0);
      if (r.direction === "IN") totalIn += amt;
      else totalOut += amt;
    }

    return {
      openingBalance: opening,
      totalIn,
      totalOut,
      closingBalance: opening + totalIn - totalOut,
    };
  }, [ledger.openingBalance, ledger.rows, filteredRows, dateFrom, filterStatus]);

  const displayedSummary = hasAnyFilter
    ? filteredSummary
    : {
      openingBalance: ledger.openingBalance,
      totalIn: ledger.totalIn,
      totalOut: ledger.totalOut,
      closingBalance: ledger.closingBalance,
    };

  const voucherFormTotal = useMemo(
    () =>
      vcItems.reduce((sum, it) => sum + (Number(it.amount || 0) || 0), 0),
    [vcItems]
  );

  function openCreateVoucher() {
    setEditingVoucherId(null);
    const nextNum = String(activeVouchers.length + 1).padStart(5, "0");
    setVcNo(`KK-PCBO - ${nextNum}`);
    setVcDate(new Date().toISOString().slice(0, 10));
    setVcDirection("OUT");
    setVcDesc("");
    setVcBudgetCode("");
    setVcClassification("Beban");
    setVcCreatedBy(defaultCreatorName ?? "");
    setVcApprovedBy("");
    setVcStatus("APPROVED");
    setVcNotes("");
    setVcItems([{ description: "", amount: "" }]);
    setVcAttachments([]);
    setVcCreatorSig(defaultCreatorSignature ?? null);
    setVcError(null);
    setShowVoucherModal(true);
  }

  function openEditVoucher(v: PettyCashVoucherWithItems) {
    setEditingVoucherId(v.id);
    setVcNo(v.voucher_no);
    setVcDate(v.voucher_date);
    setVcDirection(v.direction);
    setVcDesc(v.general_description);
    setVcBudgetCode(v.budget_code ?? "");
    setVcClassification(v.account_classification ?? "");
    setVcCreatedBy(v.created_by_name ?? "");
    setVcApprovedBy(v.approved_by_name ?? "");
    setVcStatus(v.status);
    setVcNotes(v.notes ?? "");
    setVcItems(
      v.items.length > 0
        ? v.items.map((it) => ({
          description: it.description,
          amount: String(Number(it.amount)),
        }))
        : [{ description: v.general_description, amount: String(Number(v.total_amount)) }]
    );
    setVcAttachments(v.attachments ?? []);
    setVcCreatorSig(v.creator_signature_data_url ?? null);
    setVcError(null);
    setShowVoucherModal(true);
  }

  function openCreateVaultModal() {
    setEditingVaultId(null);
    setVaultName("Brankas OPS");
    setVaultDesc("");
    setVaultOpening("0");
    setVaultError(null);
    setShowVaultModal(true);
  }

  function openEditVaultModal(v: PettyCashVault) {
    setEditingVaultId(v.id);
    setVaultName(v.name);
    setVaultDesc(v.description ?? "");
    setVaultError(null);
    setShowVaultModal(true);
  }

  async function handleCreateVault(e: React.FormEvent) {
    e.preventDefault();
    if (!vaultName.trim() || vaultSaving) return;
    setVaultSaving(true);
    setVaultError(null);

    if (editingVaultId) {
      const res = await updatePettyCashVaultAction({
        vault_id: editingVaultId,
        name: vaultName,
        description: vaultDesc,
      });
      setVaultSaving(false);
      if (res.error || !res.vault) {
        setVaultError(res.error || "Gagal memperbarui brankas.");
        return;
      }
      setVaults((prev) =>
        prev.map((v) => (v.id === res.vault!.id ? res.vault! : v))
      );
      setShowVaultModal(false);
      return;
    }

    const res = await createPettyCashVaultAction({
      name: vaultName,
      description: vaultDesc,
      opening_balance: vaultOpening || 0,
    });
    setVaultSaving(false);
    if (res.error || !res.vault) {
      setVaultError(res.error || "Gagal membuat brankas.");
      return;
    }
    setVaults((prev) => [...prev, res.vault!]);
    setVouchersByVault((prev) => ({ ...prev, [res.vault!.id]: [] }));
    setSelectedVaultId(res.vault.id);
    setVaultDesc("");
    setVaultOpening("0");
    setShowVaultModal(false);
  }

  async function handleSaveVoucher(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVault || vcSaving) return;
    setVcSaving(true);
    setVcError(null);
    const res = await upsertPettyCashVoucherAction({
      vault_id: activeVault.id,
      voucher_id: editingVoucherId,
      voucher_no: vcNo,
      voucher_date: vcDate,
      direction: vcDirection,
      general_description: vcDesc,
      budget_code: vcBudgetCode || undefined,
      account_classification: vcClassification || null,
      created_by_name: vcCreatedBy || undefined,
      approved_by_name: vcApprovedBy || undefined,
      status: vcStatus,
      notes: vcNotes || undefined,
      attachments: vcAttachments,
      creator_signature_data_url: vcCreatorSig,
      items: vcItems.map((it) => ({
        description: it.description,
        amount: it.amount || 0,
      })),
    });
    setVcSaving(false);
    if (res.error || !res.voucher) {
      setVcError(res.error || "Gagal menyimpan transaksi.");
      return;
    }
    setVouchersByVault((prev) => {
      const list = prev[activeVault.id] ?? [];
      const exists = list.some((x) => x.id === res.voucher!.id);
      const nextList = exists
        ? list.map((x) => (x.id === res.voucher!.id ? res.voucher! : x))
        : [...list, res.voucher!];
      return { ...prev, [activeVault.id]: nextList };
    });
    setShowVoucherModal(false);
  }

  async function handleAttachmentsUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setVcError(null);
    const remaining = Math.max(0, 8 - vcAttachments.length);
    const slice = files.slice(0, remaining);
    try {
      const compressed = await Promise.all(
        slice.map((f) => compressImageToDataUrl(f))
      );
      setVcAttachments((prev) => [...prev, ...compressed].slice(0, 8));
    } catch (err) {
      setVcError(
        err instanceof Error ? err.message : "Gagal memproses foto bukti."
      );
    } finally {
      e.target.value = "";
    }
  }

  async function handleSaveVaultBalance(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVault || editBalanceSaving) return;
    if (editBalanceReason.trim().length < 3) {
      setEditBalanceError("Alasan perubahan saldo wajib diisi (min. 3 karakter).");
      return;
    }
    setEditBalanceSaving(true);
    setEditBalanceError(null);
    const res = await updatePettyCashVaultBalanceAction({
      vault_id: activeVault.id,
      new_balance: editBalanceValue || 0,
      reason: editBalanceReason,
    });
    setEditBalanceSaving(false);
    if (res.error || !res.vault) {
      setEditBalanceError(res.error || "Gagal memperbarui saldo brankas.");
      return;
    }
    setVaults((prev) =>
      prev.map((v) => (v.id === res.vault!.id ? res.vault! : v))
    );
    if (res.log) {
      setLogsByVault((prev) => ({
        ...prev,
        [activeVault.id]: [res.log!, ...(prev[activeVault.id] ?? [])],
      }));
    }
    setEditBalanceReason("");
    setShowEditBalanceModal(false);
  }

  async function handleApproveDraft(v: PettyCashVoucherWithItems) {
    const res = await approvePettyCashVoucherAction(v.id);
    if (res.success && activeVault) {
      setVouchersByVault((prev) => ({
        ...prev,
        [activeVault.id]: (prev[activeVault.id] ?? []).map((x) =>
          x.id === v.id ? { ...x, status: "APPROVED" } : x
        ),
      }));
    }
  }

  async function handleCopySignLink(v: PettyCashVoucherWithItems) {
    let token = v.sign_token;
    if (!token) {
      const res = await ensurePettyCashSignTokenAction(v.id);
      if (!res.token) return;
      token = res.token;
      if (activeVault) {
        setVouchersByVault((prev) => ({
          ...prev,
          [activeVault.id]: (prev[activeVault.id] ?? []).map((x) =>
            x.id === v.id ? { ...x, sign_token: token } : x
          ),
        }));
      }
    }
    const url = `${window.location.origin}/sign/petty-cash/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSignId(v.id);
      setTimeout(() => setCopiedSignId((cur) => (cur === v.id ? null : cur)), 2500);
    } catch {
      window.prompt("Salin link tanda tangan berikut:", url);
    }
  }

  async function handleSaveQuickCreatorSig(e: React.FormEvent) {
    e.preventDefault();
    if (!signingCreatorVoucher || quickCreatorSaving) return;
    setQuickCreatorSaving(true);
    const res = await saveCreatorSignatureAction({
      voucherId: signingCreatorVoucher.id,
      creatorName: quickCreatorName,
      signatureDataUrl: quickCreatorSig,
    });
    setQuickCreatorSaving(false);
    if (res.success && activeVault) {
      setVouchersByVault((prev) => ({
        ...prev,
        [activeVault.id]: (prev[activeVault.id] ?? []).map((x) =>
          x.id === signingCreatorVoucher.id
            ? {
              ...x,
              created_by_name: quickCreatorName.trim() || x.created_by_name,
              creator_signature_data_url: quickCreatorSig,
            }
            : x
        ),
      }));
      setSigningCreatorVoucher(null);
    }
  }

  async function handleDeleteVoucher(v: PettyCashVoucherWithItems) {
    if (!confirm(`Hapus bukti "${v.voucher_no}"? Saldo berjalan akan dihitung ulang.`)) {
      return;
    }
    const res = await deletePettyCashVoucherAction(v.id);
    if (res.success && activeVault) {
      setVouchersByVault((prev) => ({
        ...prev,
        [activeVault.id]: (prev[activeVault.id] ?? []).filter((x) => x.id !== v.id),
      }));
    }
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
      setSettingsError("Format logo untuk PDF harus PNG atau JPG.");
      return;
    }
    if (file.size > 600_000) {
      setSettingsError("Ukuran file logo maksimal 600KB.");
      return;
    }
    setSettingsError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftSettings((prev) => ({ ...prev, logo_data_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSavePdfSettings(e: React.FormEvent) {
    e.preventDefault();
    if (settingsSaving) return;
    setSettingsSaving(true);
    setSettingsSavedMsg(null);
    setSettingsError(null);
    const res = await savePettyCashPdfSettingsAction({
      company_name: draftSettings.company_name,
      tagline: draftSettings.tagline,
      logo_data_url: draftSettings.logo_data_url,
      show_logo: draftSettings.show_logo,
      address: draftSettings.address,
      contact_info: draftSettings.contact_info,
      npwp: draftSettings.npwp,
      footer_note: draftSettings.footer_note,
      show_footer: draftSettings.show_footer,
      paper_size: draftSettings.paper_size,
      orientation: draftSettings.orientation,
      style_preset: draftSettings.style_preset,
      show_budget_code: draftSettings.show_budget_code,
      show_classification: draftSettings.show_classification,
      min_voucher_rows: draftSettings.min_voucher_rows,
      created_by_label: draftSettings.created_by_label,
      approved_by_label: draftSettings.approved_by_label,
    });

    if (
      activeVault &&
      draftVaultName.trim() &&
      draftVaultName.trim() !== activeVault.name
    ) {
      const vRes = await updatePettyCashVaultAction({
        vault_id: activeVault.id,
        name: draftVaultName.trim(),
      });
      if (vRes.error || !vRes.vault) {
        setSettingsSaving(false);
        setSettingsError(vRes.error || "Gagal memperbarui nama brankas.");
        return;
      }
      setVaults((prev) =>
        prev.map((v) => (v.id === vRes.vault!.id ? vRes.vault! : v))
      );
    }

    setSettingsSaving(false);
    if (res.error || !res.settings) {
      setSettingsError(res.error || "Gagal menyimpan pengaturan PDF.");
      return;
    }
    setSettings(res.settings);
    setDraftSettings(res.settings);
    setSettingsSavedMsg("Pengaturan identitas & layout PDF tersimpan.");
  }

  const ledgerExportParams = new URLSearchParams({
    mode: "ledger",
    vaultId: selectedVaultId,
    q: search,
    direction: filterDirection,
    classification: filterClass,
    dateFrom,
    dateTo,
  }).toString();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#CFEAE0] text-[#131B2B] text-[10px] font-bold mb-1.5">
            PRO MODUL
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#131B2B]">
            Petty Cash & Bukti Kas PDF
          </h1>
          <p className="text-sm text-[#2F4A63]/80 mt-0.5">
            Kelola kas kecil brankas operasional dengan saldo berjalan otomatis
            dan cetak bukti PDF sesuai identitas perusahaan Anda.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDraftSettings(settings);
              setDraftVaultName(activeVault?.name ?? "");
              setSettingsSavedMsg(null);
              setSettingsError(null);
              setShowPdfSettingsModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-white text-[#2F4A63] hover:bg-[#A6C8E2]/20 text-xs font-semibold cursor-pointer"
          >
            <Settings2 className="w-4 h-4 shrink-0" />
            <span>Pengaturan PDF</span>
          </button>

          {activeVault && (
            <a
              href={`/api/petty-cash/export?${ledgerExportParams}`}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#5B91A3] text-white hover:bg-[#2F4A63] text-xs font-semibold"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>Export Rekap PDF</span>
            </a>
          )}

          <button
            type="button"
            onClick={openCreateVaultModal}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#A6C8E2]/25 text-[#2F4A63] hover:bg-[#A6C8E2]/45 text-xs font-semibold cursor-pointer"
          >
            <Vault className="w-4 h-4 shrink-0" />
            <span>+ Brankas</span>
          </button>

          {activeVault && (
            <button
              type="button"
              onClick={openCreateVoucher}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2F4A63] text-white hover:bg-[#131B2B] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Catat Bukti Kas</span>
            </button>
          )}
        </div>
      </div>

      {/* Vault Selector or Empty State */}
      {vaults.length === 0 ? (
        <div className="bg-white border border-dashed border-[#A6C8E2] rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center mx-auto">
            <Banknote className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[#131B2B]">
            Belum ada Brankas Petty Cash
          </h3>
          <p className="text-sm text-[#2F4A63]/75 max-w-md mx-auto">
            Buat brankas kas kecil pertama Anda (misalnya <strong>Brankas OPS</strong>)
            beserta saldo awalnya untuk mulai mencatat mutasi dan mencetak PDF Bukti Petty Cash.
          </p>
          <button
            type="button"
            onClick={openCreateVaultModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Brankas Pertama
          </button>
        </div>
      ) : (
        <>
          {/* Vault Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {vaults.map((v) => {
              const active = v.id === selectedVaultId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVaultId(v.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${active
                      ? "bg-[#2F4A63] text-white border-[#2F4A63]"
                      : "bg-white text-[#2F4A63] border-[#A6C8E2] hover:bg-[#A6C8E2]/20"
                    }`}
                >
                  <Vault className="w-3.5 h-3.5" />
                  <span>{v.name}</span>
                </button>
              );
            })}
            {activeVault && (
              <button
                type="button"
                onClick={() => openEditVaultModal(activeVault)}
                title="Ubah Nama & Keterangan Brankas Aktif"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] hover:bg-[#A6C8E2]/30 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Nama Brankas</span>
              </button>
            )}
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-1">
                <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#5B91A3]">
                  Saldo Awal Brankas
                </p>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditBalanceValue(String(ledger.openingBalance));
                      setEditBalanceReason("");
                      setEditBalanceError(null);
                      setShowEditBalanceModal(true);
                    }}
                    title="Edit Saldo Brankas"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#A6C8E2]/30 text-[#2F4A63] hover:bg-[#A6C8E2]/55 text-[10px] font-semibold cursor-pointer"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVaultLogsModal(true)}
                    title="Log Perubahan Saldo"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-[#2F4A63] hover:bg-slate-200 text-[10px] font-semibold cursor-pointer"
                  >
                    <History className="w-2.5 h-2.5" />
                    Log
                  </button>
                </div>
              </div>
              <p className="text-sm sm:text-xl font-bold text-[#131B2B] tabular-nums truncate">
                Rp {formatCurrency(displayedSummary.openingBalance)}
              </p>
            </div>
            <div className="bg-white border border-[#B7D894] bg-[#CFEAE0]/20 rounded-2xl p-3.5 sm:p-5">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#2F4A63]">
                Total Kas Masuk{hasAnyFilter ? " (Filter)" : ""}
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#2F4A63] mt-1 tabular-nums truncate">
                Rp {formatCurrency(displayedSummary.totalIn)}
              </p>
            </div>
            <div className="bg-white border border-[#8E1523]/30 bg-[#8E1523]/5 rounded-2xl p-3.5 sm:p-5">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#8E1523]">
                Total Kas Keluar{hasAnyFilter ? " (Filter)" : ""}
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#8E1523] mt-1 tabular-nums truncate">
                Rp {formatCurrency(displayedSummary.totalOut)}
              </p>
            </div>
            <div className="bg-white border border-[#619DC6] bg-[#A6C8E2]/20 rounded-2xl p-3.5 sm:p-5">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#131B2B]">
                Saldo Akhir Brankas{hasAnyFilter ? " (Filter)" : ""}
              </p>
              <p className="text-sm sm:text-xl font-bold text-[#131B2B] mt-1 tabular-nums truncate">
                Rp {formatCurrency(displayedSummary.closingBalance)}
              </p>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3 sm:p-4 space-y-2.5">
            {/* Row 1: Search + Mobile Filter Toggle + Desktop Date Range */}
            <div className="flex items-center gap-2 md:grid md:grid-cols-12 md:gap-3">
              <div className="relative flex-1 md:col-span-6">
                <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari no. bukti, deskripsi, kode anggaran..."
                  className="w-full h-9 pl-9 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] placeholder:text-slate-400 focus:outline-none focus:border-[#2F4A63]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Hapus pencarian"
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
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${showMobileFilters || activeFilterCount > 0
                        ? "bg-white text-[#2F4A63]"
                        : "bg-[#2F4A63] text-white"
                      }`}
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <div className="hidden md:flex md:col-span-6 items-center gap-2">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  title="Dari Tanggal"
                  className="h-9 flex-1 min-w-0 px-2.5 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63]"
                />
                <span className="text-xs font-medium text-[#5B91A3] shrink-0">
                  s/d
                </span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  title="Sampai Tanggal"
                  className="h-9 flex-1 min-w-0 px-2.5 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63]"
                />
              </div>
            </div>

            {/* Row 2: Dropdown Filters (+ Mobile Date Range & Reset) */}
            <div
              className={`${showMobileFilters ? "grid" : "hidden"
                } md:grid grid-cols-2 md:grid-cols-12 gap-2 md:gap-3 pt-1 md:pt-0`}
            >
              <div className="relative col-span-1 md:col-span-3">
                <Filter className="w-3.5 h-3.5 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={filterDirection}
                  onChange={(e) =>
                    setFilterDirection(
                      e.target.value as "ALL" | PettyCashDirection
                    )
                  }
                  className="w-full h-9 appearance-none pl-8 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="ALL">Semua Mutasi</option>
                  <option value="OUT">Kas Keluar</option>
                  <option value="IN">Kas Masuk</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative col-span-1 md:col-span-3">
                <select
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(
                      e.target.value as "ALL" | PettyCashVoucherStatus
                    )
                  }
                  className="w-full h-9 appearance-none pl-3 pr-8 rounded-xl border border-[#A6C8E2] text-xs bg-white font-semibold text-[#2F4A63] focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="APPROVED">Disetujui</option>
                  <option value="DRAFT">Draft ({ledger.draftCount})</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div
                className={`relative col-span-2 ${hasAnyFilter ? "md:col-span-4" : "md:col-span-6"
                  }`}
              >
                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="w-full h-9 appearance-none pl-3 pr-8 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white focus:outline-none focus:border-[#2F4A63] cursor-pointer"
                >
                  <option value="ALL">Semua Klasifikasi</option>
                  {ACCOUNT_CLASSIFICATIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#5B91A3] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="col-span-2 grid grid-cols-2 gap-2 md:hidden">
                <div>
                  <label className="block text-[10px] font-semibold text-[#5B91A3] mb-1">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#5B91A3] mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl border border-[#A6C8E2] text-xs text-[#131B2B] bg-white"
                  />
                </div>
              </div>

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="col-span-2 md:col-span-2 h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] hover:bg-[#A6C8E2]/25 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {filteredRows.length === 0 ? (
              <div className="bg-white border border-[#A6C8E2]/60 rounded-2xl p-8 text-center text-xs text-slate-400">
                Belum ada mutasi petty cash yang sesuai filter.
              </div>
            ) : (
              filteredRows.map((r) => (
                <div
                  key={r.id}
                  className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono font-bold text-[#131B2B]">
                        {r.voucher_no}
                      </p>
                      <p className="text-[11px] text-[#5B91A3]">
                        {formatDateShort(r.voucher_date)} •{" "}
                        {r.account_classification || "Tanpa Akun"}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.direction === "IN"
                          ? "bg-[#CFEAE0] text-[#131B2B]"
                          : "bg-[#8E1523]/10 text-[#8E1523]"
                        }`}
                    >
                      {r.direction === "IN" ? "Masuk" : "Keluar"}
                    </span>
                  </div>

                  <p className="text-xs text-[#2F4A63] font-medium">
                    {r.general_description}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">
                        Nominal ({r.items.length} item)
                      </span>
                      <span
                        className={`font-bold tabular-nums ${r.direction === "IN" ? "text-[#2F4A63]" : "text-[#8E1523]"
                          }`}
                      >
                        Rp {formatCurrency(r.total_amount)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">
                        Saldo Berjalan
                      </span>
                      <span className="font-bold text-[#131B2B] tabular-nums">
                        {r.running_balance !== null
                          ? `Rp ${formatCurrency(r.running_balance)}`
                          : "Draft (belum dihitung)"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    {r.status === "DRAFT" && (
                      <button
                        type="button"
                        onClick={() => void handleApproveDraft(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Setujui
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSigningCreatorVoucher(r);
                        setQuickCreatorName(r.created_by_name ?? "");
                        setQuickCreatorSig(r.creator_signature_data_url ?? null);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${r.creator_signature_data_url
                          ? "bg-[#CFEAE0] text-[#131B2B]"
                          : "bg-slate-100 text-[#2F4A63]"
                        }`}
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      {r.creator_signature_data_url ? "TTD Pembuat ✓" : "TTD Pembuat"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopySignLink(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] text-xs font-semibold cursor-pointer"
                    >
                      {copiedSignId === r.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      {copiedSignId === r.id ? "Link Disalin ✓" : "Kirim Link Tujuan"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintingVoucher(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#CFEAE0] text-[#131B2B] text-xs font-semibold cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditVoucher(r)}
                      className="p-1.5 rounded-xl text-[#2F4A63] hover:bg-[#A6C8E2]/30 cursor-pointer"
                      title="Edit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteVoucher(r)}
                      className="p-1.5 rounded-xl text-slate-400 hover:text-[#8E1523] hover:bg-red-50 cursor-pointer"
                      title="Hapus"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden md:block bg-white border border-[#A6C8E2]/80 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F8FB] border-b border-[#A6C8E2]/60 text-[#2F4A63] font-semibold uppercase">
                  <tr>
                    <th className="px-3 py-3 text-center">No</th>
                    <th className="px-3 py-3">Tanggal</th>
                    <th className="px-3 py-3">No. Bukti</th>
                    <th className="px-3 py-3">Deskripsi</th>
                    <th className="px-3 py-3">Kode Anggaran</th>
                    <th className="px-3 py-3">Akun</th>
                    <th className="px-3 py-3 text-right">Masuk</th>
                    <th className="px-3 py-3 text-right">Keluar</th>
                    <th className="px-3 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-10 text-center text-slate-400"
                      >
                        Belum ada transaksi petty cash yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((r) => (
                      <tr
                        key={r.id}
                        className={`hover:bg-[#F4F8FB]/70 ${r.status === "DRAFT" ? "bg-amber-50/40" : ""
                          }`}
                      >
                        <td className="px-3 py-3 text-center tabular-nums text-slate-500">
                          {r.status === "DRAFT" ? "-" : r.row_index}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {formatDateShort(r.voucher_date)}
                        </td>
                        <td className="px-3 py-3 font-mono font-semibold text-[#131B2B] whitespace-nowrap">
                          <span>{r.voucher_no}</span>
                          {r.status === "DRAFT" && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-sans font-bold">
                              DRAFT
                            </span>
                          )}
                          {r.approver_signature_data_url && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#CFEAE0] text-[#131B2B] text-[9px] font-sans font-bold">
                              TTD ✓
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 max-w-[240px]">
                          <p className="font-medium text-[#131B2B] truncate">
                            {r.general_description}
                          </p>
                          <p className="text-[11px] text-[#5B91A3] truncate">
                            {r.items.length} rincian item
                            {(r.attachments?.length ?? 0) > 0
                              ? ` • ${r.attachments!.length} foto`
                              : ""}
                            {r.notes ? ` • ${r.notes}` : ""}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-[#2F4A63]">
                          {r.budget_code || "-"}
                        </td>
                        <td className="px-3 py-3 text-[#2F4A63]">
                          {r.account_classification || "-"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-[#2F4A63] font-semibold">
                          {r.amount_in > 0 ? `Rp ${formatCurrency(r.amount_in)}` : "-"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-[#8E1523] font-semibold">
                          {r.amount_out > 0 ? `Rp ${formatCurrency(r.amount_out)}` : "-"}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-bold text-[#131B2B]">
                          {r.running_balance !== null
                            ? `Rp ${formatCurrency(r.running_balance)}`
                            : "-"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {r.status === "DRAFT" && (
                              <button
                                type="button"
                                onClick={() => void handleApproveDraft(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white hover:bg-[#131B2B] font-semibold cursor-pointer"
                                title="Setujui Draft"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSigningCreatorVoucher(r);
                                setQuickCreatorName(r.created_by_name ?? "");
                                setQuickCreatorSig(
                                  r.creator_signature_data_url ?? null
                                );
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${r.creator_signature_data_url
                                  ? "bg-[#CFEAE0]/70 text-[#131B2B] hover:bg-[#CFEAE0]"
                                  : "bg-slate-100 text-[#2F4A63] hover:bg-slate-200"
                                }`}
                              title="Tanda tangan langsung sebagai Pembuat dokumen"
                            >
                              <PenLine className="w-3.5 h-3.5" />
                              {r.creator_signature_data_url
                                ? "TTD Pembuat ✓"
                                : "TTD Pembuat"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopySignLink(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#A6C8E2]/30 text-[#2F4A63] hover:bg-[#A6C8E2]/55 font-semibold cursor-pointer"
                              title="Salin link untuk diserahkan ke pihak Tujuan / Penyetuju"
                            >
                              {copiedSignId === r.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Share2 className="w-3.5 h-3.5" />
                              )}
                              {copiedSignId === r.id
                                ? "Link Tujuan Disalin ✓"
                                : "Kirim Link Tujuan"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintingVoucher(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#CFEAE0] text-[#131B2B] hover:bg-[#B7D894]/70 font-semibold cursor-pointer"
                              title="Cetak Bukti Petty Cash PDF"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditVoucher(r)}
                              className="p-1 rounded-lg text-[#2F4A63] hover:bg-[#A6C8E2]/30 cursor-pointer"
                              title="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteVoucher(r)}
                              className="p-1 rounded-lg text-slate-400 hover:text-[#8E1523] hover:bg-red-50 cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </>
      )}

      {/* MODAL: BUAT / EDIT BRANKAS */}
      {showVaultModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#131B2B]">
                {editingVaultId ? "Edit Brankas Petty Cash" : "Buat Brankas Petty Cash"}
              </h2>
              <button
                type="button"
                onClick={() => setShowVaultModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateVault} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Nama Brankas *
                </label>
                <input
                  required
                  value={vaultName}
                  onChange={(e) => setVaultName(e.target.value)}
                  placeholder="cth. Kas Kecil / Brankas OPS Bu Ghina"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
                <p className="text-[11px] text-[#5B91A3] mt-1">
                  Judul cetak PDF:{" "}
                  <strong className="text-[#131B2B]">
                    RINCIAN PENGELUARAN {(vaultName.trim() || "...").toUpperCase()}
                  </strong>
                </p>
              </div>
              {!editingVaultId && (
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Saldo Awal (Rp) *
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={formatDots(vaultOpening.replace(".", ","))}
                    onChange={(e) => setVaultOpening(parseDots(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm tabular-nums"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Keterangan (Opsional)
                </label>
                <input
                  value={vaultDesc}
                  onChange={(e) => setVaultDesc(e.target.value)}
                  placeholder="cth. Kas operasional kantor 2026"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>
              {vaultError && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {vaultError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVaultModal(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={vaultSaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {vaultSaving ? "Menyimpan..." : "Simpan Brankas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CATAT / EDIT VOUCHER BUKTI PETTY CASH */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#131B2B]">
                {editingVoucherId
                  ? "Edit Bukti Petty Cash"
                  : "Catat Bukti Petty Cash"}
              </h2>
              <button
                type="button"
                onClick={() => setShowVoucherModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Nomor Bukti *
                  </label>
                  <input
                    required
                    value={vcNo}
                    onChange={(e) => setVcNo(e.target.value)}
                    placeholder="cth. KK-PCBO - 03091"
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Tanggal *
                  </label>
                  <input
                    required
                    type="date"
                    value={vcDate}
                    onChange={(e) => setVcDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Jenis Mutasi *
                  </label>
                  <select
                    value={vcDirection}
                    onChange={(e) =>
                      setVcDirection(e.target.value as PettyCashDirection)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm bg-white font-semibold"
                  >
                    <option value="OUT">Kas Keluar (Pengeluaran)</option>
                    <option value="IN">Kas Masuk (Pengisian)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Deskripsi Umum / Keperluan *
                </label>
                <input
                  required
                  value={vcDesc}
                  onChange={(e) => setVcDesc(e.target.value)}
                  placeholder="cth. Dikeluarkan untuk kebutuhan Operasional perusahaan"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Kode Anggaran
                  </label>
                  <input
                    value={vcBudgetCode}
                    onChange={(e) => setVcBudgetCode(e.target.value)}
                    placeholder="cth. OPS-01"
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Klasifikasi Akun
                  </label>
                  <select
                    value={vcClassification}
                    onChange={(e) =>
                      setVcClassification(
                        e.target.value as AccountClassification | ""
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm bg-white"
                  >
                    <option value="">-- Pilih Akun --</option>
                    {ACCOUNT_CLASSIFICATIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Status
                  </label>
                  <select
                    value={vcStatus}
                    onChange={(e) =>
                      setVcStatus(e.target.value as PettyCashVoucherStatus)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm bg-white"
                  >
                    <option value="APPROVED">Disetujui</option>
                    <option value="DRAFT">Draft</option>
                  </select>
                </div>
              </div>

              {/* Multi-item Rincian */}
              <div className="rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#131B2B]">
                    Rincian Item / Pembelian *
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setVcItems((prev) => [
                        ...prev,
                        { description: "", amount: "" },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2F4A63] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Baris
                  </button>
                </div>

                {vcItems.map((it, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      required
                      value={it.description}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVcItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, description: val } : row
                          )
                        );
                      }}
                      placeholder={`Deskripsi item #${idx + 1}`}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#A6C8E2] bg-white text-xs"
                    />
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      value={formatDots(it.amount.replace(".", ","))}
                      onChange={(e) => {
                        const val = parseDots(e.target.value);
                        setVcItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, amount: val } : row
                          )
                        );
                      }}
                      placeholder="Nominal"
                      className="w-32 sm:w-40 px-2.5 py-1.5 rounded-lg border border-[#A6C8E2] bg-white text-xs text-right tabular-nums"
                    />
                    {vcItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setVcItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#8E1523]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                <div className="flex items-center justify-between pt-2 border-t border-[#A6C8E2]/60 text-xs">
                  <span className="italic text-[#5B91A3] truncate pr-2">
                    {formatTerbilangRupiah(voucherFormTotal)}
                  </span>
                  <span className="font-bold text-[#131B2B] tabular-nums shrink-0">
                    Total: Rp {formatCurrency(voucherFormTotal)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    {settings.created_by_label}
                  </label>
                  <input
                    value={vcCreatedBy}
                    onChange={(e) => setVcCreatedBy(e.target.value)}
                    placeholder="Nama pembuat"
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    {settings.approved_by_label}
                  </label>
                  <input
                    value={vcApprovedBy}
                    onChange={(e) => setVcApprovedBy(e.target.value)}
                    placeholder="Nama penyetuju"
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
              </div>

              <SignaturePad
                label="Tanda Tangan Pembuat (Opsional)"
                value={vcCreatorSig}
                onChange={setVcCreatorSig}
              />

              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Keterangan Tambahan
                </label>
                <input
                  value={vcNotes}
                  onChange={(e) => setVcNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>

              {/* Lampiran Foto Bukti (Halaman 2+ PDF) */}
              <div className="rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#131B2B] block">
                      Lampiran Foto Bukti (Halaman 2+ PDF)
                    </span>
                    <span className="text-[10px] text-[#5B91A3]">
                      Otomatis dicetak di halaman berikutnya saat Export PDF (maks 8 foto).
                    </span>
                  </div>
                  {vcAttachments.length < 8 && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#A6C8E2] text-[#2F4A63] text-xs font-semibold cursor-pointer hover:bg-[#A6C8E2]/25 shrink-0">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Tambah Foto</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg"
                        multiple
                        className="hidden"
                        onChange={(e) => void handleAttachmentsUpload(e)}
                      />
                    </label>
                  )}
                </div>

                {vcAttachments.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {vcAttachments.map((src, idx) => (
                      <div
                        key={idx}
                        className="relative group rounded-lg overflow-hidden border border-[#A6C8E2] bg-white aspect-square"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={`Bukti #${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setVcAttachments((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="absolute top-1 right-1 p-1 rounded-full bg-[#131B2B]/80 text-white hover:bg-[#8E1523] cursor-pointer"
                          title="Hapus foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#131B2B]/75 text-white text-[9px] font-semibold">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {vcError && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {vcError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={vcSaving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {vcSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingVoucherId ? "Simpan Perubahan" : "Simpan Bukti Kas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PENGATURAN IDENTITAS & LAYOUT PDF + LIVE PREVIEW */}
      {showPdfSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-5xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#131B2B]">
                  Pengaturan Identitas & Layout PDF Petty Cash
                </h2>
                <p className="text-xs text-[#5B91A3]">
                  Sesuaikan kop perusahaan, logo, ukuran kertas, gaya cetak, dan lihat pratinjau langsung di sebelah kanan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfSettingsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Settings Form */}
              <form onSubmit={handleSavePdfSettings} className="space-y-3 text-xs">
                {activeVault && (
                  <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#A6C8E2]/80 space-y-1">
                    <label className="block font-semibold text-[#131B2B]">
                      Nama Brankas Aktif (Muncul di Judul PDF) *
                    </label>
                    <input
                      required
                      value={draftVaultName}
                      onChange={(e) => setDraftVaultName(e.target.value)}
                      placeholder="cth. Kas Kecil / Brankas OPS"
                      className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] bg-white text-sm"
                    />
                    <p className="text-[11px] text-[#5B91A3]">
                      Header PDF:{" "}
                      <strong className="text-[#131B2B]">
                        RINCIAN PENGELUARAN{" "}
                        {(draftVaultName.trim() || activeVault.name).toUpperCase()}
                      </strong>
                    </p>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[#131B2B] mb-1">
                    Nama Perusahaan *
                  </label>
                  <input
                    required
                    value={draftSettings.company_name}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        company_name: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#131B2B] mb-1">
                    Tagline / Slogan
                  </label>
                  <input
                    value={draftSettings.tagline ?? ""}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, tagline: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Logo Perusahaan (PNG/JPG)
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] font-semibold cursor-pointer hover:bg-[#A6C8E2]/25 w-full justify-center">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{draftSettings.logo_data_url ? "Ganti Logo" : "Upload Logo"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                    </label>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#131B2B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftSettings.show_logo}
                        onChange={(e) =>
                          setDraftSettings((p) => ({
                            ...p,
                            show_logo: e.target.checked,
                          }))
                        }
                      />
                      Tampilkan Logo di PDF
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#131B2B] mb-1">
                    Alamat Kantor
                  </label>
                  <input
                    value={draftSettings.address ?? ""}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, address: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Kontak (Telp / Email)
                    </label>
                    <input
                      value={draftSettings.contact_info ?? ""}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          contact_info: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      NPWP (Opsional)
                    </label>
                    <input
                      value={draftSettings.npwp ?? ""}
                      onChange={(e) =>
                        setDraftSettings((p) => ({ ...p, npwp: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Kertas
                    </label>
                    <select
                      value={draftSettings.paper_size}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          paper_size: e.target.value as PettyCashPaperSize,
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#A6C8E2] bg-white"
                    >
                      <option value="A4">A4</option>
                      <option value="A5">A5</option>
                      <option value="LETTER">Letter</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Orientasi
                    </label>
                    <select
                      value={draftSettings.orientation}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          orientation: e.target.value as PettyCashOrientation,
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#A6C8E2] bg-white"
                    >
                      <option value="PORTRAIT">Portrait</option>
                      <option value="LANDSCAPE">Landscape</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Gaya Cetak
                    </label>
                    <select
                      value={draftSettings.style_preset}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          style_preset: e.target.value as PettyCashStylePreset,
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#A6C8E2] bg-white"
                    >
                      <option value="INK_FRIENDLY">Ink-Friendly (Hemat Tinta)</option>
                      <option value="ACCENT_BLUE">Aksen Biru</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Min. Baris Voucher
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={draftSettings.min_voucher_rows}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          min_voucher_rows: Math.min(20, Math.max(1, Number(e.target.value) || 6)),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Label Pembuat
                    </label>
                    <input
                      value={draftSettings.created_by_label}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          created_by_label: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#131B2B] mb-1">
                      Label Penyetuju
                    </label>
                    <input
                      value={draftSettings.approved_by_label}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          approved_by_label: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.show_budget_code}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          show_budget_code: e.target.checked,
                        }))
                      }
                    />
                    Tampilkan Kode Anggaran
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.show_classification}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          show_classification: e.target.checked,
                        }))
                      }
                    />
                    Tampilkan Klasifikasi Akun
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.show_footer}
                      onChange={(e) =>
                        setDraftSettings((p) => ({
                          ...p,
                          show_footer: e.target.checked,
                        }))
                      }
                    />
                    Tampilkan Footer
                  </label>
                </div>

                {draftSettings.show_footer && (
                  <input
                    value={draftSettings.footer_note ?? ""}
                    onChange={(e) =>
                      setDraftSettings((p) => ({
                        ...p,
                        footer_note: e.target.value,
                      }))
                    }
                    placeholder="Catatan footer dokumen"
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
                  />
                )}

                {settingsSavedMsg && (
                  <p className="text-xs font-semibold text-[#131B2B] bg-[#CFEAE0] px-3 py-2 rounded-xl">
                    {settingsSavedMsg}
                  </p>
                )}
                {settingsError && (
                  <p className="text-xs font-semibold text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-xl">
                    {settingsError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPdfSettingsModal(false)}
                    className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                  >
                    {settingsSaving ? "Menyimpan..." : "Simpan Pengaturan"}
                  </button>
                </div>
              </form>

              {/* Right: Live Preview */}
              <div className="rounded-2xl bg-slate-100 border border-[#A6C8E2]/60 p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#2F4A63]">
                    Live Preview ({draftSettings.paper_size} • {draftSettings.orientation})
                  </span>
                </div>

                <div
                  className={`bg-white rounded-lg shadow-sm border p-5 text-[11px] space-y-3 ${draftSettings.style_preset === "ACCENT_BLUE"
                      ? "border-[#A6C8E2]"
                      : "border-slate-400"
                    }`}
                >
                  {/* Kop */}
                  <div
                    className={`flex items-center gap-3 pb-2.5 border-b-2 ${draftSettings.style_preset === "ACCENT_BLUE"
                        ? "border-[#2F4A63]"
                        : "border-slate-800"
                      }`}
                  >
                    {draftSettings.show_logo && draftSettings.logo_data_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={draftSettings.logo_data_url}
                        alt="Logo"
                        className="h-10 w-auto object-contain"
                      />
                    )}
                    <div>
                      <p className="font-bold text-sm text-[#131B2B]">
                        {draftSettings.company_name || "NAMA PERUSAHAAN"}
                      </p>
                      {draftSettings.tagline && (
                        <p className="italic text-[10px] text-slate-500">
                          {draftSettings.tagline}
                        </p>
                      )}
                      {(draftSettings.address || draftSettings.contact_info) && (
                        <p className="text-[9px] text-slate-500">
                          {[draftSettings.address, draftSettings.contact_info]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="text-center font-bold text-xs tracking-wide">
                    RINCIAN PENGELUARAN{" "}
                    {(
                      draftVaultName.trim() ||
                      activeVault?.name ||
                      "KAS KECIL"
                    ).toUpperCase()}
                  </p>

                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    <p>Tanggal: 03-Dec-26</p>
                    <p className="text-right">Nomor: KK-PCBO - 03091</p>
                  </div>

                  {/* Mini Table */}
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr
                        className={
                          draftSettings.style_preset === "ACCENT_BLUE"
                            ? "bg-[#D9E8F5]"
                            : "bg-slate-200"
                        }
                      >
                        <th className="border border-slate-400 px-1.5 py-1 w-7">NO</th>
                        <th className="border border-slate-400 px-2 py-1 text-left">
                          DESKRIPSI BARANG / PEMBELIAN
                        </th>
                        <th className="border border-slate-400 px-2 py-1 text-right w-24">
                          NOMINAL
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 px-1.5 py-1 text-center">1</td>
                        <td className="border border-slate-300 px-2 py-1">ATK & Kertas HVS</td>
                        <td className="border border-slate-300 px-2 py-1 text-right">Rp 250.000,00</td>
                      </tr>
                      {Array.from({
                        length: Math.max(0, Math.min(4, draftSettings.min_voucher_rows - 1)),
                      }).map((_, i) => (
                        <tr key={i}>
                          <td className="border border-slate-300 px-1.5 py-1">&nbsp;</td>
                          <td className="border border-slate-300 px-2 py-1">&nbsp;</td>
                          <td className="border border-slate-300 px-2 py-1">&nbsp;</td>
                        </tr>
                      ))}
                      <tr
                        className={
                          draftSettings.style_preset === "ACCENT_BLUE"
                            ? "bg-[#CFEAE0] font-bold"
                            : "bg-slate-100 font-bold"
                        }
                      >
                        <td className="border border-slate-400 px-2 py-1" colSpan={2}>
                          TOTAL
                        </td>
                        <td className="border border-slate-400 px-2 py-1 text-right">
                          Rp 250.000,00
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="grid grid-cols-2 pt-3 text-center text-[10px]">
                    <div>
                      <p>{draftSettings.created_by_label}</p>
                      <div className="h-8" />
                      <p className="font-semibold">( ........................ )</p>
                    </div>
                    <div>
                      <p>{draftSettings.approved_by_label}</p>
                      <div className="h-8" />
                      <p className="font-semibold">( ........................ )</p>
                    </div>
                  </div>

                  {draftSettings.show_footer && (
                    <p className="text-[9px] text-slate-400 pt-2 border-t border-slate-100">
                      {draftSettings.footer_note}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT SALDO BRANKAS (WAJIB ALASAN & TERCATAT DI LOG) */}
      {showEditBalanceModal && activeVault && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#131B2B]">
                Edit Saldo Awal Brankas
              </h2>
              <button
                type="button"
                onClick={() => setShowEditBalanceModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5B91A3] mb-3">
              Brankas: <strong className="text-[#131B2B]">{activeVault.name}</strong>{" "}
              • Saldo saat ini:{" "}
              <strong className="text-[#131B2B]">
                Rp {formatCurrency(ledger.openingBalance)}
              </strong>
            </p>
            <form onSubmit={handleSaveVaultBalance} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Saldo Awal Baru (Rp) *
                </label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={formatDots(editBalanceValue.replace(".", ","))}
                  onChange={(e) => setEditBalanceValue(parseDots(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Alasan Perubahan Saldo *
                </label>
                <textarea
                  required
                  rows={3}
                  value={editBalanceReason}
                  onChange={(e) => setEditBalanceReason(e.target.value)}
                  placeholder="cth. Penyesuaian hasil cash opname fisik brankas per 3 Desember 2026"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
                />
              </div>
              {editBalanceError && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {editBalanceError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditBalanceModal(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editBalanceSaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {editBalanceSaving ? "Menyimpan..." : "Simpan & Catat Log"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RIWAYAT LOG PERUBAHAN SALDO BRANKAS */}
      {showVaultLogsModal && activeVault && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-2xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#131B2B]">
                  Log Perubahan Saldo — {activeVault.name}
                </h2>
                <p className="text-xs text-[#5B91A3]">
                  Rekam jejak seluruh perubahan saldo awal brankas beserta alasannya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVaultLogsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(logsByVault[activeVault.id] ?? []).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">
                Belum ada riwayat perubahan saldo pada brankas ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(logsByVault[activeVault.id] ?? []).map((lg) => (
                  <div
                    key={lg.id}
                    className="rounded-xl border border-[#A6C8E2]/70 bg-[#F4F8FB] p-3.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#131B2B]">
                        {lg.user_email || "User"}
                      </span>
                      <span className="text-[11px] text-[#5B91A3]">
                        {new Date(lg.created_at).toLocaleString("id-ID")}
                      </span>
                    </div>
                    <p className="font-bold text-[#2F4A63] tabular-nums">
                      Rp {formatCurrency(lg.previous_balance)} → Rp{" "}
                      {formatCurrency(lg.new_balance)}
                    </p>
                    <p className="text-slate-700">
                      <span className="font-semibold">Alasan:</span> {lg.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: OPSI CETAK PDF VOUCHER */}
      {printingVoucher && activeVault && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#131B2B]">
                  Cetak PDF Bukti Petty Cash
                </h2>
                <p className="text-xs text-[#5B91A3] font-mono">
                  {printingVoucher.voucher_no}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrintingVoucher(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <a
                href={`/api/petty-cash/export?mode=voucher&vaultId=${activeVault.id}&voucherId=${printingVoucher.id}&includeApprover=1`}
                onClick={() => setPrintingVoucher(null)}
                className="w-full py-2.5 px-3.5 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] flex items-center justify-between"
              >
                <span>Dengan TTD yang Menyetujui</span>
                <FileDown className="w-4 h-4" />
              </a>
              <a
                href={`/api/petty-cash/export?mode=voucher&vaultId=${activeVault.id}&voucherId=${printingVoucher.id}&includeApprover=0`}
                onClick={() => setPrintingVoucher(null)}
                className="w-full py-2.5 px-3.5 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] text-xs font-semibold hover:bg-[#A6C8E2]/30 flex items-center justify-between"
              >
                <span>Tanpa TTD yang Menyetujui</span>
                <FileDown className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TANDA TANGAN CEPAT PEMBUAT */}
      {signingCreatorVoucher && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-[#131B2B]">
                  Tanda Tangan Pembuat
                </h2>
                <p className="text-xs text-[#5B91A3]">
                  Bukti:{" "}
                  <strong className="font-mono text-[#131B2B]">
                    {signingCreatorVoucher.voucher_no}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSigningCreatorVoucher(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveQuickCreatorSig} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Nama {settings.created_by_label}
                </label>
                <input
                  value={quickCreatorName}
                  onChange={(e) => setQuickCreatorName(e.target.value)}
                  placeholder="cth. Salsabila Nadzira"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>
              <SignaturePad
                label="Tanda Tangan Pembuat"
                value={quickCreatorSig}
                onChange={setQuickCreatorSig}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSigningCreatorVoucher(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={quickCreatorSaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {quickCreatorSaving ? "Menyimpan..." : "Simpan TTD Pembuat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
