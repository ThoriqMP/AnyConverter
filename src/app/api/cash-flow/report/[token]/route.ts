import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import Decimal from "decimal.js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localGetCashflowBundle,
  localGetCashflowReportLinkByToken,
} from "@/lib/local-store";
import { computeAccountBalances } from "@/lib/cashflow/engine";
import type {
  CashAccount,
  CashTransaction,
  CashTransfer,
  CashflowReportLink,
} from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const verifySchema = z.object({
  accessCode: z.string().trim().min(1, "Token kredensial wajib diisi.").max(64),
});

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toUpperCase());
  const bufB = Buffer.from(b.trim().toUpperCase());
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: "Link laporan tidak valid." }, { status: 400 });
    }

    const parsed = verifySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Token tidak valid." },
        { status: 400 }
      );
    }

    let link: CashflowReportLink | null = null;
    let accounts: CashAccount[] = [];
    let transactions: CashTransaction[] = [];
    let transfers: CashTransfer[] = [];

    if (isLocalDevMode()) {
      const found = localGetCashflowReportLinkByToken(token);
      if (!found) {
        return NextResponse.json({ error: "Laporan tidak ditemukan." }, { status: 404 });
      }
      link = found.link;
      if (!link.is_active) {
        return NextResponse.json({ error: "Link laporan telah dinonaktifkan." }, { status: 403 });
      }
      if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
        return NextResponse.json({ error: "Link laporan sudah kedaluwarsa." }, { status: 410 });
      }
      if (!timingSafeMatch(parsed.data.accessCode, link.access_code)) {
        return NextResponse.json({ error: "Token kredensial salah." }, { status: 401 });
      }
      const bundle = localGetCashflowBundle(link.workspace_id);
      accounts = bundle.accounts;
      transactions = bundle.transactions;
      transfers = bundle.transfers;
    } else {
      const admin = createAdminClient();
      const { data: linkData } = await admin
        .from("cashflow_report_links")
        .select("*")
        .eq("share_token", token)
        .maybeSingle();

      if (!linkData) {
        return NextResponse.json({ error: "Laporan tidak ditemukan." }, { status: 404 });
      }
      link = linkData as CashflowReportLink;
      if (!link.is_active) {
        return NextResponse.json({ error: "Link laporan telah dinonaktifkan." }, { status: 403 });
      }
      if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
        return NextResponse.json({ error: "Link laporan sudah kedaluwarsa." }, { status: 410 });
      }
      if (!timingSafeMatch(parsed.data.accessCode, link.access_code)) {
        return NextResponse.json({ error: "Token kredensial salah." }, { status: 401 });
      }

      const [accRes, txRes, trRes] = await Promise.all([
        admin.from("cash_accounts").select("*").eq("workspace_id", link.workspace_id),
        admin
          .from("cash_transactions")
          .select("*")
          .eq("workspace_id", link.workspace_id)
          .lte("tx_date", link.date_to)
          .order("tx_date", { ascending: false })
          .order("created_at", { ascending: false }),
        admin
          .from("cash_transfers")
          .select("*")
          .eq("workspace_id", link.workspace_id)
          .lte("transfer_date", link.date_to),
      ]);
      accounts = (accRes.data ?? []) as CashAccount[];
      transactions = (txRes.data ?? []) as CashTransaction[];
      transfers = (trRes.data ?? []) as CashTransfer[];
    }

    const scopedAccounts = link.account_id
      ? accounts.filter((a) => a.id === link!.account_id)
      : accounts;
    const scopedAccIds = new Set(scopedAccounts.map((a) => a.id));

    const beforeTxs = transactions.filter(
      (t) => t.tx_date < link!.date_from && scopedAccIds.has(t.account_id)
    );
    const beforeTransfers = transfers.filter(
      (tr) => tr.transfer_date < link!.date_from
    );
    const openingSummaries = computeAccountBalances(
      scopedAccounts,
      beforeTxs,
      beforeTransfers
    );
    const openingBalance = openingSummaries.reduce(
      (acc, s) => acc.plus(s.currentBalance),
      new Decimal(0)
    );

    const periodTxs = transactions.filter(
      (t) =>
        t.tx_date >= link!.date_from &&
        t.tx_date <= link!.date_to &&
        scopedAccIds.has(t.account_id)
    );
    const periodTransfers = transfers.filter(
      (tr) => tr.transfer_date >= link!.date_from && tr.transfer_date <= link!.date_to
    );

    let totalIn = new Decimal(0);
    let totalOut = new Decimal(0);
    for (const tx of periodTxs) {
      if (tx.direction === "IN") totalIn = totalIn.plus(tx.amount || 0);
      else totalOut = totalOut.plus(tx.amount || 0);
    }

    const closingSummaries = computeAccountBalances(
      scopedAccounts,
      transactions.filter(
        (t) => t.tx_date <= link!.date_to && scopedAccIds.has(t.account_id)
      ),
      [...beforeTransfers, ...periodTransfers]
    );
    const closingBalance = closingSummaries.reduce(
      (acc, s) => acc.plus(s.currentBalance),
      new Decimal(0)
    );

    const accNameMap = Object.fromEntries(accounts.map((a) => [a.id, a.name]));

    return NextResponse.json({
      openingBalance: openingBalance.toNumber(),
      totalIn: totalIn.toNumber(),
      totalOut: totalOut.toNumber(),
      netCashFlow: totalIn.minus(totalOut).toNumber(),
      closingBalance: closingBalance.toNumber(),
      accountSummaries: closingSummaries.map((s) => ({
        id: s.account.id,
        name: s.account.name,
        account_type: s.account.account_type,
        currentBalance: s.currentBalance,
      })),
      transactions: periodTxs.map((t) => ({
        id: t.id,
        tx_date: t.tx_date,
        account_name: accNameMap[t.account_id] ?? "-",
        direction: t.direction,
        category: t.category,
        project_tag: t.project_tag,
        division_tag: t.division_tag,
        description: t.description,
        amount: Number(t.amount || 0),
      })),
    });
  } catch (err) {
    console.error("Cash flow public report error:", err);
    return NextResponse.json(
      { error: "Gagal memverifikasi laporan Cash Flow." },
      { status: 500 }
    );
  }
}
