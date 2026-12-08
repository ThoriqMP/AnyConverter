import Decimal from "decimal.js";
import type {
  CashAccount,
  CashTransaction,
  CashTransfer,
  CashflowInvoice,
  CashflowPeriodLock,
  CashflowRecurringRule,
  RecurringFrequency,
} from "@/types/database";

export interface AccountBalanceSummary {
  account: CashAccount;
  inflow: number;
  outflow: number;
  transferIn: number;
  transferOut: number;
  currentBalance: number;
}

export interface MonthlyCashflowPoint {
  month: string; // YYYY-MM
  inflow: number;
  outflow: number;
  net: number;
}

export interface CashflowProjection {
  currentLiquidity: number;
  upcomingReceivables30d: number;
  upcomingPayables30d: number;
  upcomingRecurringNet30d: number;
  projectedBalance30d: number;
}

export function computeAccountBalances(
  accounts: CashAccount[],
  transactions: CashTransaction[],
  transfers: CashTransfer[]
): AccountBalanceSummary[] {
  return accounts.map((account) => {
    let inflow = new Decimal(0);
    let outflow = new Decimal(0);
    let transferIn = new Decimal(0);
    let transferOut = new Decimal(0);

    for (const tx of transactions) {
      if (tx.account_id !== account.id) continue;
      if (tx.direction === "IN") inflow = inflow.plus(tx.amount || 0);
      else outflow = outflow.plus(tx.amount || 0);
    }

    for (const tr of transfers) {
      if (tr.to_account_id === account.id) {
        transferIn = transferIn.plus(tr.amount || 0);
      }
      if (tr.from_account_id === account.id) {
        transferOut = transferOut.plus(tr.amount || 0);
      }
    }

    const current = new Decimal(account.opening_balance || 0)
      .plus(inflow)
      .minus(outflow)
      .plus(transferIn)
      .minus(transferOut);

    return {
      account,
      inflow: inflow.toNumber(),
      outflow: outflow.toNumber(),
      transferIn: transferIn.toNumber(),
      transferOut: transferOut.toNumber(),
      currentBalance: current.toNumber(),
    };
  });
}

/**
 * Operational Cash Flow summary strictly excludes internal transfers and
 * petty cash replenishments so they are never double-counted as income/expense.
 */
export function computeOperationalCashflow(transactions: CashTransaction[]): {
  totalIn: number;
  totalOut: number;
  netCashFlow: number;
  monthly: MonthlyCashflowPoint[];
} {
  let totalIn = new Decimal(0);
  let totalOut = new Decimal(0);
  const byMonth = new Map<string, { in: Decimal; out: Decimal }>();

  for (const tx of transactions) {
    const month = tx.tx_date.slice(0, 7);
    const bucket = byMonth.get(month) ?? {
      in: new Decimal(0),
      out: new Decimal(0),
    };
    if (tx.direction === "IN") {
      totalIn = totalIn.plus(tx.amount || 0);
      bucket.in = bucket.in.plus(tx.amount || 0);
    } else {
      totalOut = totalOut.plus(tx.amount || 0);
      bucket.out = bucket.out.plus(tx.amount || 0);
    }
    byMonth.set(month, bucket);
  }

  const monthly = Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      inflow: v.in.toNumber(),
      outflow: v.out.toNumber(),
      net: v.in.minus(v.out).toNumber(),
    }));

  return {
    totalIn: totalIn.toNumber(),
    totalOut: totalOut.toNumber(),
    netCashFlow: totalIn.minus(totalOut).toNumber(),
    monthly,
  };
}

export function computeCashflowProjection(params: {
  accountSummaries: AccountBalanceSummary[];
  invoices: CashflowInvoice[];
  externalPayablesDue30d?: number;
  recurringRules: CashflowRecurringRule[];
  todayIso?: string;
}): CashflowProjection {
  const today = params.todayIso ?? new Date().toISOString().slice(0, 10);
  const horizonDate = addDaysIso(today, 30);

  const currentLiquidity = params.accountSummaries.reduce(
    (acc, a) => acc.plus(a.account.is_active ? a.currentBalance : 0),
    new Decimal(0)
  );

  let upcomingAr = new Decimal(0);
  let upcomingAp = new Decimal(params.externalPayablesDue30d ?? 0);

  for (const inv of params.invoices) {
    if (inv.status === "PAID") continue;
    if (inv.due_date > horizonDate) continue;
    const rem = new Decimal(inv.outstanding_balance || 0);
    if (inv.kind === "RECEIVABLE") upcomingAr = upcomingAr.plus(rem);
    else upcomingAp = upcomingAp.plus(rem);
  }

  let recurringNet = new Decimal(0);
  for (const r of params.recurringRules) {
    if (!r.is_active) continue;
    if (r.next_run_date <= horizonDate) {
      recurringNet =
        r.direction === "IN"
          ? recurringNet.plus(r.amount || 0)
          : recurringNet.minus(r.amount || 0);
    }
  }

  const projected = currentLiquidity
    .plus(upcomingAr)
    .minus(upcomingAp)
    .plus(recurringNet);

  return {
    currentLiquidity: currentLiquidity.toNumber(),
    upcomingReceivables30d: upcomingAr.toNumber(),
    upcomingPayables30d: upcomingAp.toNumber(),
    upcomingRecurringNet30d: recurringNet.toNumber(),
    projectedBalance30d: projected.toNumber(),
  };
}

export function isDateLocked(
  isoDate: string,
  locks: CashflowPeriodLock[]
): CashflowPeriodLock | null {
  const match = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return (
    locks.find((l) => l.period_year === year && l.period_month === month) ??
    null
  );
}

export function advanceRecurringDate(
  isoDate: string,
  frequency: RecurringFrequency
): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  if (frequency === "WEEKLY") {
    d.setUTCDate(d.getUTCDate() + 7);
  } else if (frequency === "MONTHLY") {
    d.setUTCMonth(d.getUTCMonth() + 1);
  } else {
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  }
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
