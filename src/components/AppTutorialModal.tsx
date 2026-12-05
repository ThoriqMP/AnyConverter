"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  FileSpreadsheet,
  Home,
  Receipt,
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
    title: "Selamat Datang di AnyConverter",
    badge: "Langkah 1 dari 6",
    description:
      "Kelola rekening koran, utang vendor, kas kecil, hingga pengajuan dana dalam satu workspace terpusat dengan tampilan ringkas di desktop maupun mobile.",
    tips: [
      "Gunakan tombol + di bottom dock mobile untuk akses cepat ke fitur utama.",
      "Buka menu ☰ di kanan bawah mobile untuk melihat seluruh menu & keluar akun.",
    ],
    icon: Home,
    accentBg: "bg-[#2F4A63] text-white",
  },
  {
    title: "Converter Rekening Koran BCA",
    badge: "Langkah 2 dari 6",
    description:
      "Unggah PDF e-Statement BCA langsung dari Beranda. Sistem membaca mutasi, memverifikasi saldo awal & akhir, serta mengklasifikasikan transaksi ke Excel (.xlsx).",
    tips: [
      "Sesuaikan kata kunci klasifikasi otomatis di Profil → Kamus Aturan Klasifikasi.",
      "Riwayat hasil konversi tersimpan rapi dan dapat diakses ulang di menu Riwayat.",
    ],
    icon: FileSpreadsheet,
    accentBg: "bg-[#619DC6] text-white",
  },
  {
    title: "Kartu Utang Multi-Cabang",
    badge: "Langkah 3 dari 6",
    description:
      "Pisahkan pencatatan utang vendor per cabang atau proyek. Pantau jatuh tempo, catat cicilan atau pelunasan, lalu ekspor rekap & analitik ke Excel.",
    tips: [
      "Bisa mulai dari import Excel atau input vendor & invoice secara bertahap.",
      "Status tagihan otomatis terpantau mulai dari belum bayar, cicilan, hingga lunas.",
    ],
    icon: WalletCards,
    accentBg: "bg-[#5B91A3] text-white",
  },
  {
    title: "Petty Cash & Tanda Tangan Digital",
    badge: "Langkah 4 dari 6",
    description:
      "Kelola kas masuk dan keluar brankas lengkap dengan bukti lampiran, pengaturan format PDF voucher, serta tanda tangan digital pembuat dan penerima.",
    tips: [
      "Setiap perubahan saldo awal brankas tercatat di audit log.",
      "Bagikan Link TTD ke penerima agar bisa menandatangani langsung tanpa login.",
    ],
    icon: Banknote,
    accentBg: "bg-[#2F4A63] text-white",
  },
  {
    title: "Pengajuan Dana & Reimbursement",
    badge: "Langkah 5 dari 6",
    description:
      "Buat pengajuan dana sebelum pengeluaran atau klaim reimbursement dengan rincian item, foto nota/bukti, tanda tangan pemohon, dan link persetujuan penyetuju.",
    tips: [
      "Simpan sebagai Draft bila data belum lengkap, atau langsung kirim untuk buat Link TTD.",
      "Penyetuju dapat meninjau lalu menyetujui atau menolak dokumen lewat tautan.",
    ],
    icon: Receipt,
    accentBg: "bg-[#131B2B] text-white",
  },
  {
    title: "Profil, Workspace & Panduan",
    badge: "Langkah 6 dari 6",
    description:
      "Atur profil pengguna, logo perusahaan, tanda tangan default, kamus aturan, serta perpindahan workspace langsung dari menu Profil & Akun.",
    tips: [
      "Tanda tangan default otomatis terisi saat membuat dokumen baru.",
      "Panduan ini dapat dibuka kembali kapan saja dari halaman Profil.",
    ],
    icon: UserCircle2,
    accentBg: "bg-[#2F4A63] text-white",
  },
];

const GLOBAL_TUTORIAL_KEY = "anyconverter_tutorial_seen_v1";

export function getTutorialStorageKey(userEmail?: string) {
  const normalized = (userEmail || "default").trim().toLowerCase();
  return `anyconverter_tutorial_seen_v1_${normalized}`;
}

