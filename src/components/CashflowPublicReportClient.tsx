"use client";

import { useState } from "react";
import {
  KeyRound,
  Loader2,
  Lock,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { formatCurrency, formatDateShort } from "@/lib/format";

interface PublicReportData {
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  netCashFlow: number;
  closingBalance: number;
  accountSummaries: Array<{
    id: string;
    name: string;
    account_type: string;
    currentBalance: number;
  }>;
  transactions: Array<{
    id: string;
    tx_date: string;
    account_name: string;
    direction: "IN" | "OUT";
    category: string;
    project_tag: string | null;
    division_tag: string | null;
    description: string;
    amount: number;
  }>;
}

export function CashflowPublicReportClient({
  token,
  title,
  dateFrom,
  dateTo,
  companyName,
  companyLogo,
  isActive,
  isExpired,
}: {
  token: string;
  title: string;
  dateFrom: string;
  dateTo: string;
  companyName: string;
  companyLogo: string | null;
  isActive: boolean;
  isExpired: boolean;
}) {
  const [accessCode, setAccessCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<PublicReportData | null>(null);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!accessCode.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/cash-flow/report/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: accessCode.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Token kredensial tidak valid.");
        return;
      }
      setReport(json as PublicReportData);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F8FB] py-6 px-4 text-[#131B2B] print:bg-white print:p-0">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header Card */}
        <div className="bg-white border border-[#A6C8E2] rounded-2xl p-5 flex items-center justify-between gap-4 print:border-0 print:px-0">
          <div className="flex items-center gap-3 min-w-0">
            {companyLogo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={companyLogo}
                alt={companyName}
                className="h-10 w-auto object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5B91A3] truncate">
                {companyName}
              </p>
              <h1 className="text-lg sm:text-xl font-bold text-[#131B2B] truncate">
                {title}
              </h1>
              <p className="text-xs text-[#5B91A3]">
                Periode: {formatDateShort(dateFrom)} s/d {formatDateShort(dateTo)}
              </p>
            </div>
          </div>

          {report && (
            <button
              type="button"
              onClick={() => window.print()}
              className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] cursor-pointer shrink-0"
            >
              <Printer className="w-4 h-4" />
              Cetak / PDF
            </button>
          )}
        </div>

        {/* Gate: Expired / Inactive / Verify Token */}
        {!isActive || isExpired ? (
          <div className="bg-white border border-[#8E1523]/30 rounded-2xl p-8 text-center space-y-2">
            <Lock className="w-8 h-8 text-[#8E1523] mx-auto" />
            <h2 className="text-base font-bold text-[#131B2B]">
              {isExpired ? "Link Laporan Kedaluwarsa" : "Link Laporan Dinonaktifkan"}
            </h2>
            <p className="text-xs text-[#5B91A3]">
              Silakan hubungi pembuat laporan untuk mendapatkan link baru.
            </p>
          </div>
        ) : !report ? (
          <div className="bg-white border border-[#A6C8E2] rounded-2xl p-6 max-w-md mx-auto space-y-4 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#2F4A63] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#131B2B]">
                  Masukkan Token Kredensial
                </h2>
                <p className="text-xs text-[#5B91A3]">
                  Laporan ini dilindungi token akses tanpa perlu login.
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  required
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Masukkan token akses (cth. CF-XXXXXX)"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#A6C8E2] text-sm font-mono uppercase tracking-wider focus:outline-none focus:border-[#2F4A63]"
                />
              </div>
              {error && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? "Memverifikasi..." : "Buka Laporan Cash Flow"}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Summary KPI */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Kpi label="Saldo Awal" value={report.openingBalance} />
              <Kpi label="Cash In" value={report.totalIn} tone="blue" />
              <Kpi label="Cash Out" value={report.totalOut} tone="red" />
              <Kpi label="Net Cash Flow" value={report.netCashFlow} />
              <Kpi label="Saldo Akhir" value={report.closingBalance} tone="green" />
            </div>

            {/* Accounts */}
            {report.accountSummaries.length > 0 && (
              <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5B91A3]">
                  Saldo Akun (per {formatDateShort(dateTo)})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {report.accountSummaries.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-[#A6C8E2]/60 bg-[#F4F8FB] px-3 py-2.5"
                    >
                      <p className="text-[11px] font-semibold text-[#5B91A3]">
                        {a.name} ({a.account_type})
                      </p>
                      <p className="text-sm font-bold text-[#131B2B] tabular-nums">
                        Rp {formatCurrency(a.currentBalance)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transactions Table */}
            <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3 text-left">Tanggal</th>
                    <th className="px-4 py-3 text-left">Akun</th>
                    <th className="px-4 py-3 text-left">Deskripsi</th>
                    <th className="px-4 py-3 text-left">Kategori</th>
                    <th className="px-4 py-3 text-right">Masuk</th>
                    <th className="px-4 py-3 text-right">Keluar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Tidak ada mutasi pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    report.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {formatDateShort(t.tx_date)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#2F4A63]">
                          {t.account_name}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-[#131B2B]">{t.description}</p>
                          {(t.project_tag || t.division_tag) && (
                            <p className="text-[10px] text-[#5B91A3]">
                              {[t.project_tag, t.division_tag].filter(Boolean).join(" • ")}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-2.5">{t.category}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#2F4A63] tabular-nums">
                          {t.direction === "IN" ? `Rp ${formatCurrency(t.amount)}` : "-"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#8E1523] tabular-nums">
                          {t.direction === "OUT" ? `Rp ${formatCurrency(t.amount)}` : "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "neutral" | "blue" | "red" | "green";
}) {
  const cls =
    tone === "blue"
      ? "border-[#A6C8E2] bg-[#F4F8FB]"
      : tone === "red"
        ? "border-[#8E1523]/30 bg-[#8E1523]/5"
        : tone === "green"
          ? "border-[#B7D894] bg-[#CFEAE0]/30"
          : "border-[#A6C8E2]/80 bg-white";
  return (
    <div className={`rounded-2xl border p-3.5 ${cls}`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#5B91A3]">
        {label}
      </p>
      <p
        className={`text-sm font-bold mt-1 tabular-nums truncate ${
          tone === "red" ? "text-[#8E1523]" : "text-[#131B2B]"
        }`}
      >
        Rp {formatCurrency(value)}
      </p>
    </div>
  );
}
