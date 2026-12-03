import Link from "next/link";
import type { Metadata } from "next";
import { AppLogo } from "@/components/AppLogo";

export const metadata: Metadata = {
  title: "Terms of Service — AnyConverter",
  description:
    "Syarat dan Ketentuan penggunaan aplikasi AnyConverter.",
};

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[#F4F8FB] text-[#131B2B]">
      <header className="bg-white border-b border-[#A6C8E2]/60">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <AppLogo size="sm" />
            <span className="font-bold text-base text-[#131B2B]">
              AnyConverter
            </span>
          </Link>
          <div className="flex items-center gap-4 text-xs font-semibold text-[#2F4A63]">
            <Link href="/privacy" className="hover:underline">
              Privacy Policy
            </Link>
            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-xl bg-[#2F4A63] text-white hover:bg-[#131B2B]"
            >
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <article className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-6 sm:p-10 space-y-6 shadow-xs">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5B91A3]">
              Ketentuan Layanan
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#131B2B] mt-1">
              Terms of Service — AnyConverter
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Terakhir diperbarui: 3 Desember 2026
            </p>
          </div>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              1. Ruang Lingkup Layanan
            </h2>
            <p>
              AnyConverter menyediakan layanan konversi dokumen PDF e-Statement
              menjadi Excel berformat akuntansi serta fitur manajemen Kartu Utang
              dan analitik (untuk akun paket Pro).
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              2. Tanggung Jawab Pengguna
            </h2>
            <p>
              Pengguna bertanggung jawab penuh atas kerahasiaan akun serta
              verifikasi akhir atas data keuangan yang diekspor sebelum
              digunakan untuk pelaporan resmi atau perpajakan.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              3. Paket Free & Pro
            </h2>
            <p>
              Fitur dasar Scanner PDF tersedia pada paket Free, sedangkan fitur
              Branch Kartu Utang, Dashboard Analitik, dan Export Laporan Kartu
              Utang tersedia pada paket Pro sesuai masa aktif yang ditetapkan
              oleh Admin.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              4. Kontak
            </h2>
            <p>
              Pertanyaan mengenai syarat layanan dapat dikirim ke{" "}
              <a
                href="mailto:anyconverterproject@gmail.com"
                className="font-semibold text-[#2F4A63] underline"
              >
                anyconverterproject@gmail.com
              </a>
              .
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
