"use client";

import { useState } from "react";
import { Download, Loader2, Check } from "lucide-react";

interface ExportExcelButtonProps {
  statementId: string;
  selectedIds?: string[];
  label?: string;
  variant?: "primary" | "compact" | "pill";
  className?: string;
}

export function ExportExcelButton({
  statementId,
  selectedIds,
  label,
  variant = "primary",
  className = "",
}: ExportExcelButtonProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const hasSelection = Array.isArray(selectedIds) && selectedIds.length > 0;
  const resolvedLabel =
    label ??
    (hasSelection
      ? `Export Terpilih (${selectedIds.length})`
      : "Export ke Excel (.xlsx)");

  async function handleDownload() {
    if (status === "loading") return;
    setStatus("loading");

    try {
      const response = hasSelection
        ? await fetch(`/api/statements/${statementId}/export`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: selectedIds }),
          })
        : await fetch(`/api/statements/${statementId}/export`);
      if (!response.ok) {
        throw new Error("Gagal mengunduh file Excel.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filenameMatch = /filename="([^"]+)"/.exec(disposition);
      const filename = filenameMatch?.[1] ?? `AnyConverter_${statementId}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setStatus("done");
      setTimeout(() => setStatus("idle"), 1800);
    } catch {
      setStatus("idle");
      // Fallback to direct navigation if blob download failed
      window.location.assign(`/api/statements/${statementId}/export`);
    }
  }

  const baseClass =
    variant === "primary"
      ? "inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 disabled:opacity-70 transition-colors shadow-sm cursor-pointer"
      : variant === "pill"
        ? "inline-flex items-center justify-center gap-1 py-2 text-xs font-semibold bg-emerald-50 text-emerald-800 rounded-full hover:bg-emerald-100 disabled:opacity-70 transition-colors cursor-pointer"
        : "inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 rounded-md hover:bg-emerald-100 disabled:opacity-70 transition-colors cursor-pointer";

  const iconSize = variant === "primary" ? "w-4 h-4" : "w-3.5 h-3.5";

  return (
    <button
      type="button"
      disabled={status === "loading"}
      onClick={() => void handleDownload()}
      className={`${baseClass} ${className}`}
    >
      {status === "loading" ? (
        <>
          <Loader2 className={`${iconSize} animate-spin`} />
          <span>{variant === "primary" ? "Menyiapkan Excel..." : "Memuat..."}</span>
        </>
      ) : status === "done" ? (
        <>
          <Check className={iconSize} />
          <span>Terunduh!</span>
        </>
      ) : (
        <>
          <Download className={iconSize} />
          <span>{resolvedLabel}</span>
        </>
      )}
    </button>
  );
}