function hasSeenTutorial(userEmail?: string): boolean {
  if (typeof window === "undefined") return true;

  try {
    if (window.sessionStorage.getItem(GLOBAL_TUTORIAL_KEY) === "true") {
      return true;
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }

  try {
    if (window.localStorage.getItem(GLOBAL_TUTORIAL_KEY) === "true") {
      return true;
    }
    if (userEmail) {
      const perUserKey = getTutorialStorageKey(userEmail);
      if (window.localStorage.getItem(perUserKey) === "true") {
        window.localStorage.setItem(GLOBAL_TUTORIAL_KEY, "true");
        return true;
      }
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }

  return false;
}

function markTutorialAsSeen(userEmail?: string) {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(GLOBAL_TUTORIAL_KEY, "true");
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }

  try {
    window.localStorage.setItem(GLOBAL_TUTORIAL_KEY, "true");
    if (userEmail) {
      window.localStorage.setItem(getTutorialStorageKey(userEmail), "true");
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function AppTutorialModal({ userEmail }: { userEmail?: string }) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!hasSeenTutorial(userEmail)) {
      setOpen(true);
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
    markTutorialAsSeen(userEmail);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        finishTutorial();
      } else if (e.key === "ArrowRight") {
        setStepIndex((prev) =>
          prev < TUTORIAL_STEPS.length - 1 ? prev + 1 : prev
        );
      } else if (e.key === "ArrowLeft") {
        setStepIndex((prev) => (prev > 0 ? prev - 1 : prev));
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  const current = TUTORIAL_STEPS[stepIndex];
  const Icon = current.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const progressPercent = ((stepIndex + 1) / TUTORIAL_STEPS.length) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-title"
      onClick={finishTutorial}
    >
      <style>{`
        @keyframes tutorialModalIn {
          0% {
            opacity: 0;
            transform: translateY(18px) scale(0.96);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes tutorialStepIn {
          0% {
            opacity: 0;
            transform: translateX(10px);
          }
          100% {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>

      <div
        style={{
          animation:
            "tutorialModalIn 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
        }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#A6C8E2] shadow-2xl overflow-hidden"
      >
        {/* Top Banner + Progress Bar */}
        <div className="bg-gradient-to-br from-[#131B2B] via-[#2F4A63] to-[#5B91A3] px-5 pt-5 pb-6 text-white relative">
          <button
            type="button"
            onClick={finishTutorial}
            aria-label="Tutup panduan"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5 text-[#CFEAE0]" />
            <span>{current.badge}</span>
          </div>

          <div
            key={`header-${stepIndex}`}
            style={{
              animation:
                "tutorialStepIn 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
            }}
            className="flex items-center gap-3.5"
          >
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

          {/* Thin Progress Bar */}
          <div className="mt-4 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              style={{ width: `${progressPercent}%` }}
              className="h-full rounded-full bg-[#CFEAE0] transition-all duration-300 ease-out"
            />
          </div>
        </div>

        {/* Body */}
        <div
          key={`body-${stepIndex}`}
          style={{
            animation:
              "tutorialStepIn 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
          }}
          className="p-5 sm:p-6 space-y-4"
        >
          <p className="text-sm text-[#131B2B] leading-relaxed">
            {current.description}
          </p>

          <div className="grid grid-cols-1 gap-2">
            {current.tips.map((tip) => (
              <div
                key={tip}
                className="flex items-start gap-2.5 bg-[#F4F8FB] border border-[#A6C8E2]/70 rounded-2xl px-3.5 py-2.5 text-xs text-[#2F4A63]"
              >
                <CheckCircle2 className="w-4 h-4 text-[#5B91A3] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{tip}</span>
              </div>
            ))}
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-1">
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Langkah ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${idx === stepIndex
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
              className="text-xs font-semibold text-[#5B91A3] hover:text-[#131B2B] px-2.5 py-2 rounded-xl hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              Lewati
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#A6C8E2] text-[#2F4A63] text-xs font-semibold hover:bg-[#F4F8FB] active:scale-95 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali</span>
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={finishTutorial}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] hover:bg-[#131B2B] text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
                >
                  <span>Mulai Gunakan</span>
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] hover:bg-[#131B2B] text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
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