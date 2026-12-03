import Link from "next/link";
import type { Metadata } from "next";
import { AppLogo } from "@/components/AppLogo";

export const metadata: Metadata = {
  title: "Privacy Policy — AnyConverter",
  description:
    "Kebijakan Privasi AnyConverter terkait pengelolaan akun, dokumen PDF e-Statement, dan data Kartu Utang.",
};

export default function PrivacyPolicyPage() {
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
            <Link href="/terms" className="hover:underline">
              Terms of Service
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
              Legal & Privasi
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#131B2B] mt-1">
              Privacy Policy — AnyConverter
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Terakhir diperbarui: 3 Desember 2026
            </p>
          </div>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              1. Informasi yang Kami Kumpulkan
            </h2>
            <p>
              Saat Anda mendaftar atau masuk menggunakan Email maupun Google
              OAuth, AnyConverter hanya mengumpulkan informasi dasar akun Anda
              (alamat email dan nama profil) untuk membuat dan mengisolasi{" "}
              <strong>Personal Workspace</strong> Anda.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              2. Penggunaan & Keamanan Data Keuangan
            </h2>
            <p>
              Dokumen PDF e-Statement, aturan klasifikasi, serta data vendor dan
              transaksi Kartu Utang yang Anda unggah atau catat disimpan secara
              terisolasi per workspace menggunakan{" "}
              <strong>PostgreSQL Row Level Security (RLS)</strong> dan bucket
              penyimpanan privat. Kami tidak menjual, membagikan, atau
              memanfaatkan data keuangan Anda untuk pihak ketiga mana pun.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              3. Hak Pengguna & Penghapusan Data
            </h2>
            <p>
              Anda memiliki kendali penuh untuk mengekspor maupun menghapus
              riwayat statement, branch Kartu Utang, vendor, dan transaksi
              kapan saja langsung dari dalam aplikasi.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#2F4A63] leading-relaxed">
            <h2 className="text-base font-bold text-[#131B2B]">
              4. Kontak Pengembang
            </h2>
            <p>
              Jika Anda memiliki pertanyaan terkait kebijakan privasi ini,
              silakan hubungi kami melalui email:{" "}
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
