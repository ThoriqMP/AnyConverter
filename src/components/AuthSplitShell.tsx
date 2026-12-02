import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Sparkles,
} from "lucide-react";
import { AppLogo } from "@/components/AppLogo";

interface AuthSplitShellProps {
  title: string;
  subtitle: string;
  badgeText: string;
  children: React.ReactNode;
}

export function AuthSplitShell({
  title,
  subtitle,
  badgeText,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-screen bg-white text-slate-950 flex flex-col p-3 sm:p-5 lg:p-6">
      <div className="flex-1 max-w-[1380px] w-full mx-auto grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Electric Blue Visual Panel (Desktop) */}
        <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 relative overflow-hidden rounded-[32px] bg-gradient-to-b from-[#1245FF] via-[#2563eb] to-[#0f172a] p-10 text-white flex-col justify-between shadow-[0_24px_60px_-20px_rgba(18,69,255,0.4)]">
          {/* Decorative Ambient Orbs */}
          <div
            className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full bg-cyan-300/20 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -bottom-20 -left-16 w-72 h-72 rounded-full bg-emerald-400/20 blur-3xl"
            aria-hidden
          />

          {/* Top Brand */}
          <div className="relative z-10 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5">
              <AppLogo size="sm" className="ring-2 ring-white/25" />
              <span className="font-bold text-lg tracking-tight text-white">
                AnyConverter
              </span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/20 text-[11px] font-semibold text-blue-100">
              <Lock className="w-3 h-3" />
              Zero PDF Retention
            </span>
          </div>

          {/* Center Editorial Copy + Glassmorphic Conversion Preview Card */}
          <div className="relative z-10 space-y-7 my-8">
            <div className="space-y-3">
              <h2 className="text-3xl xl:text-4xl font-bold tracking-[-0.03em] leading-[1.12]">
                Konversi PDF ke Excel rapi dalam hitungan detik.
              </h2>
              <p className="text-sm text-blue-100/85 leading-relaxed max-w-sm">
                Personal Workspace terisolasi penuh dengan rekonsiliasi saldo
                otomatis dan kamus klasifikasi akun cerdas.
              </p>
            </div>

            {/* Glassmorphic Preview Card */}
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
                  </div>
                  <div className="leading-tight">
                    <p className="text-xs font-bold text-white">
                      Mutasi_Rekening.xlsx
                    </p>
                    <p className="text-[11px] text-blue-100/75 font-mono">
                      fx =F3-D4+E4 · 307 baris
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-emerald-200 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  BALANCED
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-950/35 border border-white/10 px-3 py-2.5">
                  <p className="text-[10px] text-blue-200/75">Akurasi Saldo</p>
                  <p className="font-mono font-bold text-white mt-0.5">
                    100% Decimal.js
                  </p>
                </div>
                <div className="rounded-xl bg-slate-950/35 border border-white/10 px-3 py-2.5">
                  <p className="text-[10px] text-blue-200/75">
                    Auto-Classification
                  </p>
                  <p className="font-semibold text-emerald-300 mt-0.5 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Aktif
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Footnote */}
          <div className="relative z-10 flex items-center justify-between text-xs text-blue-100/70">
            <span>1 User = 1 Personal Workspace (RLS)</span>
            <span>&copy; AnyConverter</span>
          </div>
        </div>

        {/* Right Clean White Form Panel */}
        <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-between px-3 sm:px-8 lg:px-14 py-4 sm:py-6">
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="lg:hidden flex items-center gap-2.5"
            >
              <AppLogo size="sm" />
              <span className="font-bold text-base tracking-tight text-slate-950">
                AnyConverter
              </span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-950 transition-colors lg:ml-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Beranda
            </Link>
          </div>

          {/* Centered Form Box */}
          <div className="w-full max-w-md mx-auto my-auto py-8 sm:py-10 space-y-6">
            <div className="space-y-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-50 text-[#1245FF] text-[11px] font-bold tracking-wide">
                {badgeText}
              </span>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-slate-950">
                {title}
              </h1>
              <p className="text-sm text-slate-500 leading-relaxed">
                {subtitle}
              </p>
            </div>

            {children}
          </div>

          {/* Subtle bottom bar */}
          <p className="text-center text-[11px] text-slate-400">
            Dilindungi Row Level Security &amp; Zero PDF Storage Policy
          </p>
        </div>
      </div>
    </div>
  );
}
