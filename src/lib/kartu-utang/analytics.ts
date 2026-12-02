import Decimal from "decimal.js";
import type {
  AgingBucket,
  DebtDocumentType,
  DebtStatus,
  DebtTaxType,
  DebtTransaction,
  DebtVendor,
} from "@/types/database";

export const DEBT_DOCUMENT_TYPE_LABELS: Record<string, string> = {
  INVOICE: "Invoice",
  INVOICE_FAKTUR_PAJAK: "Invoice + Faktur Pajak",
  KWITANSI: "Kwitansi",
  NOTA: "Nota / Bon",
  PROFORMA: "Proforma Invoice",
};

export function formatDebtDocumentType(docType?: string | null): string {
  if (!docType) return "Invoice";
  return DEBT_DOCUMENT_TYPE_LABELS[docType] ?? docType;
}

export const AGING_BUCKET_LABELS: Record<AgingBucket, string> = {
  NOT_DUE: "Belum Jatuh Tempo",
  "0_30": "0–30 Hari",
  "31_60": "31–60 Hari",
  "61_90": "61–90 Hari",
  OVER_90: "> 90 Hari",
};

export const DEBT_STATUS_LABELS: Record<DebtStatus, string> = {
  PAID: "Lunas",
  PARTIAL: "Sebagian",
  UNPAID: "Belum Lunas",
  OVERDUE: "Jatuh Tempo",
};

export interface ComputedDebtFields {
  amount: string;
  ppn_amount: string;
  pph_amount: string;
  total_amount: string;
  outstanding_balance: string;
  status: DebtStatus;
}

/**
 * Computes normalized monetary fields and status for a debt transaction using Decimal.js.
 */
export function computeDebtTransactionFields(input: {
  qty?: string | number | null;
  unit_price?: string | number | null;
  amount?: string | number | null;
  ppn_rate?: string | number | null;
  ppn_amount?: string | number | null;
  pph_rate?: string | number | null;
  pph_amount?: string | number | null;
  other_fee?: string | number | null;
  bank_admin_fee?: string | number | null;
  total_amount?: string | number | null;
  payment_amount?: string | number | null;
  due_date?: string | null;
  referenceDate?: string;
}): ComputedDebtFields {
  const qty = toDec(input.qty);
  const unitPrice = toDec(input.unit_price);
  const explicitAmount = toDec(input.amount);
  const amount =
    explicitAmount.gt(0) || qty.eq(0)
      ? explicitAmount
      : qty.times(unitPrice).toDecimalPlaces(2);

  const ppnRate = toDec(input.ppn_rate);
  const explicitPpn = input.ppn_amount !== undefined && input.ppn_amount !== null && input.ppn_amount !== ""
    ? toDec(input.ppn_amount)
    : null;
  const ppnAmount =
    explicitPpn !== null
      ? explicitPpn
      : amount.times(ppnRate).div(100).toDecimalPlaces(2);

  const pphRate = toDec(input.pph_rate);
  const explicitPph =
    input.pph_amount !== undefined &&
    input.pph_amount !== null &&
    input.pph_amount !== ""
      ? toDec(input.pph_amount)
      : null;
  const pphAmount =
    explicitPph !== null
      ? explicitPph
      : amount.times(pphRate).div(100).toDecimalPlaces(2);

  const otherFee = toDec(input.other_fee);
  const bankAdminFee = toDec(input.bank_admin_fee);

  const explicitTotal =
    input.total_amount !== undefined &&
    input.total_amount !== null &&
    input.total_amount !== "" &&
    toDec(input.total_amount).gt(0)
      ? toDec(input.total_amount)
      : null;

  const totalAmount =
    explicitTotal !== null
      ? explicitTotal
      : amount
          .plus(ppnAmount)
          .plus(otherFee)
          .minus(pphAmount)
          .minus(bankAdminFee)
          .toDecimalPlaces(2);

  const paid = toDec(input.payment_amount);
  const outstanding = Decimal.max(0, totalAmount.minus(paid)).toDecimalPlaces(2);

  const status = resolveDebtStatus(
    totalAmount,
    paid,
    outstanding,
    input.due_date ?? null,
    input.referenceDate
  );

  return {
    amount: amount.toFixed(2),
    ppn_amount: ppnAmount.toFixed(2),
    pph_amount: pphAmount.toFixed(2),
    total_amount: totalAmount.toFixed(2),
    outstanding_balance: outstanding.toFixed(2),
    status,
  };
}

