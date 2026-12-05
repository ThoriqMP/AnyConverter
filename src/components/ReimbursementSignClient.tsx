"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, PenLine, Printer, XCircle } from "lucide-react";
import { SignaturePad } from "@/components/SignaturePad";
import {
  REIMBURSEMENT_STATUS_LABELS,
  REIMBURSEMENT_STATUS_STYLES,
  REIMBURSEMENT_TYPE_LABELS,
  ReimbursementDocument,
} from "@/components/ReimbursementDocument";
import type { ReimbursementRequestWithItems } from "@/types/database";

export function ReimbursementSignClient({
  token,
  companyName,
  companyLogo,
  request: initialRequest,
}: {
  token: string;
  companyName: string;
  companyLogo: string | null;
  request: ReimbursementRequestWithItems;
}) {
  const [request, setRequest] = useState(initialRequest);
  const [approverName, setApproverName] = useState(
    initialRequest.approver_name ?? ""
  );
  const [signature, setSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<null | "APPROVED" | "REJECTED">(null);
  const [error, setError] = useState<string | null>(null);

  const alreadySigned = Boolean(request.approver_signed_at);
  const isDraft = request.status === "DRAFT";

  async function submit(decision: "APPROVED" | "REJECTED") {
    if (!approverName.trim()) {
      setError("Nama penyetuju wajib diisi.");
      return;
    }
    if (!signature) {
      setError("Silakan bubuhkan tanda tangan terlebih dahulu.");
      return;
    }
    setSubmitting(decision);
    setError(null);
    try {
      const res = await fetch(`/api/reimbursement/sign/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: approverName.trim(),
          signatureDataUrl: signature,
          decision,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan tanda tangan.");
        return;
      }
      setRequest((prev) => ({
        ...prev,
        status: json.status,
        approver_name: approverName.trim(),
        approver_signature_data_url: signature,
        approver_signed_at: json.approver_signed_at,
      }));
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F8FB] py-6 px-4 text-[#131B2B] print:bg-white print:p-0">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#2F4A63] text-white text-[11px] font-bold">
              {REIMBURSEMENT_TYPE_LABELS[request.request_type]}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${REIMBURSEMENT_STATUS_STYLES[request.status]}`}
            >
              {REIMBURSEMENT_STATUS_LABELS[request.status]}
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#A6C8E2] bg-white text-[#2F4A63] text-xs font-semibold hover:bg-[#F4F8FB] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>
        </div>

        <div className="bg-white border border-[#A6C8E2] rounded-2xl p-5 sm:p-7 shadow-xs print:border-0 print:shadow-none print:p-0">
          <ReimbursementDocument
            request={request}
            companyName={companyName}
            companyLogo={companyLogo}
          />
        </div>

        {alreadySigned ? (
          <div
            className={`flex items-start gap-2.5 p-4 rounded-2xl border text-sm print:hidden ${
              request.status === "REJECTED"
                ? "bg-[#8E1523]/5 border-[#8E1523]/30 text-[#8E1523]"
                : "bg-[#CFEAE0]/50 border-[#B7D894] text-[#131B2B]"
            }`}
          >
            {request.status === "REJECTED" ? (
              <XCircle className="w-5 h-5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#2F4A63]" />
            )}
            <div>
              <p className="font-bold">
                {request.status === "REJECTED"
                  ? "Pengajuan telah ditolak."
                  : "Terima kasih! Pengajuan telah disetujui & ditandatangani."}
              </p>
              <p className="text-xs mt-0.5">
                Ditandatangani oleh {request.approver_name}. Anda dapat menutup halaman ini.
              </p>
            </div>
          </div>
        ) : isDraft ? (
          <div className="p-4 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600 print:hidden">
            Pengajuan ini masih berstatus <strong>Draft</strong> dan belum dapat
            ditandatangani. Hubungi pemohon untuk mengirimkan pengajuan.
          </div>
        ) : (
          <div className="bg-white border border-[#A6C8E2] rounded-2xl p-5 sm:p-6 space-y-4 print:hidden">
            <div className="flex items-center gap-2">
              <PenLine className="w-4 h-4 text-[#2F4A63]" />
              <h3 className="text-sm font-bold">Tanda Tangan Persetujuan</h3>
            </div>
            <p className="text-xs text-[#5B91A3]">
              Periksa rincian di atas. Isi nama Anda, bubuhkan tanda tangan, lalu
              pilih <strong>Setujui</strong> atau <strong>Tolak</strong>.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Nama Penyetuju *
              </label>
              <input
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                placeholder="Contoh: Budi Santoso (Manager Finance)"
                className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
              />
            </div>
            <SignaturePad
              value={signature}
              onChange={setSignature}
              label="Tanda Tangan Penyetuju"
            />
            {error && (
              <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                {error}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => void submit("REJECTED")}
                className="py-2.5 rounded-xl border border-[#8E1523]/40 text-[#8E1523] text-sm font-semibold hover:bg-[#8E1523]/5 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submitting === "REJECTED" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                Tolak
              </button>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => void submit("APPROVED")}
                className="py-2.5 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submitting === "APPROVED" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Setujui &amp; TTD
              </button>
            </div>
          </div>
        )}

        <p className="text-center text-[10px] text-slate-400 print:hidden">
          Dokumen digital dibuat dengan AnyConverter
        </p>
      </div>
    </div>
  );
}
