import Link from "next/link";
import { cookies } from "next/headers";
import {
  CheckCircle2,
  ArrowRight,
  Layers,
  Calculator,
  Sparkles,
  FileSpreadsheet,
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

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "https://anyconverter-phi.vercel.app";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "AnyConverter",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    url: siteUrl,
    description:
      "Converter PDF ke Excel online gratis dan akurat untuk mengubah dokumen PDF rekening koran & e-Statement BCA menjadi file Excel (.xlsx) siap pembukuan.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "IDR",
    },
    inLanguage: "id",
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-950 overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingAnimator>
        {/* ================================================================= */}
        {/* SPLIT HERO SECTION (Clean white canvas + inset rounded blue card) */}
        {/* ================================================================= */}
        <section className="relative bg-white px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12 lg:pb-16">
          <div className="relative max-w-[1380px] mx-auto">
            {/* Floating Top Navbar with balanced spacing */}
            <header className="relative z-30 w-full px-2 sm:px-4 lg:absolute lg:top-6 lg:inset-x-0 lg:px-8 pb-3 lg:pb-0 flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2.5">
                <AppLogo size="sm" />
                <span className="font-bold text-lg tracking-tight text-slate-950">
                  AnyConverter
                </span>
              </Link>

              <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium text-slate-500">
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
                  className="inline-flex items-center px-5 py-2 rounded-full bg-slate-950 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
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

            {/* Split Grid */}
            <div className="relative grid lg:grid-cols-12 items-stretch min-h-[600px] lg:min-h-[680px]">
              {/* Left Blue Gradient Card (rounded all 4 corners, inset with breathing room) */}
              <div className="relative min-w-0 lg:col-span-5 xl:col-span-5 pt-6 sm:pt-10 lg:pt-20 bg-gradient-to-b from-[#e8f0fe] via-[#6b9bff] to-[#1245ff] rounded-[28px] lg:rounded-[34px] flex items-center justify-center overflow-hidden lg:overflow-visible">
                <FinyonHero3D />
              </div>

              {/* Right Clean White Typography & Metrics Panel */}
              <div className="min-w-0 lg:col-span-7 xl:col-span-7 flex flex-col justify-center px-1 sm:px-8 lg:pl-24 lg:pr-8 xl:pl-32 py-8 sm:py-10 lg:py-20">
              <div className="w-full max-w-lg min-w-0 space-y-5 sm:space-y-6">
                {/* Upcoming Feature Announcement Badge */}
                <a
                  href="#ap-kartu-utang-teaser"
                  className="gsap-hero inline-flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1.5 px-3 py-2 sm:py-1.5 rounded-2xl sm:rounded-full bg-blue-50/90 hover:bg-blue-100/90 border border-blue-200/80 transition-colors max-w-full min-w-0"
                >
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#1245FF] text-white text-[10px] font-bold tracking-wider uppercase shrink-0">
                    BARU &bull; SEGERA HADIR
                  </span>
                  <span className="text-xs font-medium text-slate-700 leading-snug sm:truncate">
                    Konversi Multi-PDF Invoice &amp; Faktur Pajak ke Kartu Utang Excel
                  </span>
                </a>

                <h1 className="gsap-hero text-[32px] sm:text-5xl xl:text-[56px] font-bold tracking-[-0.03em] text-slate-950 leading-[1.1] sm:leading-[1.06]">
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
        {/* FEATURE HIGHLIGHTS — EDITORIAL BENTO GRID (MATCHING HERO DESIGN)  */}
        {/* ================================================================= */}
        <section
          id="fitur"
          className="py-12 sm:py-16 lg:py-20 bg-white px-4 sm:px-6 lg:px-8"
        >
          <div className="max-w-[1380px] mx-auto space-y-10">
            {/* Section Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-xl space-y-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#1245FF] text-xs font-bold tracking-wide">
                  Keunggulan AnyConverter
                </span>
                <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.03em] text-slate-950 leading-[1.08]">
                  Dirancang untuk konversi PDF ke Excel tanpa celah
                </h2>
              </div>
              <p className="text-sm sm:text-base text-slate-500 max-w-sm leading-relaxed">
                Seluruh proses ekstraksi, rekonsiliasi saldo, hingga format
                jurnal Excel berjalan otomatis dalam satu klik.
              </p>
            </div>

            {/* Asymmetric 12-Col Bento Grid */}
            <div className="gsap-features-grid grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Card 01 — Electric Blue Hero Gradient (col-span-7) */}
              <div className="gsap-feature-card lg:col-span-7 relative overflow-hidden rounded-[28px] lg:rounded-[32px] p-7 sm:p-9 bg-gradient-to-br from-[#1245FF] via-[#2563eb] to-[#1e3a8a] text-white flex flex-col justify-between min-h-[270px] shadow-[0_18px_40px_-18px_rgba(18,69,255,0.45)]">
                <div
                  className="pointer-events-none absolute -right-12 -bottom-12 w-56 h-56 rounded-full bg-white/10 blur-2xl"
                  aria-hidden
                />
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20 flex items-center justify-center">
                    <Layers className="w-5 h-5 text-white" />
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-200/90">
                    01
                  </span>
                </div>

                <div className="space-y-3 mt-8 max-w-lg relative z-10">
                  <h3 className="text-2xl font-bold tracking-tight">
                    Multi-Page &amp; Multi-Line Merging
                  </h3>
                  <p className="text-sm text-blue-100/90 leading-relaxed">
                    Otomatis memotong header berulang halaman 2 dst, lalu
                    menggabungkan deskripsi mutasi 3–6 baris menjadi satu baris
                    bersih yang siap diaudit.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold">
                      Auto-Split Debit / Kredit
                    </span>
                    <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold">
                      Lintas Halaman (1/7+)
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 02 — Obsidian Dark Card (col-span-5) */}
              <div className="gsap-feature-card lg:col-span-5 relative overflow-hidden rounded-[28px] lg:rounded-[32px] p-7 sm:p-9 bg-slate-950 text-white flex flex-col justify-between min-h-[270px]">
                <div
                  className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-emerald-500/20 blur-2xl"
                  aria-hidden
                />
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center">
                    <Calculator className="w-5 h-5 text-emerald-400" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    BALANCED 100%
                  </span>
                </div>

                <div className="space-y-3 mt-8 relative z-10">
                  <h3 className="text-2xl font-bold tracking-tight">
                    Presisi Desimal Penuh
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Dihitung menggunakan{" "}
                    <code className="text-emerald-300 text-xs">
                      NUMERIC(18,2)
                    </code>{" "}
                    dan Decimal.js — bebas selisih pembulatan dan otomatis
                    dicocokkan dengan saldo akhir PDF.
                  </p>
                </div>
              </div>

              {/* Card 03 — Soft Ice-Blue Tinted Card (col-span-5) */}
              <div className="gsap-feature-card lg:col-span-5 rounded-[28px] lg:rounded-[32px] p-7 sm:p-9 bg-gradient-to-b from-[#eef4ff] to-[#e2ecff] border border-blue-200/70 text-slate-950 flex flex-col justify-between min-h-[260px]">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-white text-[#1245FF] shadow-xs flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-700/70">
                    03
                  </span>
                </div>

                <div className="space-y-3 mt-6">
                  <h3 className="text-2xl font-bold tracking-tight">
                    Kamus Klasifikasi Cerdas
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Simpan aturan kata kunci sekali saja — bulan berikutnya
                    Klasifikasi Akun &amp; Keterangan terisi otomatis.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2.5 py-1 rounded-full bg-white text-slate-800 text-[11px] font-semibold shadow-2xs">
                      BIAYA ADM → Beban
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white text-emerald-700 text-[11px] font-semibold shadow-2xs">
                      BUNGA → Pendapatan
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 04 — Crisp Editorial Card with Excel Formula Pill (col-span-7) */}
              <div className="gsap-feature-card lg:col-span-7 rounded-[28px] lg:rounded-[32px] p-7 sm:p-9 bg-slate-50 border border-slate-200/90 text-slate-950 flex flex-col justify-between min-h-[260px]">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white shadow-xs flex items-center justify-center">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 font-mono text-xs font-semibold text-blue-900">
                    fx =F3-D4+E4
                  </span>
                </div>

                <div className="space-y-3 mt-6 max-w-xl">
                  <h3 className="text-2xl font-bold tracking-tight">
                    Excel (.xlsx) Berformula &amp; Dropdown Validated
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Langsung dilengkapi header biru pastel, highlight kuning
                    Saldo Awal, Freeze Pane, rumus saldo dinamis di setiap
                    baris, serta dropdown validasi 7 kategori akun.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold">
                      AutoFilter A2:H2
                    </span>
                    <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold">
                      Freeze Pane Baris 3
                    </span>
                    <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold">
                      7 Klasifikasi Akun
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 05 — Coming Soon Feature Teaser: Batch AP & Kartu Utang Generator (col-span-12) */}
              <div
                id="ap-kartu-utang-teaser"
                className="gsap-feature-card lg:col-span-12 relative overflow-hidden rounded-[28px] lg:rounded-[32px] p-7 sm:p-9 bg-gradient-to-r from-slate-950 via-[#0f2461] to-[#1245FF] text-white shadow-[0_20px_48px_-20px_rgba(18,69,255,0.45)]"
              >
                <div
                  className="pointer-events-none absolute -right-16 -top-16 w-72 h-72 rounded-full bg-emerald-400/20 blur-3xl"
                  aria-hidden
                />
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-emerald-200 text-[11px] font-bold uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5" />
                        Coming Soon &bull; In Development
                      </span>
                      <span className="font-mono text-xs font-bold text-blue-200/80">
                        05 &middot; NEXT RELEASE
                      </span>
                    </div>

                    <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">
                      Batch AP &amp; Kartu Utang Generator
                    </h3>

                    <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
                      Unggah puluhan bundel PDF tagihan vendor sekaligus
                      (Invoice, Faktur Pajak, Surat Jalan, Kwitansi). Otomatis
                      rekonsiliasi PPN/PPh dengan presisi{" "}
                      <code className="text-emerald-300 text-xs">
                        Decimal.js
                      </code>{" "}
                      dan ekspor ke Master Excel Kartu Utang multi-sheet siap
                      audit.
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <span className="px-3 py-1 rounded-full bg-white/12 border border-white/20 text-[11px] font-semibold text-white">
                        Multi-PDF Batch Upload
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/12 border border-white/20 text-[11px] font-semibold text-white">
                        Cross-Page Tax Validation (e-Faktur + Invoice + DO)
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/12 border border-white/20 text-[11px] font-semibold text-white">
                        Auto-Sheet per Vendor &amp; Rekap Jatuh Tempo
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <Link
                      href={isLoggedIn ? "/dashboard" : "/register"}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white text-slate-950 text-xs sm:text-sm font-bold hover:bg-blue-50 transition-colors shadow-md"
                    >
                      {isLoggedIn
                        ? "Buka Workspace Anda"
                        : "Daftar untuk Akses Awal"}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </LandingAnimator>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8">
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
    </div>
  );
}
