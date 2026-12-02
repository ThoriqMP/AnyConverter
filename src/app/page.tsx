import Link from "next/link";
import { cookies } from "next/headers";
import {
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Layers,
  Calculator,
  Sparkles,
  FileSpreadsheet,
  LogIn,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isLocalDevMode, LOCAL_AUTH_COOKIE } from "@/lib/dev-mode";
import { Pixel9Showcase3D } from "@/components/Pixel9Showcase3D";
import { LandingAnimator } from "@/components/LandingAnimator";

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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-900 text-white flex items-center justify-center font-bold text-sm shadow-sm">
              AC
            </div>
            <div className="leading-tight">
              <span className="font-bold text-base tracking-tight text-slate-900 block">
                AnyConverter
              </span>
              <span className="text-[11px] text-slate-500 hidden sm:block">
                Converter PDF ke Excel
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-900 text-white rounded-lg hover:bg-blue-800 transition-colors shadow-sm"
              >
                Buka Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 hover:text-blue-900 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="px-4 py-2 text-sm font-semibold bg-blue-900 text-white rounded-lg hover:bg-blue-800 transition-colors shadow-sm"
                >
                  Daftar Gratis
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero + 3D Google Pixel 9 Showcase */}
      <main className="flex-1">
        <LandingAnimator>
        <section className="relative overflow-hidden pt-14 pb-20 sm:pt-20 sm:pb-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-14">
            {/* Centered Hero Copy */}
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <div className="gsap-hero inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                Converter PDF ke Excel · Cepat, Rapi &amp; Akurat
              </div>

              <h1 className="gsap-hero text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
                Converter{" "}
                <span className="text-blue-900">PDF ke Excel</span> Otomatis
                dalam Hitungan Detik
              </h1>

              <p className="gsap-hero text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
                Ubah dokumen PDF rekening bank dan laporan mutasi multi-halaman
                menjadi file <strong>Excel (.xlsx)</strong> rapi siap olah —
                lengkap dengan rumus saldo dinamis, klasifikasi otomatis, dan
                verifikasi angka 100% presisi.
              </p>

              <div className="gsap-hero flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  href={isLoggedIn ? "/dashboard" : "/login"}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold bg-blue-900 text-white rounded-xl hover:bg-blue-800 transition-colors shadow-md"
                >
                  {isLoggedIn ? "Lanjut ke Dashboard" : "Masuk & Mulai Konversi"}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!isLoggedIn && (
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold bg-white text-slate-800 border border-slate-300 rounded-xl hover:bg-slate-50 transition-colors shadow-xs"
                  >
                    Buat Workspace Baru
                  </Link>
                )}
              </div>
            </div>

            {/* Dual 3D Google Pixel 9 Interactive Showcase */}
            <Pixel9Showcase3D />
          </div>
        </section>

        {/* Feature Highlights */}
        <section className="py-16 bg-white border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Kenapa Memilih Converter PDF ke Excel AnyConverter?
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Hasil konversi PDF ke Excel yang langsung terstruktur tanpa
                perlu copy-paste manual atau merapikan kolom satu per satu.
              </p>
            </div>

            <div className="gsap-features-grid grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900">
                  Multi-Page &amp; Multi-Line
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Otomatis memotong header berulang dan menggabungkan deskripsi
                  transaksi 3–6 baris menjadi satu baris bersih.
                </p>
              </div>

              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Calculator className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900">
                  Presisi Decimal.js
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Menggunakan <code className="text-xs">NUMERIC(18,2)</code>{" "}
                  tanpa floating-point drift dan otomatis mengecek status{" "}
                  <strong>BALANCED</strong> terhadap saldo PDF.
                </p>
              </div>

              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900">
                  Kamus Aturan Cerdas
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Simpan kata kunci dari baris transaksi sekali saja — bulan
                  berikutnya Klasifikasi Akun &amp; Keterangan terisi otomatis.
                </p>
              </div>

              <div className="gsap-feature-card p-6 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-900 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900">
                  Excel Siap Audit
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Header biru pastel, highlight Saldo Awal, Freeze Pane, rumus
                  saldo dinamis, dan dropdown validasi 7 klasifikasi akun.
                </p>
              </div>
            </div>
          </div>
        </section>
        </LandingAnimator>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 pt-8 pb-24 md:py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            AnyConverter — Converter PDF ke Excel Otomatis
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-blue-900 font-medium">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-blue-900 font-medium">
              Daftar
            </Link>
            <Link href="/dashboard" className="hover:text-blue-900 font-medium">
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
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-blue-900 text-white text-xs font-semibold shadow-sm"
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
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full bg-blue-900 text-white text-xs font-semibold shadow-sm"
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
