"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  UploadCloud,
  FileText,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Download,
  ArrowRight,
  Circle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sanitizeFilename } from "@/lib/format";

interface PdfUploadDropzoneProps {
  userId: string;
  isLocalDev?: boolean;
}

type UploadStage = "idle" | "uploading" | "parsing" | "reconciling" | "done";

const PROCESS_STEPS: { id: Exclude<UploadStage, "idle">; label: string }[] = [
  { id: "uploading", label: "Mengunggah dokumen PDF" },
  { id: "parsing", label: "Mengekstrak tabel & mutasi BCA" },
  { id: "reconciling", label: "Merekonsiliasi saldo & klasifikasi akun" },
  { id: "done", label: "Menyiapkan halaman review" },
];

function getStepIndex(stage: UploadStage): number {
  switch (stage) {
    case "uploading":
      return 0;
    case "parsing":
      return 1;
    case "reconciling":
      return 2;
    case "done":
      return 3;
    default:
      return -1;
  }
}

export function PdfUploadDropzone({
  userId,
  isLocalDev = false,
}: PdfUploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<UploadStage>("idle");
  const [progress, setProgress] = useState(0);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [createdStatementId, setCreatedStatementId] = useState<string | null>(
    null
  );
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Smoothly animate progress bar while server is parsing/reconciling
  useEffect(() => {
    if (stage === "idle" || stage === "done") return;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (stage === "uploading") {
          return prev < 30 ? prev + 3 : prev;
        }
        if (stage === "parsing") {
          if (prev >= 68) {
            setStage("reconciling");
            return 70;
          }
          return prev + 4;
        }
        if (stage === "reconciling") {
          return prev < 92 ? prev + 2 : prev;
        }
        return prev;
      });
    }, 220);

    return () => clearInterval(timer);
  }, [stage]);

  async function processFile(file: File) {
    setError(null);
    setSummaryText(null);
    setCreatedStatementId(null);

    const lower = file.name.toLowerCase();
    const isPdf = file.type === "application/pdf" || lower.endsWith(".pdf");
    const isSpreadsheet =
      lower.endsWith(".csv") ||
      lower.endsWith(".xlsx") ||
      lower.endsWith(".xls");

    if (!isPdf && !isSpreadsheet) {
      setError(
        "Format file tidak didukung. Gunakan file PDF (.pdf), CSV (.csv), atau Excel (.xlsx)."
      );
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setError("Ukuran file maksimal 25 MB.");
      return;
    }

    setSelectedName(file.name);
    setStage("uploading");
    setProgress(10);

    try {
      let response: Response;

      if (isSpreadsheet) {
        setProgress(35);
        setStage("parsing");
        const formData = new FormData();
        formData.append("file", file);
        response = await fetch("/api/statements/import-spreadsheet", {
          method: "POST",
          body: formData,
        });
      } else if (isLocalDev) {
        setProgress(35);
        setStage("parsing");
        const formData = new FormData();
        formData.append("file", file);
        response = await fetch("/api/statements/process", {
          method: "POST",
          body: formData,
        });
      } else {
        const supabase = createClient();
        const safeName = sanitizeFilename(file.name);
        const storagePath = `${userId}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("bca-statements")
          .upload(storagePath, file, {
            contentType: "application/pdf",
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Gagal mengunggah PDF: ${uploadError.message}`);
        }

        setProgress(40);
        setStage("parsing");
        response = await fetch("/api/statements/process", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storage_path: storagePath,
            original_filename: file.name,
          }),
        });

        if (!response.ok) {
          await supabase.storage.from("bca-statements").remove([storagePath]);
        }
      }

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Gagal memproses PDF BCA.");
      }

      setProgress(100);
      setCreatedStatementId(payload.statement_id);
      if (payload.summary) {
        const count = payload.summary.transaction_count ?? 0;
        const status = payload.summary.is_balanced
          ? "BALANCED"
          : "SELISIH TERDETEKSI";
        setSummaryText(`${count} transaksi berhasil diekstrak · Status: ${status}`);
      }
      setStage("done");

      // Brief pause so user sees the 100% completion state before redirecting
      setTimeout(() => {
        window.location.assign(`/statements/${payload.statement_id}`);
      }, 650);
    } catch (err) {
      setStage("idle");
      setProgress(0);
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses file."
      );
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = "";
  }

  const isBusy =
    stage === "uploading" || stage === "parsing" || stage === "reconciling";
  const activeStepIdx = getStepIndex(stage);

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isBusy && stage !== "done") setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center transition-all ${
          isBusy
            ? "border-blue-400 bg-blue-50/40 cursor-wait"
            : stage === "done"
              ? "border-emerald-400 bg-emerald-50/40"
              : isDragging
                ? "border-blue-900 bg-blue-50/70 cursor-pointer"
                : "border-slate-300 bg-white hover:border-blue-800 hover:bg-slate-50/80 cursor-pointer"
        }`}
      >
        {stage === "idle" && (
          <input
            id="bca-pdf-upload"
            type="file"
            accept=".pdf,.csv,.xlsx,.xls,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Pilih file PDF, CSV, atau Excel mutasi rekening"
            className="absolute inset-0 z-10 h-full w-full opacity-0 cursor-pointer"
            onChange={handleFileChange}
          />
        )}

        <div className="pointer-events-none flex flex-col items-center gap-3">
          {stage === "idle" && (
            <>
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-semibold text-slate-900">
                  Seret &amp; lepas PDF, CSV, atau Excel (.xlsx) di sini
                </p>
                <p className="text-sm text-slate-500">
                  Mendukung e-Statement PDF BCA maupun file mutasi CSV / XLSX
                  mentah (KlikBCA / MyBCA) untuk dirapikan otomatis
                </p>
              </div>
              <span className="mt-1 inline-flex items-center px-4 py-2 rounded-lg bg-[#2F4A63] text-white text-xs font-semibold shadow-xs">
                Pilih File PDF / CSV / XLSX
              </span>
            </>
          )}

          {(isBusy || stage === "done") && (
            <div className="w-full max-w-md mx-auto space-y-4">
              {/* Top Icon & File Name */}
              <div className="flex flex-col items-center gap-2">
                {stage === "done" ? (
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                )}

                <div>
                  <p className="text-base font-semibold text-slate-900">
                    {stage === "done"
                      ? "Konversi Selesai!"
                      : "Memproses e-Statement BCA..."}
                  </p>
                  {selectedName && (
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center justify-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate max-w-[280px]">
                        {selectedName}
                      </span>
                    </p>
                  )}
                  {summaryText && (
                    <p className="text-xs font-semibold text-emerald-700 mt-1">
                      {summaryText}
                    </p>
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ease-out ${
                      stage === "done"
                        ? "bg-emerald-600"
                        : "bg-blue-900 animate-pulse"
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-medium text-slate-500 tabular-nums">
                  <span>
                    {stage === "done"
                      ? "Mengalihkan ke halaman review..."
                      : "Mohon tunggu, jangan tutup halaman ini"}
                  </span>
                  <span>{progress}%</span>
                </div>
              </div>

              {/* Step-by-step Checklist */}
              <div className="bg-white/90 border border-slate-200 rounded-xl p-3.5 text-left space-y-2">
                {PROCESS_STEPS.map((step, idx) => {
                  const isCompleted =
                    stage === "done" || idx < activeStepIdx;
                  const isCurrent =
                    stage !== "done" && idx === activeStepIdx;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-2.5 text-xs ${
                        isCompleted
                          ? "text-emerald-700 font-medium"
                          : isCurrent
                            ? "text-blue-900 font-semibold"
                            : "text-slate-400"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : isCurrent ? (
                        <Loader2 className="w-4 h-4 text-blue-900 animate-spin shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                      <span>{step.label}</span>
                    </div>
                  );
                })}
              </div>

              {/* Action buttons when done */}
              {stage === "done" && createdStatementId && (
                <div className="pointer-events-auto relative z-20 flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Link
                    href={`/statements/${createdStatementId}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    Buka Halaman Review
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <a
                    href={`/api/statements/${createdStatementId}/export`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Excel (.xlsx)
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Gagal Memproses Dokumen</p>
            <p className="text-red-600 mt-0.5">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
