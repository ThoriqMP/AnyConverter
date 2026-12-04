"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isLocalDevMode } from "@/lib/dev-mode";
import { AuthSplitShell } from "@/components/AuthSplitShell";

type ResetStep = 1 | 2 | 3;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const localDev = isLocalDevMode();

  const [step, setStep] = useState<ResetStep>(1);
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (localDev) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("recovery") === "1") {
      setStep(3);
      setInfoMessage("Verifikasi email berhasil. Silakan buat password baru Anda.");
    }

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setStep(3);
        setInfoMessage("Verifikasi email berhasil. Silakan buat password baru Anda.");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [localDev]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendOtp(targetEmail: string) {
    if (localDev) {
      const generated = String(Math.floor(100000 + Math.random() * 900000));
      setDevOtpHint(generated);
      setInfoMessage(
        `Mode Local Dev: Kode OTP simulasi Anda adalah ${generated}.`
      );
      setCooldown(60);
      return true;
    }

    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
      "/forgot-password?recovery=1"
    )}`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      targetEmail,
      { redirectTo }
    );
    if (resetError) {
      setError(resetError.message);
      return false;
    }
    setInfoMessage(
      `Kode OTP telah dikirim ke ${targetEmail}. Silakan cek inbox atau folder spam.`
    );
    setCooldown(60);
    return true;
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned) {
      setError("Masukkan alamat email akun Anda.");
      return;
    }
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const ok = await sendOtp(cleaned);
      if (ok) setStep(2);
    } catch {
      setError("Gagal mengirim kode OTP. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (cooldown > 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      await sendOtp(email.trim());
    } catch {
      setError("Gagal mengirim ulang kode OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const token = otpCode.trim();
    if (token.length < 6) {
      setError("Masukkan kode OTP minimal 6 digit dari email Anda.");
      return;
    }
    setError(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      if (localDev) {
        if (token !== devOtpHint) {
          setError("Kode OTP tidak cocok. Cek kembali kode simulasi Anda.");
          setLoading(false);
          return;
        }
        setStep(3);
        setLoading(false);
        return;
      }

      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: "recovery",
      });

      if (verifyError) {
        setError(
          verifyError.message || "Kode OTP tidak valid atau sudah kedaluwarsa."
        );
        setLoading(false);
        return;
      }

      setStep(3);
    } catch {
      setError("Gagal memverifikasi kode OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError("Password baru minimal 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }

    setLoading(true);
    try {
      if (localDev) {
        setDone(true);
        setInfoMessage("Password berhasil diperbarui (simulasi Local Dev).");
        setLoading(false);
        setTimeout(() => {
          router.push("/login");
        }, 1500);
        return;
      }

      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(updateError.message);
        setLoading(false);
        return;
      }

      setDone(true);
      setInfoMessage(
        "Password berhasil diperbarui! Mengalihkan ke halaman masuk..."
      );
      setTimeout(() => {
        router.push("/login");
        router.refresh();
      }, 1500);
    } catch {
      setError("Gagal memperbarui password.");
      setLoading(false);
    }
  }

  return (
    <AuthSplitShell
      badgeText={`Reset Password • Langkah ${step} dari 3`}
      title={
        step === 1
          ? "Lupa Password?"
          : step === 2
            ? "Masukkan Kode OTP"
            : "Buat Password Baru"
      }
      subtitle={
        step === 1
          ? "Masukkan email terdaftar Anda untuk menerima kode OTP reset password."
          : step === 2
            ? `Masukkan kode OTP yang kami kirimkan ke ${email}.`
            : "Buat password baru yang aman untuk akun AnyConverter Anda."
      }
    >
      {/* 3-Step Progress Bar */}
      <div className="flex items-center gap-2">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              step >= idx ? "bg-[#2F4A63]" : "bg-slate-200"
            }`}
          />
        ))}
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

      {step === 1 && (
        <form onSubmit={handleRequestOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-email"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Email Terdaftar
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="finance@perusahaan.com"
                className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2F4A63]/20 focus:border-[#2F4A63] transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-5 bg-[#2F4A63] text-white text-sm font-semibold rounded-full hover:bg-[#131B2B] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Mengirim Kode OTP...
              </>
            ) : (
              <>
                Kirim Kode OTP ke Email
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="otp-code"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Kode OTP (6–8 Digit)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={8}
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/[^0-9]/g, ""))
                }
                placeholder="123456"
                className="w-full pl-10 pr-4 py-3 text-center font-mono text-lg font-bold tracking-[0.35em] bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2F4A63]/20 focus:border-[#2F4A63] transition-all"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setInfoMessage(null);
                setStep(1);
              }}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-[#131B2B] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Ganti email
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={handleResendOtp}
              className="inline-flex items-center gap-1 font-semibold text-[#2F4A63] hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {cooldown > 0
                ? `Kirim ulang (${cooldown}s)`
                : "Kirim ulang kode OTP"}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || otpCode.trim().length < 6}
            className="w-full py-3.5 px-5 bg-[#2F4A63] text-white text-sm font-semibold rounded-full hover:bg-[#131B2B] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Memverifikasi OTP...
              </>
            ) : (
              <>
                Verifikasi Kode OTP
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleUpdatePassword} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="new-password"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Password Baru
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="new-password"
                type={showNewPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full pl-10 pr-11 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2F4A63]/20 focus:border-[#2F4A63] transition-all"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={
                  showNewPassword ? "Sembunyikan password" : "Lihat password"
                }
              >
                {showNewPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="confirm-password"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Konfirmasi Password Baru
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="confirm-password"
                type={showNewPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2F4A63]/20 focus:border-[#2F4A63] transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || done}
            className="w-full py-3.5 px-5 bg-[#2F4A63] text-white text-sm font-semibold rounded-full hover:bg-[#131B2B] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menyimpan Password...
              </>
            ) : (
              <>
                Simpan Password Baru
                <CheckCircle2 className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}

      <div className="pt-2 text-center text-sm text-slate-500">
        Ingat password Anda?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#2F4A63] hover:underline"
        >
          Kembali ke halaman masuk
        </Link>
      </div>
    </AuthSplitShell>
  );
}
