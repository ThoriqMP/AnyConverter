"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Lock,
  Mail,
  Building2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Eye,
  EyeOff,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localSignInAction } from "@/app/actions/auth";
import { updateWorkspaceProfileAction } from "@/app/actions/workspace";
import { AuthSplitShell } from "@/components/AuthSplitShell";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";

const ROLE_SUGGESTIONS = [
  "Owner / Direktur",
  "Finance / Accounting",
  "Admin Operasional",
  "Kasir / Petty Cash",
];

export default function RegisterPage() {
  const router = useRouter();
  const localDev = isLocalDevMode();
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Account credentials
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Onboarding profile & first workspace
  const [fullName, setFullName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [workspaceName, setWorkspaceName] = useState("Personal Workspace");

  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleNextStep(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError("Masukkan alamat email Anda.");
      return;
    }
    if (password.length < 6) {
      setError("Password minimal 6 karakter.");
      return;
    }
    setStep(2);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!fullName.trim()) {
      setError("Masukkan nama lengkap Anda.");
      return;
    }

    setLoading(true);
    try {
      if (localDev) {
        const res = await localSignInAction(email);
        if (res.error) {
          setError(res.error);
          setLoading(false);
          return;
        }
        await updateWorkspaceProfileAction({
          name: workspaceName.trim() || "Personal Workspace",
          owner_full_name: fullName.trim(),
          owner_job_title: jobTitle.trim() || null,
        });
        window.location.assign("/workspaces");
        return;
      }

      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            workspace_name: workspaceName.trim() || "Personal Workspace",
            full_name: fullName.trim(),
            job_title: jobTitle.trim() || undefined,
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setLoading(false);
        return;
      }

      if (data.session) {
        await updateWorkspaceProfileAction({
          name: workspaceName.trim() || "Personal Workspace",
          owner_full_name: fullName.trim(),
          owner_job_title: jobTitle.trim() || null,
        });
        router.push("/workspaces");
        router.refresh();
      } else {
        setInfoMessage(
          "Akun berhasil dibuat! Silakan cek inbox email Anda untuk konfirmasi sebelum login."
        );
        setLoading(false);
      }
    } catch {
      setError("Gagal mendaftarkan akun.");
      setLoading(false);
    }
  }

  return (
    <AuthSplitShell
      badgeText={step === 1 ? "Langkah 1 dari 2 • Buat Akun" : "Langkah 2 dari 2 • Onboarding"}
      title={
        step === 1
          ? "Mulai dengan Personal Workspace"
          : "Siapkan Profil & Workspace Anda"
      }
      subtitle={
        step === 1
          ? "Workspace privat dan 6 aturan klasifikasi dasar langsung dibuat otomatis untuk akun Anda."
          : "Data ini akan otomatis dipakai pada dokumen Petty Cash, Kartu Utang, dan profil Anda."
      }
    >
      {/* Step Progress Indicator */}
      <div className="flex items-center gap-2">
        <div
          className={`h-1.5 flex-1 rounded-full transition-colors ${
            step >= 1 ? "bg-[#2F4A63]" : "bg-slate-200"
          }`}
        />
        <div
          className={`h-1.5 flex-1 rounded-full transition-colors ${
            step >= 2 ? "bg-[#2F4A63]" : "bg-slate-200"
          }`}
        />
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {infoMessage && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{infoMessage}</span>
        </div>
      )}

      {step === 1 ? (
        <>
          <GoogleSignInButton
            label="Daftar cepat dengan Google"
            onError={(msg) => setError(msg)}
          />

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 mx-3 text-xs font-medium text-slate-400">
              atau daftar dengan email
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleNextStep} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="finance@perusahaan.com"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1245FF]/20 focus:border-[#1245FF] transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full pl-10 pr-11 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1245FF]/20 focus:border-[#1245FF] transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 px-5 bg-[#2F4A63] text-white text-sm font-semibold rounded-full hover:bg-[#131B2B] transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer mt-2"
            >
              Lanjut Setup Profil
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="fullName"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Nama Lengkap *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1245FF]/20 focus:border-[#1245FF] transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="jobTitle"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Jabatan / Peran
            </label>
            <div className="relative">
              <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="jobTitle"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Contoh: Finance / Owner"
                className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1245FF]/20 focus:border-[#1245FF] transition-all"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ROLE_SUGGESTIONS.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setJobTitle(role)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                    jobTitle === role
                      ? "bg-[#2F4A63] text-white border-[#2F4A63]"
                      : "bg-[#F4F8FB] text-[#2F4A63] border-[#A6C8E2] hover:bg-[#A6C8E2]/30"
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="workspace"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Nama Workspace / Perusahaan *
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="workspace"
                type="text"
                required
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Personal Workspace / PT Maju Jaya"
                className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1245FF]/20 focus:border-[#1245FF] transition-all"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              className="px-4 py-3.5 rounded-full border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-3.5 px-5 bg-[#2F4A63] text-white text-sm font-semibold rounded-full hover:bg-[#131B2B] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyiapkan Workspace...
                </>
              ) : (
                <>
                  Selesai &amp; Masuk
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      )}

      <div className="pt-2 text-center text-sm text-slate-500">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#1245FF] hover:underline"
        >
          Masuk di sini
        </Link>
      </div>
    </AuthSplitShell>
  );
}