export function resolveDebtStatus(
  total: Decimal,
  paid: Decimal,
  outstanding: Decimal,
  dueDate: string | null,
  referenceDate?: string
): DebtStatus {
  if (outstanding.lte(0.01) && total.gt(0)) {
    return "PAID";
  }
  if (outstanding.lte(0) && total.eq(0)) {
    return "PAID";
  }
  const today = referenceDate ?? new Date().toISOString().slice(0, 10);
  if (dueDate && dueDate < today) {
    return "OVERDUE";
  }
  if (paid.gt(0)) {
    return "PARTIAL";
  }
  return "UNPAID";
}

export function getAgingInfo(
  dueDate: string | null,
  invoiceDate: string | null,
  outstandingBalance: string | number,
  referenceDate?: string
): { daysOverdue: number; bucket: AgingBucket } {
  const outstanding = toDec(outstandingBalance);
  if (outstanding.lte(0)) {
    return { daysOverdue: 0, bucket: "NOT_DUE" };
  }
  const targetDate = dueDate || invoiceDate;
  if (!targetDate) {
    return { daysOverdue: 0, bucket: "NOT_DUE" };
  }
  const todayStr = referenceDate ?? new Date().toISOString().slice(0, 10);
  const diffMs =
    Date.parse(`${todayStr}T00:00:00Z`) - Date.parse(`${targetDate}T00:00:00Z`);
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (days <= 0) return { daysOverdue: 0, bucket: "NOT_DUE" };
  if (days <= 30) return { daysOverdue: days, bucket: "0_30" };
  if (days <= 60) return { daysOverdue: days, bucket: "31_60" };
  if (days <= 90) return { daysOverdue: days, bucket: "61_90" };
  return { daysOverdue: days, bucket: "OVER_90" };
}

export interface VendorSummary {
  vendor_id: string;
  vendor_name: string;
  category: string;
  tax_type: DebtTaxType;
  bank_name: string | null;
  bank_account_holder: string | null;
  bank_account_number: string | null;
  invoice_count: number;
  unpaid_count: number;
  total_amount: number;
  paid_amount: number;
  outstanding_balance: number;
  aging: Record<AgingBucket, number>;
}

export interface CategorySummary {
  category: string;
  invoice_count: number;
  total_amount: number;
  paid_amount: number;
  outstanding_balance: number;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  billed: number;
  paid: number;
}

export interface BranchAnalytics {
  kpi: {
    total_billed: number;
    total_paid: number;
    total_outstanding: number;
    total_overdue: number;
    overdue_ratio: number;
    total_vendors: number;
    active_vendors: number;
    total_transactions: number;
    unpaid_transactions: number;
  };
  aging: Record<AgingBucket, { amount: number; count: number }>;
  taxBreakdown: {
    PPN: { total: number; outstanding: number; count: number };
    NON_PPN: { total: number; outstanding: number; count: number };
  };
  vendorSummaries: VendorSummary[];
  categorySummaries: CategorySummary[];
  monthlyTrend: MonthlyTrendPoint[];
}

