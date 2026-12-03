import Decimal from "decimal.js";
import type { PettyCashVoucherWithItems } from "@/types/database";

export interface PettyCashLedgerRow extends PettyCashVoucherWithItems {
  row_index: number;
  amount_in: number;
  amount_out: number;
  running_balance: number | null;
}

export interface PettyCashLedgerResult {
  rows: PettyCashLedgerRow[];
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  closingBalance: number;
  draftCount: number;
}

/**
 * Computes chronological running balance (`Saldo Sebelumnya + Masuk - Keluar`)
 * using Decimal.js. DRAFT vouchers are excluded from balance calculations
 * (`running_balance: null`) until approved.
 */
export function computePettyCashLedger(
  openingBalance: string | number,
  vouchers: PettyCashVoucherWithItems[]
): PettyCashLedgerResult {
  const sorted = [...vouchers].sort(
    (a, b) =>
      a.voucher_date.localeCompare(b.voucher_date) ||
      a.created_at.localeCompare(b.created_at) ||
      a.id.localeCompare(b.id)
  );

  let balance = new Decimal(openingBalance || 0);
  const openingNum = balance.toNumber();
  let totalIn = new Decimal(0);
  let totalOut = new Decimal(0);
  let draftCount = 0;

  const rows: PettyCashLedgerRow[] = sorted.map((v, idx) => {
    const amt = Decimal.max(0, new Decimal(v.total_amount || 0));
    const isIn = v.direction === "IN";

    if (v.status === "DRAFT") {
      draftCount += 1;
      return {
        ...v,
        row_index: idx + 1,
        amount_in: isIn ? amt.toNumber() : 0,
        amount_out: isIn ? 0 : amt.toNumber(),
        running_balance: null,
      };
    }

    if (isIn) {
      balance = balance.plus(amt);
      totalIn = totalIn.plus(amt);
    } else {
      balance = balance.minus(amt);
      totalOut = totalOut.plus(amt);
    }

    return {
      ...v,
      row_index: idx + 1,
      amount_in: isIn ? amt.toNumber() : 0,
      amount_out: isIn ? 0 : amt.toNumber(),
      running_balance: balance.toDecimalPlaces(2).toNumber(),
    };
  });

  return {
    rows,
    openingBalance: openingNum,
    totalIn: totalIn.toDecimalPlaces(2).toNumber(),
    totalOut: totalOut.toDecimalPlaces(2).toNumber(),
    closingBalance: balance.toDecimalPlaces(2).toNumber(),
    draftCount,
  };
}

const SATUAN = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

function terbilangInt(n: number): string {
  if (n < 12) return SATUAN[n] ?? "";
  if (n < 20) return `${terbilangInt(n - 10)} belas`;
  if (n < 100) {
    return `${terbilangInt(Math.floor(n / 10))} puluh ${terbilangInt(n % 10)}`.trim();
  }
  if (n < 200) return `seratus ${terbilangInt(n - 100)}`.trim();
  if (n < 1000) {
    return `${terbilangInt(Math.floor(n / 100))} ratus ${terbilangInt(n % 100)}`.trim();
  }
  if (n < 2000) return `seribu ${terbilangInt(n - 1000)}`.trim();
  if (n < 1_000_000) {
    return `${terbilangInt(Math.floor(n / 1000))} ribu ${terbilangInt(n % 1000)}`.trim();
  }
  if (n < 1_000_000_000) {
    return `${terbilangInt(Math.floor(n / 1_000_000))} juta ${terbilangInt(n % 1_000_000)}`.trim();
  }
  if (n < 1_000_000_000_000) {
    return `${terbilangInt(Math.floor(n / 1_000_000_000))} miliar ${terbilangInt(n % 1_000_000_000)}`.trim();
  }
  return String(n);
}

export function formatTerbilangRupiah(amount: number): string {
  const intVal = Math.floor(Math.abs(amount));
  if (intVal === 0) return "Nol rupiah";
  const words = terbilangInt(intVal).replace(/\s+/g, " ").trim();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} rupiah`;
}
