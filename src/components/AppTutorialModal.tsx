"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  FileSpreadsheet,
  Home,
  Sparkles,
  UserCircle2,
  WalletCards,
  X,
} from "lucide-react";

interface TutorialStep {
  title: string;
  badge: string;
  description: string;
  tips: string[];
  icon: typeof Home;
  accentBg: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: "Selamat Datang di Beranda",
    badge: "Langkah 1 dari 5",
    description:
      "Beranda menampilkan ringkasan seluruh aktivitas keuangan Anda — mulai dari jumlah statement, sisa utang vendor, hingga saldo brankas Petty Cash — lengkap dengan shortcut ke semua menu.",
    tips: [
      "Gunakan tombol + di tengah bawah (mobile) untuk akses cepat ke 3 fitur utama.",
      "Semua data terisolasi aman per workspace.",
    ],
    icon: Home,
    accentBg: "bg-[#2F4A63] text-white",
  },
  {
    title: "Converter Rekening Koran BCA",
    badge: "Langkah 2 dari 5",
    description:
      "Unggah e-Statement PDF BCA langsung dari Beranda. Sistem mengekstrak mutasi, mencocokkan saldo awal-akhir otomatis, lalu mengklasifikasikan transaksi sebelum diekspor ke Excel.",
    tips: [
      "Atur kata kunci klasifikasi otomatis di Profile → Kamus Aturan Klasifikasi.",
      "Cek dokumen yang sudah diproses kapan saja di menu Riwayat.",
    ],
    icon: FileSpreadsheet,
    accentBg: "bg-[#619DC6] text-white",
  },
  {
    title: "Kartu Utang Multi-Cabang",
    badge: "Langkah 3 dari 5",
    description:
      "Kelola utang vendor terpisah per cabang/proyek. Pantau tagihan jatuh tempo, catat pembayaran cicilan maupun pelunasan, dan lihat analitik aging utang secara real-time.",
    tips: [
      "Import data awal langsung dari Excel atau tambah vendor & transaksi manual.",
      "Export Dashboard dan seluruh rekap data ke Excel dalam satu klik.",
    ],
    icon: WalletCards,
    accentBg: "bg-[#5B91A3] text-white",
  },
  {
    title: "Petty Cash & Tanda Tangan Digital",
    badge: "Langkah 4 dari 5",
    description:
      "Catat kas masuk & keluar brankas lengkap dengan draft, bukti lampiran, dan log penyesuaian saldo brankas. Pembuat dan penerima bisa tanda tangan langsung atau lewat Link TTD.",
    tips: [
      "Atur Tanda Tangan Default di Profile agar otomatis terisi saat membuat bukti.",
      "Bagikan Link TTD ke penerima agar mereka bisa tanda tangan tanpa perlu login.",
    ],
    icon: Banknote,
    accentBg: "bg-[#2F4A63] text-white",
  },
  {
    title: "Profil, Kamus Aturan & Multi-Workspace",
    badge: "Langkah 5 dari 5",
    description:
      "Semua pengaturan akun, data diri, logo perusahaan, tanda tangan default, kamus aturan klasifikasi, hingga perpindahan antar workspace terpusat di menu Profile.",
    tips: [
      "Plan Free mendukung 1 workspace; Plan Pro mendukung workspace tanpa batas.",
      "Panduan ini hanya muncul sekali. Anda bisa membukanya lagi kapan saja dari Profile.",
    ],
    icon: UserCircle2,
    accentBg: "bg-[#131B2B] text-white",
  },
];

export function getTutorialStorageKey(userEmail?: string) {
  const normalized = (userEmail || "default").trim().toLowerCase();
  return `anyconverter_tutorial_seen_v1_${normalized}`;
}

export function AppTutorialModal({ userEmail }: { userEmail?: string }) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const key = getTutorialStorageKey(userEmail);
    try {
      const seen = window.localStorage.getItem(key);
      if (seen !== "true") {
        setOpen(true);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }

    const handleManualOpen = () => {
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener("anyconverter:open-tutorial", handleManualOpen);
    return () => {
      window.removeEventListener("anyconverter:open-tutorial", handleManualOpen);
    };
  }, [userEmail]);

  function finishTutorial() {
    try {
      window.localStorage.setItem(getTutorialStorageKey(userEmail), "true");
    } catch {
      // Ignore storage errors
    }
    setOpen(false);
  }

  if (!open) return null;

  const current = TUTORIAL_STEPS[stepIndex];
  const Icon = current.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-title"
    >
      <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-2xl overflow-hidden">
        {/* Top Banner */}
        <div className="bg-gradient-to-br from-[#131B2B] via-[#2F4A63] to-[#5B91A3] px-5 pt-5 pb-6 text-white relative">
          <button
            type="button"
            onClick={finishTutorial}
            aria-label="Tutup panduan"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5 text-[#CFEAE0]" />
            <span>{current.badge}</span>
          </div>

          <div className="flex items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md border border-white/20 ${current.accentBg}`}
            >
              <Icon className="w-6 h-6" />
            </div>
            <h2
              id="tutorial-title"
              className="text-lg sm:text-xl font-bold leading-snug pr-6"
            >
              {current.title}
            </h2>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-sm text-[#131B2B] leading-relaxed">
            {current.description}
          </p>

          <div className="bg-[#F4F8FB] border border-[#A6C8E2]/70 rounded-2xl p-3.5 space-y-2">
            {current.tips.map((tip) => (
              <div
                key={tip}
                className="flex items-start gap-2 text-xs text-[#2F4A63]"
              >
                <CheckCircle2 className="w-4 h-4 text-[#5B91A3] shrink-0 mt-0.5" />
                <span>{tip}</span>
              </div>
            ))}
          </div>

          {/* Progress Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Langkah ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex
                    ? "w-6 bg-[#2F4A63]"
                    : "w-2 bg-[#A6C8E2]/60 hover:bg-[#5B91A3]"
                }`}
              />
            ))}
          </div>

          {/* Footer Controls */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={finishTutorial}
              className="text-xs font-semibold text-[#5B91A3] hover:text-[#131B2B] px-2 py-2 cursor-pointer"
            >
              Lewati
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#A6C8E2] text-[#2F4A63] text-xs font-semibold hover:bg-[#F4F8FB] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali</span>
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={finishTutorial}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] hover:bg-[#131B2B] text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Mulai Gunakan Aplikasi</span>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setStepIndex((i) =>
                      Math.min(TUTORIAL_STEPS.length - 1, i + 1)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] hover:bg-[#131B2B] text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Lanjut</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
