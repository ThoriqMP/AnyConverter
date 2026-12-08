import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetCashflowBundle } from "@/lib/local-store";
import {
  computeAccountBalances,
  computeOperationalCashflow,
} from "@/lib/cashflow/engine";
import type {
  CashAccount,
  CashTransaction,
  CashTransfer,
  CashflowInvoice,
} from "@/types/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { workspace } = await requireWorkspace();

    let accounts: CashAccount[] = [];
    let transfers: CashTransfer[] = [];
    let transactions: CashTransaction[] = [];
    let invoices: CashflowInvoice[] = [];

    if (isLocalDevMode()) {
      const bundle = localGetCashflowBundle(workspace.id);
      accounts = bundle.accounts;
      transfers = bundle.transfers;
      transactions = bundle.transactions;
      invoices = bundle.invoices;
    } else {
      const supabase = await createClient();
      const [accRes, trRes, txRes, invRes] = await Promise.all([
        supabase.from("cash_accounts").select("*").eq("workspace_id", workspace.id),
        supabase
          .from("cash_transfers")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("transfer_date", { ascending: false }),
        supabase
          .from("cash_transactions")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("tx_date", { ascending: false }),
        supabase
          .from("cashflow_invoices")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("due_date", { ascending: true }),
      ]);
      accounts = (accRes.data ?? []) as CashAccount[];
      transfers = (trRes.data ?? []) as CashTransfer[];
      transactions = (txRes.data ?? []) as CashTransaction[];
      invoices = (invRes.data ?? []) as CashflowInvoice[];
    }

    const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
    const balances = computeAccountBalances(accounts, transactions, transfers);
    const ops = computeOperationalCashflow(transactions);

    const wb = new ExcelJS.Workbook();
    wb.creator = "AnyConverter";

    // Sheet 1: Ringkasan
    const s1 = wb.addWorksheet("Ringkasan Cash Flow");
    s1.addRow([`LAPORAN CASH FLOW — ${workspace.name}`]);
    s1.getRow(1).font = { bold: true, size: 14 };
    s1.addRow([]);
    s1.addRow(["Total Pemasukan Operasional (Cash In)", ops.totalIn]);
    s1.addRow(["Total Pengeluaran Operasional (Cash Out)", ops.totalOut]);
    s1.addRow(["Arus Kas Bersih (Net Cash Flow)", ops.netCashFlow]);
    s1.addRow(["Catatan: Transfer antar-akun & replenishment petty cash tidak dihitung sebagai pemasukan/beban."]);
    s1.addRow([]);
    s1.addRow(["Akun Kas / Bank", "Tipe", "Saldo Awal", "Cash In", "Cash Out", "Transfer Masuk", "Transfer Keluar", "Saldo Akhir"]);
    s1.getRow(8).font = { bold: true };
    for (const b of balances) {
      s1.addRow([
        b.account.name,
        b.account.account_type,
        Number(b.account.opening_balance),
        b.inflow,
        b.outflow,
        b.transferIn,
        b.transferOut,
        b.currentBalance,
      ]);
    }
    s1.columns.forEach((c) => {
      c.width = 20;
    });

    // Sheet 2: Mutasi Cash In & Out
    const s2 = wb.addWorksheet("Mutasi Cash In Out");
    s2.addRow([
      "Tanggal",
      "Akun",
      "Arah",
      "Kategori",
      "Proyek",
      "Divisi",
      "Deskripsi",
      "Masuk (Rp)",
      "Keluar (Rp)",
    ]);
    s2.getRow(1).font = { bold: true };
    for (const tx of transactions) {
      s2.addRow([
        tx.tx_date,
        accountMap.get(tx.account_id) ?? "-",
        tx.direction === "IN" ? "Cash In" : "Cash Out",
        tx.category,
        tx.project_tag ?? "",
        tx.division_tag ?? "",
        tx.description,
        tx.direction === "IN" ? Number(tx.amount) : 0,
        tx.direction === "OUT" ? Number(tx.amount) : 0,
      ]);
    }
    s2.columns.forEach((c) => {
      c.width = 20;
    });

    // Sheet 3: Transfer & AR/AP
    const s3 = wb.addWorksheet("Transfer & AR-AP");
    s3.addRow(["TRANSFER ANTAR-AKUN & REPLENISHMENT"]);
    s3.getRow(1).font = { bold: true };
    s3.addRow(["Tanggal", "Dari Akun", "Ke Akun", "Jenis", "Nominal", "Catatan"]);
    for (const tr of transfers) {
      s3.addRow([
        tr.transfer_date,
        accountMap.get(tr.from_account_id) ?? "-",
        accountMap.get(tr.to_account_id) ?? "-",
        tr.transfer_type,
        Number(tr.amount),
        tr.notes ?? "",
      ]);
    }
    s3.addRow([]);
    s3.addRow(["PIUTANG & UTANG (AR/AP)"]);
    s3.addRow(["Jenis", "Pihak", "No. Invoice", "Jatuh Tempo", "Total", "Terbayar", "Sisa", "Status"]);
    for (const inv of invoices) {
      s3.addRow([
        inv.kind,
        inv.party_name,
        inv.invoice_no ?? "-",
        inv.due_date,
        Number(inv.total_amount),
        Number(inv.paid_amount),
        Number(inv.outstanding_balance),
        inv.status,
      ]);
    }
    s3.columns.forEach((c) => {
      c.width = 20;
    });

    const buf = await wb.xlsx.writeBuffer();
    const safeName = workspace.name.replace(/[^a-zA-Z0-9_-]+/g, "_");
    return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Laporan_CashFlow_${safeName}.xlsx"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    console.error("Cash flow export error:", err);
    return NextResponse.json(
      { error: "Gagal mengekspor laporan Cash Flow." },
      { status: 500 }
    );
  }
}
