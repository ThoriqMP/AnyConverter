"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  PieChart,
  Printer,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatCurrency, formatDateShort } from "@/lib/format";

interface PublicReportAccount {
  id: string;
  name: string;
  account_type: string;
  currentBalance: number;
}

interface PublicReportTx {
  id: string;
  tx_date: string;
  account_name: string;
  direction: "IN" | "OUT";
  category: string;
  project_tag: string | null;
  division_tag: string | null;
  description: string;
  amount: number;
}

interface PublicReportData {
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  netCashFlow: number;
  closingBalance: number;
  accountSummaries: PublicReportAccount[];
  transactions: PublicReportTx[];
}

const CHART_PALETTE = [
  "#2F4A63",
  "#5B91A3",
  "#619DC6",
  "#8E1523",
  "#D97706",
  "#0F766E",
  "#64748B",
];

function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${abs}`;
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
    <div className="min-h-screen bg-[#F4F8FB] py-6 px-4 sm:px-6 text-[#131B2B] print:bg-white print:p-0">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header Card */}
        <div className="bg-white border border-[#A6C8E2] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs print:border-0 print:px-0 print:shadow-none">
          <div className="flex items-center gap-3.5 min-w-0">
            {companyLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={companyLogo}
                alt={companyName}
                className="h-11 w-auto object-contain shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-[#2F4A63] text-white flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-bold uppercase tracking-wider text-[#5B91A3] truncate">
                  {companyName}
                </p>
                {report && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#CFEAE0]/60 text-[#131B2B]">
                    Dashboard Laporan
                  </span>
                )}
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-[#131B2B] truncate">
                {title}
              </h1>
              <p className="text-xs text-[#5B91A3]">
                Periode: <span className="font-semibold text-[#2F4A63]">{formatDateShort(dateFrom)}</span> s/d{" "}
                <span className="font-semibold text-[#2F4A63]">{formatDateShort(dateTo)}</span>
              </p>
            </div>
          </div>

          {report && (
            <button
              type="button"
              onClick={() => window.print()}
              className="print:hidden inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] cursor-pointer shrink-0 transition-colors"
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
                  Laporan dashboard ini dilindungi token akses tanpa perlu login.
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
                {loading ? "Memverifikasi..." : "Buka Dashboard Laporan"}
              </button>
            </form>
          </div>
        ) : (
          <ReportDashboard report={report} dateTo={dateTo} />
        )}
      </div>
    </div>
  );
}

function ReportDashboard({
  report,
  dateTo,
}: {
  report: PublicReportData;
  dateTo: string;
}) {
  const [catDirection, setCatDirection] = useState<"OUT" | "IN">("OUT");
  const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "IN" | "OUT">("ALL");
  const [accountFilter, setAccountFilter] = useState<string>("ALL");

  const stats = useMemo(() => {
    const inTxs = report.transactions.filter((t) => t.direction === "IN");
    const outTxs = report.transactions.filter((t) => t.direction === "OUT");

    const totalFlow = report.totalIn + report.totalOut;
    const inSharePct = totalFlow > 0 ? Math.round((report.totalIn / totalFlow) * 100) : 0;
    const outSharePct = totalFlow > 0 ? 100 - inSharePct : 0;
    const burnRatioPct =
      report.totalIn > 0 ? Math.round((report.totalOut / report.totalIn) * 100) : 0;

    // Group transactions by date (or month if > 35 distinct days)
    const distinctDates = Array.from(
      new Set(report.transactions.map((t) => t.tx_date))
    ).sort();
    const useMonthly = distinctDates.length > 35;

    const bucketMap = new Map<
      string,
      { key: string; label: string; inAmt: number; outAmt: number }
    >();

    for (const tx of report.transactions) {
      const key = useMonthly ? tx.tx_date.slice(0, 7) : tx.tx_date;
      const label = useMonthly
        ? tx.tx_date.slice(0, 7)
        : formatDateShort(tx.tx_date).replace(/\s\d{4}$/, "");
      const cur = bucketMap.get(key) ?? { key, label, inAmt: 0, outAmt: 0 };
      if (tx.direction === "IN") cur.inAmt += tx.amount;
      else cur.outAmt += tx.amount;
      bucketMap.set(key, cur);
    }

    const series = Array.from(bucketMap.values()).sort((a, b) =>
      a.key.localeCompare(b.key)
    );

    // Category breakdown
    const buildCatBreakdown = (dir: "IN" | "OUT") => {
      const map = new Map<string, { category: string; amount: number; count: number }>();
      let grand = 0;
      for (const tx of report.transactions) {
        if (tx.direction !== dir) continue;
        const cat = tx.category?.trim() || "Lainnya";
        const cur = map.get(cat) ?? { category: cat, amount: 0, count: 0 };
        cur.amount += tx.amount;
        cur.count += 1;
        grand += tx.amount;
        map.set(cat, cur);
      }
      const sorted = Array.from(map.values()).sort((a, b) => b.amount - a.amount);
      const top = sorted.slice(0, 5);
      const rest = sorted.slice(5);
      if (rest.length > 0) {
        top.push({
          category: "Kategori Lainnya",
          amount: rest.reduce((s, r) => s + r.amount, 0),
          count: rest.reduce((s, r) => s + r.count, 0),
        });
      }
      return {
        total: grand,
        items: top.map((item, idx) => ({
          ...item,
          pct: grand > 0 ? (item.amount / grand) * 100 : 0,
          color: CHART_PALETTE[idx % CHART_PALETTE.length],
        })),
      };
    };

    // Account period flow
    const accFlowMap = new Map<string, { inAmt: number; outAmt: number }>();
    for (const tx of report.transactions) {
      const cur = accFlowMap.get(tx.account_name) ?? { inAmt: 0, outAmt: 0 };
      if (tx.direction === "IN") cur.inAmt += tx.amount;
      else cur.outAmt += tx.amount;
      accFlowMap.set(tx.account_name, cur);
    }

    // Tag summary (project / division)
    const tagMap = new Map<string, { tag: string; inAmt: number; outAmt: number }>();
    for (const tx of report.transactions) {
      const tags = [tx.project_tag, tx.division_tag].filter(
        (v): v is string => Boolean(v && v.trim())
      );
      for (const raw of tags) {
        const tag = raw.trim();
        const cur = tagMap.get(tag) ?? { tag, inAmt: 0, outAmt: 0 };
        if (tx.direction === "IN") cur.inAmt += tx.amount;
        else cur.outAmt += tx.amount;
        tagMap.set(tag, cur);
      }
    }
    const tagBreakdown = Array.from(tagMap.values())
      .sort((a, b) => b.inAmt + b.outAmt - (a.inAmt + a.outAmt))
      .slice(0, 6);

    return {
      inCount: inTxs.length,
      outCount: outTxs.length,
      inSharePct,
      outSharePct,
      burnRatioPct,
      useMonthly,
      series,
      categoriesOut: buildCatBreakdown("OUT"),
      categoriesIn: buildCatBreakdown("IN"),
      accFlowMap,
      tagBreakdown,
    };
  }, [report]);

  const activeCategories =
    catDirection === "OUT" ? stats.categoriesOut : stats.categoriesIn;

  const totalAccountBalance = useMemo(
    () => report.accountSummaries.reduce((s, a) => s + Math.max(0, a.currentBalance), 0),
    [report.accountSummaries]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.transactions.filter((tx) => {
      if (directionFilter !== "ALL" && tx.direction !== directionFilter) return false;
      if (accountFilter !== "ALL" && tx.account_name !== accountFilter) return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.account_name.toLowerCase().includes(q) ||
        (tx.project_tag?.toLowerCase().includes(q) ?? false) ||
        (tx.division_tag?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [report.transactions, searchQuery, directionFilter, accountFilter]);

  const isSurplus = report.netCashFlow >= 0;

  return (
    <div className="space-y-5">
      {/* Row 1: Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Saldo Awal"
          value={report.openingBalance}
          subtitle="Posisi awal periode"
          icon={<Wallet className="w-4 h-4 text-[#5B91A3]" />}
          tone="neutral"
        />
        <KpiCard
          label="Total Cash In"
          value={report.totalIn}
          subtitle={`${stats.inCount} transaksi masuk`}
          icon={<ArrowUpRight className="w-4 h-4 text-[#2F4A63]" />}
          tone="blue"
        />
        <KpiCard
          label="Total Cash Out"
          value={report.totalOut}
          subtitle={`${stats.outCount} transaksi keluar`}
          icon={<ArrowDownRight className="w-4 h-4 text-[#8E1523]" />}
          tone="red"
        />
        <KpiCard
          label="Net Cash Flow"
          value={report.netCashFlow}
          subtitle={isSurplus ? "Status: Surplus" : "Status: Defisit"}
          icon={
            isSurplus ? (
              <TrendingUp className="w-4 h-4 text-[#0F766E]" />
            ) : (
              <TrendingDown className="w-4 h-4 text-[#8E1523]" />
            )
          }
          tone={isSurplus ? "green" : "red"}
        />
        <KpiCard
          label="Saldo Akhir"
          value={report.closingBalance}
          subtitle={`Per ${formatDateShort(dateTo)}`}
          icon={<Landmark className="w-4 h-4 text-[#2F4A63]" />}
          tone="navy"
        />
      </div>

      {/* Row 2: Proporsi Arus Kas (At-a-Glance Comparison Bar) */}
      <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#131B2B]">
              Ringkasan Perbandingan Pemasukan vs Pengeluaran
            </h2>
            <p className="text-xs text-[#5B91A3]">
              {report.totalIn > 0
                ? `Pengeluaran menyerap ${stats.burnRatioPct}% dari total pemasukan periode ini.`
                : "Belum ada pemasukan tercatat pada periode ini."}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              isSurplus
                ? "bg-[#CFEAE0]/70 text-[#0F766E]"
                : "bg-[#8E1523]/10 text-[#8E1523]"
            }`}
          >
            {isSurplus ? "Arus Kas Sehat (Surplus)" : "Perhatian: Arus Kas Defisit"}
          </span>
        </div>

        <div className="h-4 w-full rounded-full overflow-hidden bg-slate-100 flex">
          <div
            style={{ width: `${stats.inSharePct}%` }}
            className="bg-[#2F4A63] transition-all duration-500"
            title={`Cash In: Rp ${formatCurrency(report.totalIn)}`}
          />
          <div
            style={{ width: `${stats.outSharePct}%` }}
            className="bg-[#8E1523] transition-all duration-500"
            title={`Cash Out: Rp ${formatCurrency(report.totalOut)}`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#2F4A63] inline-block" />
            <span className="text-[#5B91A3]">Pemasukan:</span>
            <span className="font-bold text-[#131B2B] tabular-nums">
              Rp {formatCurrency(report.totalIn)} ({stats.inSharePct}%)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#8E1523] inline-block" />
            <span className="text-[#5B91A3]">Pengeluaran:</span>
            <span className="font-bold text-[#8E1523] tabular-nums">
              Rp {formatCurrency(report.totalOut)} ({stats.outSharePct}%)
            </span>
          </div>
        </div>
      </div>

      {/* Row 3: Main Visualizations Grid (Cash Flow Trend + Category Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cash Flow Trend Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#131B2B]">
                Grafik Tren Arus Kas {stats.useMonthly ? "(Bulanan)" : "(Harian)"}
              </h2>
              <p className="text-xs text-[#5B91A3]">
                Arahkan kursor ke batang grafik untuk melihat detail nominal.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#2F4A63]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#2F4A63]" />
                Masuk
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#8E1523]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#8E1523]" />
                Keluar
              </span>
            </div>
          </div>

          {stats.series.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 bg-[#F4F8FB] rounded-xl">
              Tidak ada data mutasi untuk ditampilkan pada grafik.
            </div>
          ) : (
            <TrendBarChart
              series={stats.series}
              hoveredIdx={hoveredBucket}
              onHover={setHoveredBucket}
            />
          )}
        </div>

        {/* Category Breakdown Donut Chart */}
        <div className="lg:col-span-5 bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#5B91A3]" />
              <h2 className="text-sm font-bold text-[#131B2B]">
                Komposisi Kategori
              </h2>
            </div>
            <div className="print:hidden inline-flex rounded-xl bg-[#F4F8FB] p-0.5 border border-[#A6C8E2]/60 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setCatDirection("OUT")}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  catDirection === "OUT"
                    ? "bg-[#8E1523] text-white"
                    : "text-[#5B91A3] hover:text-[#131B2B]"
                }`}
              >
                Keluar
              </button>
              <button
                type="button"
                onClick={() => setCatDirection("IN")}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  catDirection === "IN"
                    ? "bg-[#2F4A63] text-white"
                    : "text-[#5B91A3] hover:text-[#131B2B]"
                }`}
              >
                Masuk
              </button>
            </div>
          </div>

          {activeCategories.items.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 bg-[#F4F8FB] rounded-xl">
              Belum ada transaksi {catDirection === "OUT" ? "keluar" : "masuk"}.
            </div>
          ) : (
            <CategoryDonutBreakdown
              total={activeCategories.total}
              items={activeCategories.items}
              direction={catDirection}
            />
          )}
        </div>
      </div>

      {/* Row 4: Saldo per Akun & Tag Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Accounts Distribution */}
        {report.accountSummaries.length > 0 && (
          <div
            className={`${
              stats.tagBreakdown.length > 0 ? "lg:col-span-7" : "lg:col-span-12"
            } bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#131B2B]">
                Posisi Saldo per Akun Kas/Bank
              </h2>
              <span className="text-xs text-[#5B91A3]">
                Per {formatDateShort(dateTo)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {report.accountSummaries.map((acc) => {
                const share =
                  totalAccountBalance > 0
                    ? Math.max(0, Math.round((acc.currentBalance / totalAccountBalance) * 100))
                    : 0;
                const flow = stats.accFlowMap.get(acc.name) ?? { inAmt: 0, outAmt: 0 };
                return (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-[#A6C8E2]/60 bg-[#F4F8FB] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#131B2B]">{acc.name}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5B91A3]">
                          {acc.account_type}
                        </p>
                      </div>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#A6C8E2]/60 text-[#2F4A63]">
                        {share}%
                      </span>
                    </div>

                    <p className="text-base font-bold text-[#131B2B] tabular-nums">
                      Rp {formatCurrency(acc.currentBalance)}
                    </p>

                    <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, share)}%` }}
                        className="h-full bg-[#2F4A63] rounded-full"
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-0.5">
                      <span className="text-[#2F4A63] font-semibold tabular-nums">
                        +{formatCompactRp(flow.inAmt)}
                      </span>
                      <span className="text-[#8E1523] font-semibold tabular-nums">
                        -{formatCompactRp(flow.outAmt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Project / Division Tags Breakdown */}
        {stats.tagBreakdown.length > 0 && (
          <div className="lg:col-span-5 bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div>
              <h2 className="text-sm font-bold text-[#131B2B]">
                Aktivitas per Tag Proyek / Divisi
              </h2>
              <p className="text-xs text-[#5B91A3]">
                Perbandingan arus kas masuk & keluar berdasarkan tag.
              </p>
            </div>
            <div className="space-y-2.5">
              {stats.tagBreakdown.map((t) => {
                const maxTag = Math.max(
                  ...stats.tagBreakdown.map((x) => Math.max(x.inAmt, x.outAmt)),
                  1
                );
                return (
                  <div key={t.tag} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#131B2B] truncate">
                        {t.tag}
                      </span>
                      <span className="text-[11px] text-[#5B91A3] tabular-nums">
                        In {formatCompactRp(t.inAmt)} • Out {formatCompactRp(t.outAmt)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 h-2">
                      <div className="bg-slate-100 rounded-full overflow-hidden flex justify-end">
                        <div
                          style={{ width: `${(t.inAmt / maxTag) * 100}%` }}
                          className="bg-[#2F4A63] h-full rounded-full"
                        />
                      </div>
                      <div className="bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${(t.outAmt / maxTag) * 100}%` }}
                          className="bg-[#8E1523] h-full rounded-full"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Row 5: Interactive Transactions Explorer */}
      <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-[#A6C8E2]/50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#131B2B]">
              Rincian Mutasi Transaksi ({filteredTransactions.length})
            </h2>
            <p className="text-xs text-[#5B91A3]">
              Daftar transaksi yang tercatat pada periode laporan ini.
            </p>
          </div>

          <div className="print:hidden flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari deskripsi / kategori..."
                className="h-9 pl-8 pr-3 rounded-xl border border-[#A6C8E2] text-xs w-48 focus:outline-none focus:border-[#2F4A63]"
              />
            </div>

            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as "ALL" | "IN" | "OUT")}
              className="h-9 px-2.5 rounded-xl border border-[#A6C8E2] text-xs bg-white focus:outline-none focus:border-[#2F4A63]"
            >
              <option value="ALL">Semua Arus</option>
              <option value="IN">Cash In saja</option>
              <option value="OUT">Cash Out saja</option>
            </select>

            {report.accountSummaries.length > 1 && (
              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-[#A6C8E2] text-xs bg-white focus:outline-none focus:border-[#2F4A63]"
              >
                <option value="ALL">Semua Akun</option>
                {report.accountSummaries.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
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
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada transaksi yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F4F8FB]/60">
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
                    <td className="px-4 py-2.5">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[#F4F8FB] border border-[#A6C8E2]/50 text-[#2F4A63] text-[11px]">
                        {t.category}
                      </span>
                    </td>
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
    </div>
  );
}

function TrendBarChart({
  series,
  hoveredIdx,
  onHover,
}: {
  series: Array<{ key: string; label: string; inAmt: number; outAmt: number }>;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const maxVal = Math.max(
    ...series.map((s) => Math.max(s.inAmt, s.outAmt)),
    1
  );
  const svgW = 560;
  const svgH = 220;
  const padL = 52;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const groupW = plotW / series.length;
  const barW = Math.min(18, Math.max(4, groupW * 0.34));
  const labelStep = Math.max(1, Math.ceil(series.length / 8));
  const active = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="h-6 flex items-center justify-between text-xs px-2 rounded-lg bg-[#F4F8FB] border border-[#A6C8E2]/40">
        {active ? (
          <>
            <span className="font-bold text-[#131B2B]">{active.label}</span>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-[#2F4A63] font-semibold">
                In: Rp {formatCurrency(active.inAmt)}
              </span>
              <span className="text-[#8E1523] font-semibold">
                Out: Rp {formatCurrency(active.outAmt)}
              </span>
            </div>
          </>
        ) : (
          <span className="text-[#5B91A3] text-[11px]">
            Menampilkan {series.length} titik waktu • Arahkan kursor untuk detail
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-52 select-none overflow-visible"
        onMouseLeave={() => onHover(null)}
      >
        {/* Horizontal gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={ratio === 0 ? undefined : "3 3"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#5B91A3] text-[9px]"
              >
                {formatCompactRp(maxVal * ratio)}
              </text>
            </g>
          );
        })}

        {/* Grouped bars */}
        {series.map((item, i) => {
          const centerX = padL + i * groupW + groupW / 2;
          const inH = (item.inAmt / maxVal) * plotH;
          const outH = (item.outAmt / maxVal) * plotH;
          const isHovered = hoveredIdx === i;

          return (
            <g
              key={item.key}
              onMouseEnter={() => onHover(i)}
              className="cursor-pointer"
            >
              {isHovered && (
                <rect
                  x={padL + i * groupW}
                  y={padT}
                  width={groupW}
                  height={plotH}
                  fill="#A6C8E2"
                  fillOpacity={0.18}
                  rx={4}
                />
              )}
              <rect
                x={centerX - barW - 1}
                y={padT + plotH - inH}
                width={barW}
                height={Math.max(inH, item.inAmt > 0 ? 2 : 0)}
                fill="#2F4A63"
                rx={2}
              />
              <rect
                x={centerX + 1}
                y={padT + plotH - outH}
                width={barW}
                height={Math.max(outH, item.outAmt > 0 ? 2 : 0)}
                fill="#8E1523"
                rx={2}
              />
              {i % labelStep === 0 && (
                <text
                  x={centerX}
                  y={svgH - 8}
                  textAnchor="middle"
                  className="fill-[#5B91A3] text-[9px]"
                >
                  {item.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CategoryDonutBreakdown({
  total,
  items,
  direction,
}: {
  total: number;
  items: Array<{
    category: string;
    amount: number;
    count: number;
    pct: number;
    color: string;
  }>;
  direction: "IN" | "OUT";
}) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center">
        <div className="relative w-36 h-36">
          <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
            <circle
              cx="75"
              cy="75"
              r={radius}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth="18"
            />
            {items.map((item) => {
              const segLen = (item.pct / 100) * circumference;
              const dashArray = `${segLen} ${circumference - segLen}`;
              const dashOffset = -offset;
              offset += segLen;
              return (
                <circle
                  key={item.category}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="18"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            <span className="text-[10px] font-bold uppercase text-[#5B91A3]">
              Total {direction === "OUT" ? "Keluar" : "Masuk"}
            </span>
            <span className="text-xs font-bold text-[#131B2B] tabular-nums">
              {formatCompactRp(total)}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.category} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-semibold text-[#131B2B] truncate">
                  {item.category}
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#2F4A63] tabular-nums shrink-0">
                {item.pct.toFixed(1)}% • Rp {formatCurrency(item.amount)}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                style={{
                  width: `${Math.min(100, item.pct)}%`,
                  backgroundColor: item.color,
                }}
                className="h-full rounded-full"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtitle,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: number;
  subtitle: string;
  icon: React.ReactNode;
  tone?: "neutral" | "blue" | "red" | "green" | "navy";
}) {
  const cls =
    tone === "blue"
      ? "border-[#A6C8E2] bg-[#F4F8FB]"
      : tone === "red"
        ? "border-[#8E1523]/30 bg-[#8E1523]/5"
        : tone === "green"
          ? "border-[#B7D894] bg-[#CFEAE0]/30"
          : tone === "navy"
            ? "border-[#2F4A63]/30 bg-[#2F4A63]/5"
            : "border-[#A6C8E2]/80 bg-white";

  return (
    <div className={`rounded-2xl border p-4 space-y-1.5 shadow-xs ${cls}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#5B91A3]">
          {label}
        </p>
        {icon}
      </div>
      <p
        className={`text-sm sm:text-base font-bold tabular-nums truncate ${
          tone === "red" ? "text-[#8E1523]" : "text-[#131B2B]"
        }`}
      >
        Rp {formatCurrency(value)}
      </p>
      <p className="text-[11px] text-[#5B91A3] truncate">{subtitle}</p>
    </div>
  );
}
