"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  HandCoins,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  createEmployeeLoanAction,
  deleteEmployeeLoanAction,
  payEmployeeLoanInstallmentAction,
} from "@/app/actions/kasbon";
import {
  formatCurrency,
  formatCurrencyInput,
  formatDateShort,
  parseCurrencyInput,
} from "@/lib/format";
import type {
  CashAccount,
  EmployeeLoanInstallment,
  EmployeeLoanWithInstallments,
} from "@/types/database";

const TENOR_PRESETS = [1, 3, 6, 12];

export function KasbonClient({
  initialLoans,
  cashAccounts,
  todayIso,
}: {
  initialLoans: EmployeeLoanWithInstallments[];
  cashAccounts: CashAccount[];
  todayIso: string;
}) {
  const [loans, setLoans] = useState(initialLoans);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "PAID">(
    "ALL"
  );
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create Loan Modal
  const [showCreate, setShowCreate] = useState(false);
  const [fName, setFName] = useState("");
  const [fDivision, setFDivision] = useState("");
  const [fDate, setFDate] = useState(todayIso);
  const [fAccountId, setFAccountId] = useState(cashAccounts[0]?.id ?? "");
  const [fAmount, setFAmount] = useState("");
  const [fTenor, setFTenor] = useState("3");
  const [fFirstDue, setFFirstDue] = useState(todayIso);
  const [fNotes, setFNotes] = useState("");

  // Detail & Installment Payment Modal
  const [selectedLoan, setSelectedLoan] =
    useState<EmployeeLoanWithInstallments | null>(null);
  const [payingInst, setPayingInst] =
    useState<EmployeeLoanInstallment | null>(null);
  const [payAccountId, setPayAccountId] = useState(cashAccounts[0]?.id ?? "");
  const [payDate, setPayDate] = useState(todayIso);
  const [payAmount, setPayAmount] = useState("");
  const [payNotes, setPayNotes] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  const accountMap = useMemo(
    () => new Map(cashAccounts.map((a) => [a.id, a.name])),
    [cashAccounts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((l) => {
      if (filterStatus !== "ALL" && l.status !== filterStatus) return false;
      if (q) {
        const hay = `${l.loan_no} ${l.employee_name} ${l.employee_division ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [loans, search, filterStatus]);

  const summary = useMemo(() => {
    let totalPrincipal = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let activeCount = 0;
    for (const l of loans) {
      totalPrincipal += Number(l.principal_amount || 0);
      totalPaid += Number(l.paid_amount || 0);
      totalRemaining += Number(l.remaining_balance || 0);
      if (l.status === "ACTIVE") activeCount += 1;
    }
    return { totalPrincipal, totalPaid, totalRemaining, activeCount };
  }, [loans]);

  const previewPerTenor = useMemo(() => {
    const amt = Number(fAmount || 0);
    const tenor = Math.max(1, Number(fTenor || 1));
    if (!amt || !tenor) return 0;
    return Math.floor(amt / tenor);
  }, [fAmount, fTenor]);

  async function handleCreateLoan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    const res = await createEmployeeLoanAction({
      employee_name: fName,
      employee_division: fDivision,
      loan_date: fDate,
      account_id: fAccountId,
      principal_amount: fAmount,
      tenor_count: Number(fTenor || 1),
      first_due_date: fFirstDue,
      notes: fNotes,
    });
    setBusy(false);
    if (res.error || !res.loan) {
      setErrMsg(res.error || "Gagal menyimpan pinjaman.");
      return;
    }
    setLoans((prev) => [res.loan!, ...prev]);
    setShowCreate(false);
    setFName("");
    setFDivision("");
    setFAmount("");
    setFNotes("");
    notify("Pinjaman karyawan dicatat & otomatis masuk Cash Out.");
  }

  async function handlePayInstallment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedLoan || !payingInst) return;
    setBusy(true);
    setErrMsg(null);
    const res = await payEmployeeLoanInstallmentAction({
      loan_id: selectedLoan.id,
      installment_id: payingInst.id,
      account_id: payAccountId,
      paid_at: payDate,
      amount: payAmount,
      notes: payNotes,
    });
    setBusy(false);
    if (res.error || !res.loan) {
      setErrMsg(res.error || "Gagal mencatat pembayaran cicilan.");
      return;
    }
    const updated = res.loan;
    setLoans((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setSelectedLoan(updated);
    setPayingInst(null);
    notify("Cicilan dibayar & otomatis tercatat sebagai Cash In.");
  }

  async function handleDelete(loan: EmployeeLoanWithInstallments) {
    if (
      !confirm(
        `Hapus pinjaman ${loan.employee_name} (${loan.loan_no})? Mutasi Cash Flow terkait juga akan dihapus.`
      )
    ) {
      return;
    }
    setBusy(true);
    const res = await deleteEmployeeLoanAction(loan.id);
    setBusy(false);
    if (res.error) {
      notify(res.error);
      return;
    }
    setLoans((prev) => prev.filter((l) => l.id !== loan.id));
    if (selectedLoan?.id === loan.id) setSelectedLoan(null);
    notify("Pinjaman dihapus.");
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5B91A3]">
            Piutang Internal &amp; Cicilan
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#131B2B]">
            Pinjaman Karyawan (Kasbon)
          </h1>
          <p className="text-sm text-[#5B91A3] mt-0.5">
            Atur tenor cicilan karyawan. Pencairan &amp; pembayaran cicilan otomatis
            tercatat ke rekening Cash Flow.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrMsg(null);
            setFAccountId(cashAccounts[0]?.id ?? "");
            setShowCreate(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Catat Pinjaman Karyawan
        </button>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#A6C8E2] bg-[#A6C8E2]/15 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2F4A63]">
            Sisa Pinjaman Berjalan ({summary.activeCount} Aktif)
          </p>
          <p className="text-lg sm:text-xl font-bold text-[#131B2B] mt-1 tabular-nums">
            Rp {formatCurrency(summary.totalRemaining)}
          </p>
        </div>
        <div className="bg-white border border-[#B7D894] bg-[#CFEAE0]/25 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2F4A63]">
            Total Sudah Dikembalikan
          </p>
          <p className="text-lg sm:text-xl font-bold text-[#2F4A63] mt-1 tabular-nums">
            Rp {formatCurrency(summary.totalPaid)}
          </p>
        </div>
        <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B91A3]">
            Total Pinjaman Disalurkan
          </p>
          <p className="text-lg sm:text-xl font-bold text-[#131B2B] mt-1 tabular-nums">
            Rp {formatCurrency(summary.totalPrincipal)}
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="relative sm:col-span-8">
          <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama karyawan, divisi, atau nomor kasbon..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#A6C8E2] text-xs"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) =>
            setFilterStatus(e.target.value as "ALL" | "ACTIVE" | "PAID")
          }
          className="sm:col-span-4 h-9 px-3 rounded-xl border border-[#A6C8E2] text-xs bg-white"
        >
          <option value="ALL">Semua Status</option>
          <option value="ACTIVE">Aktif (Belum Lunas)</option>
          <option value="PAID">Lunas</option>
        </select>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-[#A6C8E2] rounded-2xl p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-[#A6C8E2] mx-auto" />
          <p className="text-sm font-semibold text-[#131B2B]">
            Belum ada data pinjaman karyawan
          </p>
          <p className="text-xs text-[#5B91A3]">
            Klik <strong>Catat Pinjaman Karyawan</strong> untuk membuat jadwal tenor
            dan mencatat pencairan ke Cash Flow secara otomatis.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((loan) => {
            const paidCount = loan.installments.filter(
              (i) => i.status === "PAID"
            ).length;
            const pct =
              Number(loan.principal_amount) > 0
                ? Math.min(
                    100,
                    (Number(loan.paid_amount) / Number(loan.principal_amount)) * 100
                  )
                : 0;
            return (
              <div
                key={loan.id}
                className="bg-white border border-[#A6C8E2]/80 rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#2F4A63] transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono text-[#5B91A3]">
                        {loan.loan_no} • {formatDateShort(loan.loan_date)}
                      </span>
                      <h3 className="text-sm font-bold text-[#131B2B] truncate">
                        {loan.employee_name}
                      </h3>
                      {loan.employee_division && (
                        <p className="text-[11px] text-[#5B91A3] truncate">
                          {loan.employee_division}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        loan.status === "PAID"
                          ? "bg-[#CFEAE0] text-[#131B2B]"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {loan.status === "PAID" ? "Lunas" : "Aktif"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-[#5B91A3] block">
                        Total Pinjaman
                      </span>
                      <span className="font-semibold text-[#131B2B] tabular-nums">
                        Rp {formatCurrency(loan.principal_amount)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[#5B91A3] block">
                        Sisa Tagihan
                      </span>
                      <span className="font-bold text-[#8E1523] tabular-nums">
                        Rp {formatCurrency(loan.remaining_balance)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#5B91A3]">
                      <span>
                        Tenor: {paidCount} / {loan.tenor_count} cicilan
                      </span>
                      <span className="font-semibold">{pct.toFixed(0)}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#2F4A63] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLoan(loan);
                      setPayingInst(null);
                      setErrMsg(null);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#F4F8FB] border border-[#A6C8E2] text-[#2F4A63] hover:bg-[#2F4A63] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Lihat Tenor &amp; Bayar Cicilan
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(loan)}
                    className="p-2 rounded-xl text-slate-400 hover:text-[#8E1523] hover:bg-red-50 cursor-pointer"
                    title="Hapus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: CREATE LOAN */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HandCoins className="w-5 h-5 text-[#2F4A63]" />
                <h2 className="text-base font-bold text-[#131B2B]">
                  Catat Pinjaman Karyawan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cashAccounts.length === 0 ? (
              <div className="rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] p-4 text-xs text-[#2F4A63] space-y-2">
                <p>
                  Buat minimal 1 <strong>Akun Kas / Bank</strong> di menu Cash Flow
                  terlebih dahulu agar pencairan pinjaman otomatis tercatat ke rekening.
                </p>
                <Link
                  href="/cash-flow"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2F4A63] text-white font-semibold"
                >
                  Buka Cash Flow →
                </Link>
              </div>
            ) : (
              <form onSubmit={handleCreateLoan} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">
                      Nama Karyawan *
                    </label>
                    <input
                      required
                      value={fName}
                      onChange={(e) => setFName(e.target.value)}
                      placeholder="cth. Andi Wijaya"
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Divisi / Jabatan
                    </label>
                    <input
                      value={fDivision}
                      onChange={(e) => setFDivision(e.target.value)}
                      placeholder="cth. Gudang / Driver"
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Tanggal Pencairan *
                    </label>
                    <input
                      type="date"
                      required
                      value={fDate}
                      onChange={(e) => setFDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Sumber Rekening Cash Flow *
                    </label>
                    <select
                      value={fAccountId}
                      onChange={(e) => setFAccountId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                    >
                      {cashAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Nominal Pinjaman (Rp) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={formatCurrencyInput(fAmount)}
                      onChange={(e) =>
                        setFAmount(parseCurrencyInput(e.target.value))
                      }
                      placeholder="cth. 3.000.000"
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      Mulai Cicilan Pertama *
                    </label>
                    <input
                      type="date"
                      required
                      value={fFirstDue}
                      onChange={(e) => setFFirstDue(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">
                    Tenor Pembayaran (Bulan / Kali Cicilan) *
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      {TENOR_PRESETS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFTenor(String(t))}
                          className={`px-3 h-9 rounded-xl border font-semibold cursor-pointer ${
                            Number(fTenor) === t
                              ? "bg-[#2F4A63] text-white border-[#2F4A63]"
                              : "bg-[#F4F8FB] text-[#2F4A63] border-[#A6C8E2]"
                          }`}
                        >
                          {t}x
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      required
                      value={fTenor}
                      onChange={(e) => setFTenor(e.target.value)}
                      className="flex-1 h-9 px-3 rounded-xl border border-[#A6C8E2] tabular-nums"
                    />
                  </div>
                  {previewPerTenor > 0 && (
                    <p className="text-[11px] text-[#5B91A3] mt-1">
                      Estimasi cicilan:{" "}
                      <strong className="text-[#131B2B]">
                        Rp {formatCurrency(previewPerTenor)} / bulan
                      </strong>{" "}
                      ({fTenor}x) • Otomatis tercatat Cash Out di Cash Flow.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold mb-1">
                    Catatan / Keperluan
                  </label>
                  <input
                    value={fNotes}
                    onChange={(e) => setFNotes(e.target.value)}
                    placeholder="cth. Biaya pengobatan / keperluan mendadak"
                    className="w-full h-9 px-3 rounded-xl border border-[#A6C8E2]"
                  />
                </div>

                {errMsg && (
                  <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                    {errMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-10 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] disabled:opacity-60 cursor-pointer"
                >
                  {busy
                    ? "Menyimpan..."
                    : "Simpan Pinjaman & Catat ke Cash Flow"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: INSTALLMENT SCHEDULE & PAYMENT */}
      {selectedLoan && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono text-[#5B91A3]">
                  {selectedLoan.loan_no} • Cair:{" "}
                  {formatDateShort(selectedLoan.loan_date)}
                  {selectedLoan.account_id
                    ? ` (${accountMap.get(selectedLoan.account_id) ?? "Rekening"})`
                    : ""}
                </p>
                <h2 className="text-base font-bold text-[#131B2B]">
                  {selectedLoan.employee_name} — Jadwal Tenor ({selectedLoan.tenor_count}x)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedLoan(null);
                  setPayingInst(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {payingInst && (
              <form
                onSubmit={handlePayInstallment}
                className="rounded-2xl border border-[#2F4A63] bg-[#F4F8FB] p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#131B2B]">
                    Bayar Cicilan #{payingInst.installment_no}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPayingInst(null)}
                    className="text-slate-500 hover:text-[#131B2B] cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                  >
                    {cashAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        Masuk ke: {a.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={formatCurrencyInput(payAmount)}
                    onChange={(e) =>
                      setPayAmount(parseCurrencyInput(e.target.value))
                    }
                    className="h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white font-bold tabular-nums"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Catatan pembayaran / potong gaji (opsional)"
                    className="flex-1 h-9 px-3 rounded-xl border border-[#A6C8E2] bg-white"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 h-9 rounded-xl bg-[#2F4A63] text-white font-semibold hover:bg-[#131B2B] cursor-pointer"
                  >
                    {busy ? "Menyimpan..." : "Konfirmasi & Masuk Cash Flow"}
                  </button>
                </div>
                {errMsg && <p className="text-[#8E1523]">{errMsg}</p>}
              </form>
            )}

            <div className="overflow-x-auto rounded-xl border border-[#A6C8E2]/70">
              <table className="w-full text-xs">
                <thead className="bg-[#F4F8FB] text-[#2F4A63] uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Cicilan</th>
                    <th className="px-3 py-2.5 text-left">Jatuh Tempo</th>
                    <th className="px-3 py-2.5 text-right">Tagihan</th>
                    <th className="px-3 py-2.5 text-right">Terbayar</th>
                    <th className="px-3 py-2.5 text-left">Status</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedLoan.installments.map((inst) => {
                    const rem = Math.max(
                      0,
                      Number(inst.amount_due) - Number(inst.amount_paid)
                    );
                    return (
                      <tr key={inst.id}>
                        <td className="px-3 py-2.5 font-bold">
                          #{inst.installment_no}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3 h-3 text-[#5B91A3]" />
                            {formatDateShort(inst.due_date)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          Rp {formatCurrency(inst.amount_due)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#2F4A63] font-semibold">
                          Rp {formatCurrency(inst.amount_paid)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              inst.status === "PAID"
                                ? "bg-[#CFEAE0] text-[#131B2B]"
                                : inst.status === "PARTIAL"
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {inst.status === "PAID"
                              ? "Lunas"
                              : inst.status === "PARTIAL"
                                ? "Sebagian"
                                : "Belum"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {inst.status !== "PAID" &&
                          Number(selectedLoan.remaining_balance) > 0.01 &&
                          cashAccounts.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingInst(inst);
                                setPayAccountId(
                                  selectedLoan.account_id ??
                                    cashAccounts[0]?.id ??
                                    ""
                                );
                                setPayDate(todayIso);
                                setPayAmount(
                                  String(
                                    Math.min(
                                      rem,
                                      Number(selectedLoan.remaining_balance)
                                    )
                                  )
                                );
                                setPayNotes("");
                                setErrMsg(null);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white text-[11px] font-semibold hover:bg-[#131B2B] cursor-pointer"
                            >
                              <Wallet className="w-3 h-3" />
                              Bayar
                            </button>
                          ) : inst.paid_at ? (
                            <span className="text-[10px] text-[#5B91A3]">
                              {formatDateShort(inst.paid_at)}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#131B2B] text-white text-xs font-semibold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#CFEAE0]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