export function buildBranchAnalytics(
  vendors: DebtVendor[],
  transactions: DebtTransaction[],
  referenceDate?: string
): BranchAnalytics {
  const vendorMap = new Map<string, DebtVendor>();
  for (const v of vendors) vendorMap.set(v.id, v);

  const aging: Record<AgingBucket, { amount: number; count: number }> = {
    NOT_DUE: { amount: 0, count: 0 },
    "0_30": { amount: 0, count: 0 },
    "31_60": { amount: 0, count: 0 },
    "61_90": { amount: 0, count: 0 },
    OVER_90: { amount: 0, count: 0 },
  };

  const taxBreakdown = {
    PPN: { total: 0, outstanding: 0, count: 0 },
    NON_PPN: { total: 0, outstanding: 0, count: 0 },
  };

  const vendorAgg = new Map<string, VendorSummary>();
  for (const v of vendors) {
    vendorAgg.set(v.id, {
      vendor_id: v.id,
      vendor_name: v.vendor_name,
      category: v.category || "Umum",
      tax_type: v.tax_type,
      bank_name: v.bank_name,
      bank_account_holder: v.bank_account_holder,
      bank_account_number: v.bank_account_number,
      invoice_count: 0,
      unpaid_count: 0,
      total_amount: 0,
      paid_amount: 0,
      outstanding_balance: 0,
      aging: { NOT_DUE: 0, "0_30": 0, "31_60": 0, "61_90": 0, OVER_90: 0 },
    });
  }

  const categoryAgg = new Map<string, CategorySummary>();
  const monthAgg = new Map<string, MonthlyTrendPoint>();

  let totalBilled = 0;
  let totalPaid = 0;
  let totalOutstanding = 0;
  let totalOverdue = 0;
  let unpaidTx = 0;

  for (const tx of transactions) {
    const v = vendorMap.get(tx.vendor_id);
    const total = toNum(tx.total_amount);
    const paid = toNum(tx.payment_amount);
    const outstanding = toNum(tx.outstanding_balance);

    totalBilled += total;
    totalPaid += paid;
    totalOutstanding += outstanding;
    if (outstanding > 0.01) unpaidTx += 1;

    const { daysOverdue, bucket } = getAgingInfo(
      tx.due_date,
      tx.invoice_date,
      outstanding,
      referenceDate
    );
    if (outstanding > 0.01) {
      aging[bucket].amount += outstanding;
      aging[bucket].count += 1;
      if (daysOverdue > 0) {
        totalOverdue += outstanding;
      }
    }

    const taxType: DebtTaxType = v?.tax_type ?? "PPN";
    taxBreakdown[taxType].total += total;
    taxBreakdown[taxType].outstanding += outstanding;
    taxBreakdown[taxType].count += 1;

    const vSum = vendorAgg.get(tx.vendor_id);
    if (vSum) {
      vSum.invoice_count += 1;
      if (outstanding > 0.01) vSum.unpaid_count += 1;
      vSum.total_amount += total;
      vSum.paid_amount += paid;
      vSum.outstanding_balance += outstanding;
      if (outstanding > 0.01) {
        vSum.aging[bucket] += outstanding;
      }
    }

    const cat = (tx.category || v?.category || "Umum").trim() || "Umum";
    const cSum = categoryAgg.get(cat) ?? {
      category: cat,
      invoice_count: 0,
      total_amount: 0,
      paid_amount: 0,
      outstanding_balance: 0,
    };
    cSum.invoice_count += 1;
    cSum.total_amount += total;
    cSum.paid_amount += paid;
    cSum.outstanding_balance += outstanding;
    categoryAgg.set(cat, cSum);

    if (tx.invoice_date) {
      const m = tx.invoice_date.slice(0, 7);
      const pt = monthAgg.get(m) ?? { month: m, billed: 0, paid: 0 };
      pt.billed += total;
      monthAgg.set(m, pt);
    }
    if (tx.payment_date && paid > 0) {
      const m = tx.payment_date.slice(0, 7);
      const pt = monthAgg.get(m) ?? { month: m, billed: 0, paid: 0 };
      pt.paid += paid;
      monthAgg.set(m, pt);
    }
  }

  const vendorSummaries = [...vendorAgg.values()].sort(
    (a, b) => b.outstanding_balance - a.outstanding_balance
  );
  const categorySummaries = [...categoryAgg.values()].sort(
    (a, b) => b.outstanding_balance - a.outstanding_balance
  );
  const monthlyTrend = [...monthAgg.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12);

  const activeVendors = vendorSummaries.filter(
    (v) => v.outstanding_balance > 0.01
  ).length;

  return {
    kpi: {
      total_billed: totalBilled,
      total_paid: totalPaid,
      total_outstanding: totalOutstanding,
      total_overdue: totalOverdue,
      overdue_ratio:
        totalOutstanding > 0 ? (totalOverdue / totalOutstanding) * 100 : 0,
      total_vendors: vendors.length,
      active_vendors: activeVendors,
      total_transactions: transactions.length,
      unpaid_transactions: unpaidTx,
    },
    aging,
    taxBreakdown,
    vendorSummaries,
    categorySummaries,
    monthlyTrend,
  };
}

function toDec(val: string | number | null | undefined): Decimal {
  if (val === null || val === undefined || val === "") return new Decimal(0);
  try {
    return new Decimal(val);
  } catch {
    return new Decimal(0);
  }
}

function toNum(val: string | number | null | undefined): number {
  return toDec(val).toNumber();
}
