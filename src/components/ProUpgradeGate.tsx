import Link from "next/link";
import { Crown, CheckCircle2, ShieldCheck, ArrowLeft } from "lucide-react";

export function ProUpgradeGate({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="max-w-2xl mx-auto py-8 sm:py-12">
      <div className="bg-white border border-[#A6C8E2] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2F4A63] text-[#CFEAE0] flex items-center justify-center shrink-0">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#CFEAE0] text-[#131B2B] mb-2">
              FITUR PRO
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[#131B2B]">
              Fitur Pro — Kartu Utang & Petty Cash
            </h1>
            <p className="text-sm text-[#2F4A63]/80 mt-1">
              Fitur ini khusus untuk akun <strong>AnyConverter Pro</strong>.
              Hubungi Admin untuk mengaktifkan paket Pro pada workspace Anda.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#F4F8FB] border border-[#A6C8E2]/60 p-4 space-y-2.5 text-xs sm:text-sm text-[#131B2B]">
          {[
            "Multi-branch Kartu Utang, Dashboard Analitik & Aging Utang",
            "Export Excel Kartu Utang rapi (Analisa Dashboard / Full Report)",
            "Petty Cash Multi-Brankas dengan Saldo Berjalan Otomatis",
            "Cetak PDF Bukti Petty Cash & Rekap Kas dengan Kop Perusahaan Kustom",
          ].map((item) => (
            <div key={item} className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#5B91A3] shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B91A3] hover:text-[#2F4A63]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Scanner PDF
          </Link>

          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2F4A63] text-white text-xs sm:text-sm font-semibold hover:bg-[#131B2B] transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              Aktifkan Pro di Admin Panel
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
