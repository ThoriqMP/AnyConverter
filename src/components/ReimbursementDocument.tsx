import { formatCurrency } from "@/lib/format";
import { formatTerbilangRupiah } from "@/lib/petty-cash/ledger";
import type { ReimbursementRequestWithItems } from "@/types/database";

export const REIMBURSEMENT_TYPE_LABELS = {
  PENGAJUAN: "Pengajuan Dana",
  REIMBURSEMENT: "Reimbursement",
} as const;

export const REIMBURSEMENT_STATUS_LABELS = {
  DRAFT: "Draft",
  PENDING_SIGN: "Menunggu TTD",
  APPROVED: "Disetujui",
  PAID: "Sudah Dibayar",
  REJECTED: "Ditolak",
} as const;

export const REIMBURSEMENT_STATUS_STYLES = {
  DRAFT: "bg-slate-100 text-slate-600 border-slate-200",
  PENDING_SIGN: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-[#CFEAE0] text-[#131B2B] border-[#B7D894]",
  PAID: "bg-[#A6C8E2]/40 text-[#2F4A63] border-[#619DC6]",
  REJECTED: "bg-[#8E1523]/10 text-[#8E1523] border-[#8E1523]/30",
} as const;

function formatLongDate(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function ReimbursementDocument({
  request,
  companyName,
  companyLogo,
}: {
  request: ReimbursementRequestWithItems;
  companyName: string;
  companyLogo: string | null;
}) {
  const typeLabel = REIMBURSEMENT_TYPE_LABELS[request.request_type];
  const isReimburse = request.request_type === "REIMBURSEMENT";

  return (
    <div className="bg-white text-[#131B2B] space-y-5">
      {/* Kop */}
      <div className="flex items-center gap-3 pb-4 border-b-2 border-[#2F4A63]">
        {companyLogo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={companyLogo}
            alt={companyName}
            className="h-11 w-auto object-contain"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm sm:text-base font-bold truncate">{companyName}</p>
          <p className="text-[11px] text-[#5B91A3]">
            Formulir {typeLabel}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-[#5B91A3]">No.</p>
          <p className="text-xs font-mono font-bold">{request.request_no}</p>
        </div>
      </div>

      <h2 className="text-center text-base sm:text-lg font-bold uppercase tracking-wide">
        {isReimburse ? "Formulir Reimbursement" : "Formulir Pengajuan Dana"}
      </h2>

      {/* Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
        <InfoRow label="Tanggal" value={formatLongDate(request.request_date)} />
        <InfoRow label="Pemohon" value={request.requester_name} />
        <InfoRow label="Divisi / Bagian" value={request.requester_division || "-"} />
        <InfoRow label="Kategori" value={request.category || "-"} />
        <InfoRow label="Metode Pembayaran" value={request.payment_method || "-"} />
        <InfoRow label="Rekening Tujuan" value={request.bank_account_info || "-"} />
        <div className="sm:col-span-2">
          <InfoRow label="Keperluan" value={request.title} />
        </div>
      </div>

      {/* Items */}
      <div className="overflow-x-auto rounded-xl border border-[#A6C8E2]">
        <table className="w-full text-xs">
          <thead className="bg-[#F4F8FB] text-[#2F4A63]">
            <tr>
              <th className="px-3 py-2 text-left w-10">No</th>
              <th className="px-3 py-2 text-left">Uraian</th>
              <th className="px-3 py-2 text-left hidden sm:table-cell">Keterangan</th>
              <th className="px-3 py-2 text-right">Nominal (Rp)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {request.items.map((it) => (
              <tr key={it.id}>
                <td className="px-3 py-2 tabular-nums">{it.row_number}</td>
                <td className="px-3 py-2">
                  {it.description}
                  {it.notes && (
                    <span className="block sm:hidden text-[10px] text-slate-500">
                      {it.notes}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-slate-500 hidden sm:table-cell">
                  {it.notes || "-"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatCurrency(it.amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-[#F4F8FB] font-bold">
            <tr>
              <td className="px-3 py-2" colSpan={2}>
                Total
              </td>
              <td className="hidden sm:table-cell" />
              <td className="px-3 py-2 text-right tabular-nums">
                {formatCurrency(request.total_amount)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-xs italic text-[#2F4A63] bg-[#F4F8FB] border border-[#A6C8E2]/60 rounded-xl px-3 py-2">
        Terbilang: {formatTerbilangRupiah(Number(request.total_amount || 0))}
      </p>

      {request.notes && (
        <div className="text-xs">
          <p className="font-semibold text-[#5B91A3] mb-0.5">Catatan</p>
          <p className="whitespace-pre-line">{request.notes}</p>
        </div>
      )}

      {request.attachments && request.attachments.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#5B91A3]">
            Lampiran Bukti ({request.attachments.length})
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {request.attachments.map((src, i) => (
              <a key={i} href={src} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`Lampiran ${i + 1}`}
                  className="w-full aspect-square object-cover rounded-lg border border-[#A6C8E2]"
                />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Signatures */}
      <div className="grid grid-cols-2 gap-4 pt-3">
        <SignatureBox
          title="Diajukan oleh"
          name={request.requester_name}
          signature={request.creator_signature_data_url ?? null}
        />
        <SignatureBox
          title={request.status === "REJECTED" ? "Ditolak oleh" : "Disetujui oleh"}
          name={request.approver_name}
          signature={request.approver_signature_data_url ?? null}
          signedAt={request.approver_signed_at ?? null}
        />
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="w-32 shrink-0 text-[#5B91A3]">{label}</span>
      <span className="font-medium break-words min-w-0">: {value}</span>
    </div>
  );
}

function SignatureBox({
  title,
  name,
  signature,
  signedAt,
}: {
  title: string;
  name: string | null;
  signature: string | null;
  signedAt?: string | null;
}) {
  return (
    <div className="text-center text-xs">
      <p className="text-[#5B91A3] mb-1">{title}</p>
      <div className="h-20 flex items-center justify-center border-b border-dashed border-[#A6C8E2]">
        {signature ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={signature} alt={`TTD ${title}`} className="max-h-20 object-contain" />
        ) : (
          <span className="text-[10px] text-slate-400 italic">Belum ditandatangani</span>
        )}
      </div>
      <p className="font-semibold mt-1">{name || "(..................)"}</p>
      {signedAt && (
        <p className="text-[10px] text-[#5B91A3]">
          {new Date(signedAt).toLocaleString("id-ID", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      )}
    </div>
  );
}
