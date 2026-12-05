"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Crown,
  Loader2,
  LogOut,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import {
  createWorkspaceAction,
  switchWorkspaceAction,
} from "@/app/actions/workspace";
import { signOutAction } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { AppLogo } from "@/components/AppLogo";
import type { Workspace } from "@/types/database";

export function WorkspaceSelectorClient({
  initialWorkspaces,
  userEmail,
  isPro,
  isAdmin,
  isLocalDev,
}: {
  initialWorkspaces: Workspace[];
  userEmail?: string;
  isPro: boolean;
  isAdmin: boolean;
  isLocalDev: boolean;
}) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const canCreateMore = isPro || isAdmin || workspaces.length === 0;

  async function handleSelectWorkspace(workspaceId: string) {
    if (selectingId) return;
    setSelectingId(workspaceId);
    setError(null);
    const res = await switchWorkspaceAction(workspaceId);
    if (!res.success) {
      setError(res.error || "Gagal masuk ke workspace.");
      setSelectingId(null);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    setError(null);
    const res = await createWorkspaceAction({ name: newName.trim() });
    setCreating(false);
    if (res.error || !res.workspace) {
      setError(res.error || "Gagal membuat workspace.");
      return;
    }
    setWorkspaces((prev) => [...prev, res.workspace!]);
    setNewName("");
    setShowCreate(false);
    router.push("/dashboard");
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

  return (
    <div className="min-h-screen bg-[#F4F8FB] text-[#131B2B] flex flex-col">
      <header className="bg-white/90 backdrop-blur-md border-b border-[#A6C8E2]/60">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AppLogo size="sm" />
            <div>
              <span className="font-bold text-base tracking-tight text-[#131B2B] block leading-none">
                AnyConverter
              </span>
              {userEmail && (
                <span className="text-[11px] text-[#5B91A3] block mt-0.5 truncate max-w-[190px] sm:max-w-xs">
                  {userEmail}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#8E1523] bg-[#8E1523]/10 hover:bg-[#8E1523] hover:text-white transition-colors cursor-pointer"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>Keluar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#CFEAE0] text-[#131B2B] text-[11px] font-bold mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#2F4A63]" />
              <span>Pilih Ruang Kerja</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#131B2B]">
              Masuk ke Workspace
            </h1>
            <p className="text-sm text-[#5B91A3] mt-1">
              Pilih perusahaan atau workspace yang ingin Anda kelola hari ini.
            </p>
          </div>

          {canCreateMore && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowCreate(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#2F4A63] text-white text-xs sm:text-sm font-semibold hover:bg-[#131B2B] transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Workspace Baru</span>
            </button>
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {workspaces.map((ws) => {
            const wsPro = ws.plan === "PRO" || isAdmin;
            const isBusy = selectingId === ws.id;
            return (
              <button
                key={ws.id}
                type="button"
                disabled={Boolean(selectingId)}
                onClick={() => void handleSelectWorkspace(ws.id)}
                className="group text-left bg-white border border-[#A6C8E2]/80 hover:border-[#2F4A63] rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-[0_4px_20px_-10px_rgba(19,27,43,0.16)] hover:shadow-md active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {ws.logo_data_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ws.logo_data_url}
                        alt={ws.name}
                        className="w-12 h-12 rounded-2xl object-contain bg-[#F4F8FB] border border-[#A6C8E2]/70 p-1.5 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-[#2F4A63] text-white flex items-center justify-center shrink-0">
                        <Building2 className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-base font-bold text-[#131B2B] truncate group-hover:text-[#2F4A63]">
                        {ws.name}
                      </p>
                      <p className="text-xs text-[#5B91A3] truncate mt-0.5">
                        {ws.owner_full_name
                          ? `${ws.owner_full_name}${ws.owner_job_title ? ` • ${ws.owner_job_title}` : ""}`
                          : "Personal Workspace"}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      wsPro
                        ? "bg-[#CFEAE0] text-[#131B2B]"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {wsPro && <Crown className="w-3 h-3 text-[#2F4A63]" />}
                    {wsPro ? "PRO" : "FREE"}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#2F4A63]">
                  <span>
                    {isBusy ? "Membuka workspace..." : "Masuk ke Workspace"}
                  </span>
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#131B2B]">
                Buat Workspace Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Nama Perusahaan / Workspace *
                </label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="cth. PT. SENTOSA AIR SOLUSINDO"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#A6C8E2] text-sm focus:outline-none focus:border-[#2F4A63]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Buat &amp; Masuk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
