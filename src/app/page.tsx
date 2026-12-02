import Link from "next/link";
import { cookies } from "next/headers";
import {
  CheckCircle2,
  ArrowRight,
  Layers,
  Calculator,
  Sparkles,
  FileSpreadsheet,
  LogIn,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isLocalDevMode, LOCAL_AUTH_COOKIE } from "@/lib/dev-mode";
import { FinyonHero3D } from "@/components/FinyonHero3D";
import { LandingAnimator } from "@/components/LandingAnimator";
import { AppLogo } from "@/components/AppLogo";

export default async function HomePage() {
  let isLoggedIn = false;

  if (isLocalDevMode()) {
    const cookieStore = await cookies();
    isLoggedIn = cookieStore.get(LOCAL_AUTH_COOKIE)?.value === "1";
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isLoggedIn = Boolean(user);
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-950 overflow-x-hidden">
      <LandingAnimator>
        {/* ================================================================= */}
        {/* SPLIT HERO SECTION (Framed with outer padding & rounded blue card) */}
        {/* ================================================================= */}
        <section className="relative p-3 sm:p-5 lg:p-6 bg-slate-100/70">
          <div className="relative max-w-[1440px] mx-auto bg-white rounded-[28px] sm:rounded-[36px] shadow-[0_20px_60px_-25px_rgba(15,23,42,0.12)] border border-slate-200/70 p-3 sm:p-4 lg:p-5">
            {/* Floating Top Navbar aligned cleanly inside the framed card */}
            <header className="relative z-30 w-full px-4 sm:px-7 pt-3 pb-1 lg:absolute lg:top-5 lg:inset-x-5 lg:px-8 lg:pt-3 flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2.5">
                <AppLogo size="sm" />
                <span className="font-bold text-lg tracking-tight text-slate-950">
                  AnyConverter
                </span>
              </Link>

              <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-500">
                <a
                  href="#fitur"
                  className="hover:text-slate-950 transition-colors"
                >
                  Fitur
                </a>
                <Link
                  href={isLoggedIn ? "/dashboard" : "/login"}
                  className="hover:text-slate-950 transition-colors"
                >
                  {isLoggedIn ? "Workspace" : "Masuk"}
                </Link>
                <Link
                  href={isLoggedIn ? "/dashboard" : "/register"}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-slate-950 text-white text-xs font-semibold hover:bg-slate-800 transition-colors shadow-sm"
                >
                  {isLoggedIn ? "Buka Dashboard" : "Mulai Gratis"}
                </Link>
              </nav>

              {/* Mobile top-right compact CTA */}
              <div className="md:hidden">
                <Link
                  href={isLoggedIn ? "/dashboard" : "/login"}
                  className="inline-flex items-center px-4 py-2 rounded-full bg-slate-950 text-white text-xs font-semibold"
                >
                  {isLoggedIn ? "Dashboard" : "Masuk"}
                </Link>
              </div>
            </header>

            {/* Split Grid inside the padded white frame */}
            <div className="relative grid lg:grid-cols-12 items-stretch min-h-[620px] lg:min-h-[680px]">
              {/* Left Blue Gradient Card (rounded all 4 corners, inset with breathing room) */}
              <div className="relative lg:col-span-5 xl:col-span-5 mt-3 lg:mt-0 pt-10 lg:pt-16 bg-gradient-to-b from-[#e8f0fe] via-[#6b9bff] to-[#1245ff] rounded-[24px] sm:rounded-[30px] flex items-center justify-center overflow-visible">
                <FinyonHero3D />
              </div>

              {/* Right Clean White Typography & Metrics Panel */}
              <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-center px-4 sm:px-10 lg:pl-24 lg:pr-10 xl:pl-32 py-10 lg:py-20">
              <div className="max-w-lg space-y-6">
                <h1 className="gsap-hero text-4xl sm:text-5xl xl:text-[56px] font-bold tracking-[-0.03em] text-slate-950 leading-[1.06]">
                  Converter PDF ke Excel otomatis untuk bisnis Anda
                </h1>

                <p className="gsap-hero text-sm sm:text-base text-slate-500 leading-relaxed max-w-md">
                  Ubah dokumen PDF rekening bank dan laporan mutasi
                  multi-halaman menjadi file <strong>Excel (.xlsx)</strong> rapi
                  siap pakai — lengkap dengan rumus saldo dinamis dan
                  klasifikasi akun otomatis.
                </p>

                <div className="gsap-hero flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={isLoggedIn ? "/dashboard" : "/register"}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-slate-950 text-white text-sm font-semibold hover:bg-slate-800 transition-colors shadow-sm"
                  >
                    {isLoggedIn ? "Lanjut ke Dashboard" : "Coba Konversi Gratis"}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  {!isLoggedIn && (
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
                    >
                      Masuk Akun
                    </Link>
                  )}
                </div>

                {/* Bottom Metrics Row (matching Finyon 2-column metric divider) */}
                <div className="gsap-hero pt-8 mt-4 flex items-start gap-8 sm:gap-12">
                  <div className="space-y-1.5">
                    <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center">
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 tabular-nums">
                      100%
                    </p>
                    <p className="text-xs text-slate-400 font-medium">
                      Akurasi rekonsiliasi saldo
                    </p>
                  </div>

                  <div className="w-px h-20 bg-slate-200 self-center" />

                  <div className="space-y-1.5">
                    <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center">
                      <Zap className="w-3.5 h-3.5" />
                    </div>
                    <p className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 tabular-nums">
                      &lt; 3 dtk
                    </p>
                    <p className="text-xs text-slate-400 font-medium">
                      Konversi PDF ke Excel
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* FEATURE HIGHLIGHTS SECTION                                        */}
        {/* ================================================================= */}
        <section
          id="fitur"
          className="py-16 sm:py-20 bg-slate-50/70 border-t border-slate-100"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
                Keunggulan AnyConverter
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
                Konversi PDF ke Excel yang langsung siap audit
              </h2>
            </div>

            <div className="gsap-features-grid grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200/80 bg-white space-y-3 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-950">
                  Multi-Page &amp; Multi-Line
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Memotong header berulang otomatis dan menggabungkan deskripsi
                  transaksi panjang menjadi satu baris bersih.
                </p>
              </div>

              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200/80 bg-white space-y-3 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Calculator className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-950">Presisi Desimal</h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Perhitungan tanpa selisih pembulatan dengan verifikasi status{" "}
                  <strong>BALANCED</strong> otomatis terhadap saldo PDF.
                </p>
              </div>

              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200/80 bg-white space-y-3 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-950">
                  Klasifikasi Otomatis
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Simpan kata kunci sekali saja — setiap bulan berikutnya
                  Klasifikasi Akun &amp; Keterangan terisi otomatis.
                </p>
              </div>

              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200/80 bg-white space-y-3 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-950">
                  Formula &amp; Dropdown
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  File <code className="text-xs">.xlsx</code> langsung dilengkapi
                  header rapi, Freeze Pane, rumus saldo dinamis, dan dropdown 7
                  akun.
                </p>
              </div>
            </div>
          </div>
        </section>
      </LandingAnimator>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white pt-8 pb-24 md:py-8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            AnyConverter — Converter PDF ke Excel Otomatis
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-950 font-medium">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-slate-950 font-medium">
              Daftar
            </Link>
            <Link
              href="/dashboard"
              className="hover:text-slate-950 font-medium"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Full-Rounded Floating Bottom Action Bar */}
      <div className="md:hidden fixed bottom-4 inset-x-0 z-40 px-4 pointer-events-none">
        <div className="pointer-events-auto mx-auto max-w-sm rounded-full bg-white/92 backdrop-blur-lg border border-slate-200/90 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.24)] p-1.5 flex items-center gap-1.5">
          {isLoggedIn ? (
            <Link
              href="/dashboard"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-slate-950 text-white text-xs font-semibold shadow-sm"
            >
              Buka Dashboard
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full text-slate-700 hover:bg-slate-100 text-xs font-semibold"
              >
                <LogIn className="w-3.5 h-3.5" />
                Masuk
              </Link>
              <Link
                href="/register"
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-slate-950 text-white text-xs font-semibold shadow-sm"
              >
                Daftar Gratis
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
