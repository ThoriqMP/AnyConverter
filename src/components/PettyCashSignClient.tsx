"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, PenLine } from "lucide-react";
import { SignaturePad } from "@/components/SignaturePad";
import { formatCurrency, formatDateShort } from "@/lib/format";
import { formatTerbilangRupiah } from "@/lib/petty-cash/ledger";
import type { PettyCashVault, PettyCashVoucherWithItems } from "@/types/database";

export function PettyCashSignClient({
  token,
  companyName,
  companyLogo,
  vault,
  voucher,
}: {
  token: string;
  companyName: string;
  companyLogo: string | null;
  vault: PettyCashVault;
  voucher: PettyCashVoucherWithItems;
}) {
  const [approverName, setApproverName] = useState(
    voucher.approved_by_name ?? ""
  );
  const [signature, setSignature] = useState<string | null>(
    voucher.approver_signature_data_url ?? null
  );
  const [signedAt, setSignedAt] = useState<string | null>(
    voucher.approver_signed_at ?? null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!approverName.trim()) {
      setError("Nama penyetuju / penerima wajib diisi.");
      return;
    }
    if (!signature) {
      setError("Silakan bubuhkan tanda tangan terlebih dahulu.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/petty-cash/sign/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: approverName.trim(),
          signatureDataUrl: signature,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan tanda tangan.");
      } else {
        setSignedAt(json.approver_signed_at || new Date().toISOString());
      }
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F8FB] py-6 px-4 text-[#131B2B]">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="bg-white border border-[#A6C8E2] rounded-2xl p-5 sm:p-7 shadow-xs space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3 pb-4 border-b border-[#A6C8E2]/60">
            {companyLogo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={companyLogo}
                alt={companyName}
                className="h-11 w-auto object-contain"
              />
            )}
            <div>
              <p className="font-bold text-base sm:text-lg text-[#131B2B]">
                {companyName}
              </p>
              <p className="text-xs text-[#5B91A3]">
                Persetujuan &amp; Tanda Tangan Digital —{" "}
                {voucher.direction === "IN"
                  ? "Rincian Penerimaan"
                  : "Rincian Pengeluaran"}{" "}
                {vault.name}
              </p>
            </div>
          </div>

          {/* Detail Dokumen */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-[#F4F8FB] rounded-xl p-3.5 border border-[#A6C8E2]/50">
            <div>
              <span className="text-[#5B91A3] block">Nomor Bukti</span>
              <span className="font-mono font-bold text-[#131B2B]">
                {voucher.voucher_no}
              </span>
            </div>
            <div>
              <span className="text-[#5B91A3] block">Tanggal</span>
              <span className="font-semibold">
                {formatDateShort(voucher.voucher_date)}
              </span>
            </div>
            <div>
              <span className="text-[#5B91A3] block">Brankas</span>
              <span className="font-semibold">{vault.name}</span>
            </div>
            <div>
              <span className="text-[#5B91A3] block">Jenis</span>
              <span className="font-semibold">
                {voucher.direction === "IN" ? "Kas Masuk" : "Kas Keluar"}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[#5B91A3] block">Keperluan</span>
              <span className="font-semibold">{voucher.general_description}</span>
            </div>
          </div>

          {/* Items Table */}
          <div className="border border-[#A6C8E2]/70 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F4F8FB] text-[#2F4A63] font-semibold">
                <tr>
                  <th className="px-3 py-2 w-8 text-center">No</th>
                  <th className="px-3 py-2">Deskripsi</th>
                  <th className="px-3 py-2 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {voucher.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2 text-center text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2">{it.description}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      Rp {formatCurrency(it.amount)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#CFEAE0]/60 font-bold text-[#131B2B]">
                  <td colSpan={2} className="px-3 py-2.5">
                    TOTAL
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    Rp {formatCurrency(voucher.total_amount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] italic text-[#5B91A3]">
            Terbilang: {formatTerbilangRupiah(Number(voucher.total_amount))}
          </p>

          {/* Creator Signature Preview */}
          <div className="rounded-xl border border-[#A6C8E2]/60 p-3.5 flex items-center justify-between gap-4">
            <div className="text-xs">
              <span className="text-[#5B91A3] block">Dibuat oleh</span>
              <span className="font-bold text-[#131B2B]">
                {voucher.created_by_name || "-"}
              </span>
            </div>
            {voucher.creator_signature_data_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={voucher.creator_signature_data_url}
                alt="TTD Pembuat"
                className="h-12 object-contain border border-slate-200 rounded-lg bg-white px-2"
              />
            ) : (
              <span className="text-[11px] text-slate-400">
                (Belum ada TTD pembuat)
              </span>
            )}
          </div>

          {/* Approver Signature Form / Confirmation */}
          {signedAt ? (
            <div className="rounded-xl bg-[#CFEAE0] border border-[#B7D894] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#131B2B]">
                <CheckCircle2 className="w-5 h-5 text-[#2F4A63]" />
                Dokumen Telah Ditandatangani & Disetujui
              </div>
              <p className="text-xs text-[#2F4A63]">
                Oleh: <strong>{approverName}</strong> •{" "}
                {new Date(signedAt).toLocaleString("id-ID")}
              </p>
              {signature && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={signature}
                  alt="TTD Penyetuju"
                  className="h-16 bg-white rounded-lg border border-[#A6C8E2] p-1 object-contain"
                />
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-sm font-bold text-[#131B2B]">
                <PenLine className="w-4 h-4 text-[#2F4A63]" />
                Tanda Tangan Penerima / Tujuan
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Nama Lengkap Penerima / Penyetuju *
                </label>
                <input
                  required
                  value={approverName}
                  onChange={(e) => setApproverName(e.target.value)}
                  placeholder="cth. Sadiman"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>

              <SignaturePad
                label="Tanda Tangan *"
                value={signature}
                onChange={setSignature}
              />

              {error && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Simpan Tanda Tangan & Setujui
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
