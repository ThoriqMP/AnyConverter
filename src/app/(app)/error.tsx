"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-6 shadow-sm space-y-4 text-center">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">
            Terjadi Kesalahan Memuat Workspace
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Pastikan SQL migration{" "}
            <code className="bg-slate-100 px-1 py-0.5 rounded">
              supabase/migrations/001_init.sql
            </code>{" "}
            sudah dijalankan di Supabase SQL Editor dan Environment Variables di
            Vercel sudah benar.
          </p>
          {error.digest && (
            <p className="text-[11px] font-mono text-slate-400">
              Digest: {error.digest}
            </p>
          )}
        </div>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Coba Lagi
          </button>
          <Link
            href="/login"
            className="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
          >
            Ke Halaman Login
          </Link>
        </div>
      </div>
    </div>
  );
}
