"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpenCheck,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Crown,
  Gem,
  HelpCircle,
  Layers,
  Loader2,
  LogOut,
  Pencil,
  PenLine,
  Plus,
  ShieldCheck,
  Upload,
  User,
  X,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import {
  createWorkspaceAction,
  switchWorkspaceAction,
  updateWorkspaceProfileAction,
} from "@/app/actions/workspace";
import { createClient } from "@/lib/supabase/client";
import { SignaturePad } from "@/components/SignaturePad";
import { RulesManagerClient } from "@/components/RulesManagerClient";
import type { MappingRule, Workspace } from "@/types/database";

type ActiveModal =
  | null
  | "personal"
  | "workspace"
  | "signature"
  | "rules"
  | "plan";

export function ProfileSettingsClient({
  initialWorkspace,
  initialWorkspaces,
  initialRules,
  userEmail,
  isPro,
  isAdmin,
  isLocalDev,
}: {
  initialWorkspace: Workspace;
  initialWorkspaces: Workspace[];
  initialRules: MappingRule[];
  userEmail: string | undefined;
  isPro: boolean;
  isAdmin: boolean;
  isLocalDev: boolean;
}) {
  const router = useRouter();
  const [ws, setWs] = useState<Workspace>(initialWorkspace);
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  // Multi-workspace modal states
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [showCreateWs, setShowCreateWs] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [newWsLogo, setNewWsLogo] = useState<string | null>(null);
  const [creatingWs, setCreatingWs] = useState(false);
  const [switchingWsId, setSwitchingWsId] = useState<string | null>(null);

  // Personal Info form
  const [fullName, setFullName] = useState(ws.owner_full_name ?? "");
  const [jobTitle, setJobTitle] = useState(ws.owner_job_title ?? "");
  const [phone, setPhone] = useState(ws.owner_phone ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    ws.owner_avatar_data_url ?? null
  );

  // Workspace form
  const [wsName, setWsName] = useState(ws.name);
  const [wsLogo, setWsLogo] = useState<string | null>(ws.logo_data_url ?? null);

  // Signature form
  const [sigUrl, setSigUrl] = useState<string | null>(
    ws.default_signature_data_url ?? null
  );

  function showSuccess(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  function handleImageUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string | null) => void
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
      setError("Format gambar harus PNG atau JPG.");
      return;
    }
    if (file.size > 600_000) {
      setError("Ukuran gambar maksimal 600KB.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setter(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function savePersonal(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await updateWorkspaceProfileAction({
      owner_full_name: fullName,
      owner_job_title: jobTitle,
      owner_phone: phone,
      owner_avatar_data_url: avatarUrl,
    });
    setSaving(false);
    if (res.error || !res.workspace) {
      setError(res.error || "Gagal menyimpan data diri.");
      return;
    }
    setWs(res.workspace);
    setActiveModal(null);
    showSuccess("Data diri berhasil diperbarui.");
    router.refresh();
  }

  async function saveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!wsName.trim()) return;
    const targetId = editingWsId ?? ws.id;
    setSaving(true);
    setError(null);
    const res = await updateWorkspaceProfileAction({
      workspaceId: targetId,
      name: wsName,
      logo_data_url: wsLogo,
    });
    setSaving(false);
    if (res.error || !res.workspace) {
      setError(res.error || "Gagal menyimpan workspace.");
      return;
    }
    const updated = res.workspace;
    setWorkspaces((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    if (updated.id === ws.id) {
      setWs(updated);
    }
    setEditingWsId(null);
    showSuccess("Workspace & logo perusahaan diperbarui.");
    router.refresh();
  }

  async function handleSwitchWorkspace(workspaceId: string) {
    if (workspaceId === ws.id) return;
    setSwitchingWsId(workspaceId);
    setError(null);
    const res = await switchWorkspaceAction(workspaceId);
    setSwitchingWsId(null);
    if (res.error || !res.success) {
      setError(res.error || "Gagal mengganti workspace aktif.");
      return;
    }
    const target = workspaces.find((item) => item.id === workspaceId);
    if (target) {
      setWs(target);
      setWsName(target.name);
      setWsLogo(target.logo_data_url ?? null);
      showSuccess(`Workspace aktif diubah ke "${target.name}".`);
    }
    router.refresh();
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    setError(null);
    const res = await createWorkspaceAction({
      name: newWsName.trim(),
      logo_data_url: newWsLogo,
    });
    setCreatingWs(false);
    if (res.error || !res.workspace) {
      setError(res.error || "Gagal membuat workspace baru.");
      return;
    }
    const created = res.workspace;
    setWorkspaces((prev) => [...prev, created]);
    setWs(created);
    setWsName(created.name);
    setWsLogo(created.logo_data_url ?? null);
    setShowCreateWs(false);
    setNewWsName("");
    setNewWsLogo(null);
    showSuccess(`Workspace "${created.name}" dibuat & diaktifkan.`);
    router.refresh();
  }

  async function saveSignature(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await updateWorkspaceProfileAction({
      default_signature_data_url: sigUrl,
    });
    setSaving(false);
    if (res.error || !res.workspace) {
      setError(res.error || "Gagal menyimpan tanda tangan.");
      return;
    }
    setWs(res.workspace);
    setActiveModal(null);
    showSuccess("Tanda tangan default berhasil disimpan.");
    router.refresh();
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (!isLocalDev) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      await signOutAction();
    } finally {
      window.location.assign("/login");
    }
  }

  const displayName =
    ws.owner_full_name?.trim() || ws.name || "Pengguna AnyConverter";
  const initials = displayName
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="max-w-xl mx-auto space-y-6 pb-8">
      {toast && (
        <div className="rounded-xl bg-[#CFEAE0] border border-[#B7D894] text-[#131B2B] px-4 py-2.5 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#2F4A63] shrink-0" />
          {toast}
        </div>
      )}

      {/* Top Profile Card (inspired by reference image) */}
      <div className="relative pb-5">
        <div className="relative overflow-hidden bg-white border border-[#A6C8E2]/80 rounded-3xl px-6 pt-6 pb-10 text-center shadow-xs">
          {/* Decorative Corner Shapes */}
          <div
            aria-hidden="true"
            className="absolute -top-8 -left-8 w-28 h-28 rounded-full bg-[#619DC6]/25 border border-[#619DC6]/30"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-[#CFEAE0]/70 border border-[#5B91A3]/20"
          />

          <p className="relative text-xs font-semibold uppercase tracking-widest text-[#5B91A3] mb-4">
            Profile
          </p>

          {/* Avatar */}
          <div className="relative w-20 h-20 mx-auto rounded-full bg-[#2F4A63] text-white flex items-center justify-center overflow-hidden border-4 border-white shadow-md">
            {ws.owner_avatar_data_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={ws.owner_avatar_data_url}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xl font-bold tracking-wide">
                {initials || "AC"}
              </span>
            )}
          </div>

          <h1 className="relative mt-3 text-lg font-bold text-[#131B2B]">
            {displayName}
          </h1>
          <p className="relative text-xs text-[#5B91A3] mt-0.5">
            {userEmail || "-"}
          </p>
          {ws.owner_job_title && (
            <p className="relative text-[11px] font-medium text-[#2F4A63] mt-1">
              {ws.owner_job_title}
            </p>
          )}
        </div>

        {/* Floating Edit Button */}
        <button
          type="button"
          onClick={() => {
            setFullName(ws.owner_full_name ?? "");
            setJobTitle(ws.owner_job_title ?? "");
            setPhone(ws.owner_phone ?? "");
            setAvatarUrl(ws.owner_avatar_data_url ?? null);
            setError(null);
            setActiveModal("personal");
          }}
          title="Edit Data Diri"
          className="absolute left-1/2 -translate-x-1/2 bottom-0 w-11 h-11 rounded-full bg-[#2F4A63] text-white hover:bg-[#131B2B] shadow-lg border-4 border-[#F4F8FB] flex items-center justify-center transition-colors cursor-pointer"
        >
          <Pencil className="w-4 h-4" />
        </button>
      </div>

      {/* Plan Banner */}
      <button
        type="button"
        onClick={() => setActiveModal("plan")}
        className={`w-full text-left rounded-2xl p-4 flex items-center justify-between gap-3 text-white shadow-sm transition-transform active:scale-[0.99] cursor-pointer ${
          isPro
            ? "bg-gradient-to-r from-[#2F4A63] to-[#5B91A3]"
            : "bg-gradient-to-r from-[#131B2B] to-[#2F4A63]"
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-white text-[#2F4A63] flex items-center justify-center shrink-0 shadow-xs">
            {isPro ? (
              <Crown className="w-5 h-5" />
            ) : (
              <Gem className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-sm font-bold">
              {isPro ? "AnyConverter Pro Aktif" : "Upgrade to Pro"}
            </p>
            <p className="text-[11px] text-[#CFEAE0]">
              {isPro
                ? ws.plan_expires_at
                  ? `Aktif s/d ${ws.plan_expires_at.slice(0, 10)}`
                  : "Akses penuh Kartu Utang & Petty Cash"
                : "Paket Free • Ketuk untuk lihat detail aktivasi Pro"}
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-[#CFEAE0] shrink-0" />
      </button>

      {/* GENERAL */}
      <div className="space-y-2">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
          General
        </p>
        <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setEditingWsId(null);
              setShowCreateWs(false);
              setWsName(ws.name);
              setWsLogo(ws.logo_data_url ?? null);
              setError(null);
              setActiveModal("workspace");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#131B2B]">
                  Workspace & Perusahaan
                </p>
                <p className="text-xs text-[#5B91A3] truncate">
                  Aktif: {ws.name}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {ws.logo_data_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={ws.logo_data_url}
                  alt="Logo"
                  className="w-6 h-6 rounded object-contain border border-slate-200"
                />
              )}
              <span className="rounded-full bg-[#2F4A63] text-white text-[11px] font-bold px-2 py-0.5 min-w-[24px] text-center">
                {workspaces.length}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setFullName(ws.owner_full_name ?? "");
              setJobTitle(ws.owner_job_title ?? "");
              setPhone(ws.owner_phone ?? "");
              setAvatarUrl(ws.owner_avatar_data_url ?? null);
              setError(null);
              setActiveModal("personal");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#131B2B]">
                  Data Diri
                </p>
                <p className="text-xs text-[#5B91A3] truncate">
                  {ws.owner_full_name || "Lengkapi nama, jabatan & kontak"}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setActiveModal("rules");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#CFEAE0]/70 text-[#2F4A63] flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#131B2B]">
                  Kamus Aturan Klasifikasi
                </p>
                <p className="text-xs text-[#5B91A3] truncate">
                  Aturan otomatis klasifikasi mutasi BCA
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-full bg-[#CFEAE0] text-[#2F4A63] text-[11px] font-bold px-2 py-0.5 min-w-[24px] text-center">
                {initialRules.length}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>
        </div>
      </div>

      {/* PREFERENCES / TANDA TANGAN */}
      <div className="space-y-2">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
          Tanda Tangan Digital
        </p>
        <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setSigUrl(ws.default_signature_data_url ?? null);
              setError(null);
              setActiveModal("signature");
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#CFEAE0] text-[#2F4A63] flex items-center justify-center shrink-0">
                <PenLine className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#131B2B]">
                  Tanda Tangan Default
                </p>
                <p className="text-xs text-[#5B91A3]">
                  Atur tanda tangan pribadi Anda untuk dokumen
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  ws.default_signature_data_url
                    ? "bg-[#CFEAE0] text-[#131B2B]"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {ws.default_signature_data_url ? "Tersimpan" : "Belum ada"}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>
        </div>
      </div>

      {/* ACCOUNT */}
      <div className="space-y-2">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
          Account
        </p>
        <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new Event("anyconverter:open-tutorial"))
            }
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
                <HelpCircle className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#131B2B]">
                  Panduan Penggunaan Aplikasi
                </p>
                <p className="text-xs text-[#5B91A3]">
                  Lihat ulang tutorial singkat fitur AnyConverter
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal("plan")}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#131B2B]">
                  Plan Akun
                </p>
                <p className="text-xs text-[#5B91A3]">
                  Status paket & hak akses workspace
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isPro
                    ? "bg-[#CFEAE0] text-[#131B2B]"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isPro ? "PRO" : "FREE"}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {isAdmin && (
            <Link
              href="/admin"
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F8FB] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#2F4A63] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#131B2B]">
                    Admin Panel
                  </p>
                  <p className="text-xs text-[#5B91A3]">
                    Aktivasi & kelola user Pro
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
          )}

          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-red-50/60 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#8E1523]/10 text-[#8E1523] flex items-center justify-center shrink-0">
                {signingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
              </div>
              <p className="text-sm font-semibold text-[#8E1523]">
                {signingOut ? "Keluar..." : "Keluar dari Akun"}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-[#8E1523]/50" />
          </button>
        </div>
      </div>

      {/* MODAL: DATA DIRI */}
      {activeModal === "personal" && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#131B2B]">
                Edit Data Diri
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={savePersonal} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Foto Profil (PNG / JPG)
                </label>
                <div className="flex items-center gap-3">
                  {avatarUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt="Avatar"
                      className="w-12 h-12 rounded-full object-cover border border-[#A6C8E2]"
                    />
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{avatarUrl ? "Ganti Foto" : "Upload Foto"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, setAvatarUrl)}
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="text-xs text-[#8E1523] hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Nama Lengkap
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="cth. Salsabila Nadzira"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Jabatan / Divisi
                </label>
                <input
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="cth. Finance & Accounting"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  No. Telepon / WhatsApp
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="cth. 0812-3456-7890"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>
              {error && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: KELOLA WORKSPACE */}
      {activeModal === "workspace" && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#2F4A63]" />
                <div>
                  <h2 className="text-base font-bold text-[#131B2B]">
                    {editingWsId
                      ? "Ubah Workspace"
                      : showCreateWs
                        ? "Buat Workspace Baru"
                        : "Kelola Workspace"}
                  </h2>
                  {!editingWsId && !showCreateWs && (
                    <p className="text-[11px] text-[#5B91A3]">
                      {isPro
                        ? `${workspaces.length} workspace • Unlimited (Pro)`
                        : `${workspaces.length}/1 workspace (Plan Free)`}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editingWsId ? (
              <form onSubmit={saveWorkspace} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Nama Workspace / Perusahaan *
                  </label>
                  <input
                    required
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Logo Perusahaan (PNG / JPG)
                  </label>
                  <div className="flex items-center gap-3">
                    {wsLogo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={wsLogo}
                        alt="Logo"
                        className="w-12 h-12 rounded-xl object-contain border border-[#A6C8E2] p-1"
                      />
                    )}
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{wsLogo ? "Ganti Logo" : "Upload Logo"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, setWsLogo)}
                      />
                    </label>
                    {wsLogo && (
                      <button
                        type="button"
                        onClick={() => setWsLogo(null)}
                        className="text-xs text-[#8E1523] hover:underline"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
                {error && (
                  <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWsId(null);
                      setError(null);
                    }}
                    className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                  >
                    Kembali
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                  >
                    {saving ? "Menyimpan..." : "Simpan"}
                  </button>
                </div>
              </form>
            ) : showCreateWs ? (
              <form onSubmit={handleCreateWorkspace} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Nama Workspace Baru *
                  </label>
                  <input
                    required
                    placeholder="Contoh: PT Maju Bersama / Cabang Bandung"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                    Logo Perusahaan (Opsional, PNG / JPG)
                  </label>
                  <div className="flex items-center gap-3">
                    {newWsLogo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={newWsLogo}
                        alt="Logo Baru"
                        className="w-12 h-12 rounded-xl object-contain border border-[#A6C8E2] p-1"
                      />
                    )}
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{newWsLogo ? "Ganti Logo" : "Upload Logo"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, setNewWsLogo)}
                      />
                    </label>
                    {newWsLogo && (
                      <button
                        type="button"
                        onClick={() => setNewWsLogo(null)}
                        className="text-xs text-[#8E1523] hover:underline"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
                {error && (
                  <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateWs(false);
                      setError(null);
                    }}
                    className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                  >
                    Kembali
                  </button>
                  <button
                    type="submit"
                    disabled={creatingWs}
                    className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                  >
                    {creatingWs ? "Membuat..." : "Buat Workspace"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  {workspaces.map((item) => {
                    const isActive = item.id === ws.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border transition-colors ${
                          isActive
                            ? "border-[#2F4A63] bg-[#F4F8FB]"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.logo_data_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.logo_data_url}
                              alt={item.name}
                              className="w-9 h-9 rounded-lg object-contain border border-[#A6C8E2] p-0.5 bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-[#A6C8E2]/30 text-[#2F4A63] flex items-center justify-center shrink-0">
                              <Building2 className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#131B2B] truncate">
                              {item.name}
                            </p>
                            {isActive && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2F4A63] bg-[#CFEAE0] px-2 py-0.5 rounded-full mt-0.5">
                                <Check className="w-3 h-3" />
                                Aktif
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isActive && (
                            <button
                              type="button"
                              disabled={switchingWsId !== null}
                              onClick={() => handleSwitchWorkspace(item.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] disabled:opacity-50 cursor-pointer"
                            >
                              {switchingWsId === item.id ? "..." : "Pakai"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWsId(item.id);
                              setWsName(item.name);
                              setWsLogo(item.logo_data_url ?? null);
                              setError(null);
                            }}
                            className="p-1.5 rounded-lg border border-[#A6C8E2] text-[#2F4A63] hover:bg-[#F4F8FB] cursor-pointer"
                            title="Ubah nama & logo"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {error && (
                  <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}

                {isPro || workspaces.length < 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateWs(true);
                      setNewWsName("");
                      setNewWsLogo(null);
                      setError(null);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[#5B91A3] bg-[#F4F8FB] text-[#2F4A63] text-xs font-bold hover:bg-[#A6C8E2]/20 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Buat Workspace Baru</span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#131B2B]">
                        Batas Plan Free (1 Workspace)
                      </p>
                      <p className="text-[11px] text-[#5B91A3]">
                        Upgrade ke Pro untuk membuat workspace tanpa batas.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal("plan")}
                      className="px-3 py-1.5 rounded-lg bg-[#2F4A63] text-white text-xs font-semibold shrink-0 hover:bg-[#131B2B] cursor-pointer"
                    >
                      Lihat Pro
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: TANDA TANGAN DEFAULT */}
      {activeModal === "signature" && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#131B2B]">
                Tanda Tangan Default
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5B91A3] mb-3">
              Tanda tangan ini tersimpan di profil Anda untuk digunakan pada
              dokumen Petty Cash.
            </p>
            <form onSubmit={saveSignature} className="space-y-3">
              <SignaturePad
                label="Gambar Tanda Tangan Anda"
                value={sigUrl}
                onChange={setSigUrl}
              />
              {error && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan Tanda Tangan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: KAMUS ATURAN KLASIFIKASI */}
      {activeModal === "rules" && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-4xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 text-[#2F4A63]" />
                <div>
                  <h2 className="text-base font-bold text-[#131B2B]">
                    Kamus Aturan Klasifikasi
                  </h2>
                  <p className="text-xs text-[#5B91A3]">
                    Dijalankan otomatis saat mengunggah e-Statement PDF BCA baru.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <RulesManagerClient initialRules={initialRules} />
          </div>
        </div>
      )}

      {/* MODAL: PLAN AKUN */}
      {activeModal === "plan" && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#131B2B]">
                Detail Plan Akun
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F4F8FB] border border-[#A6C8E2]/70 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#5B91A3]">Paket Saat Ini</span>
                <span className="font-bold text-[#131B2B]">
                  {isPro ? "PRO (Premium)" : "FREE"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B91A3]">Role Akun</span>
                <span className="font-semibold text-[#131B2B]">
                  {ws.role ?? "USER"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B91A3]">Tanggal Aktivasi</span>
                <span>
                  {ws.plan_activated_at
                    ? ws.plan_activated_at.slice(0, 10)
                    : "-"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5B91A3]">Masa Berlaku</span>
                <span>
                  {!isPro
                    ? "-"
                    : ws.plan_expires_at
                      ? `s/d ${ws.plan_expires_at.slice(0, 10)}`
                      : "Selamanya"}
                </span>
              </div>
            </div>
            {!isPro && (
              <p className="text-xs text-[#2F4A63]">
                Untuk mengaktifkan fitur <strong>Kartu Utang</strong> dan{" "}
                <strong>Petty Cash</strong>, hubungi Admin untuk mengaktifkan
                akun Anda ke paket <strong>PRO</strong>.
              </p>
            )}
            <div className="flex justify-end gap-2">
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setActiveModal(null)}
                  className="px-4 py-2 rounded-xl bg-[#CFEAE0] text-[#131B2B] text-xs font-semibold"
                >
                  Buka Admin Panel
                </Link>
              )}
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
