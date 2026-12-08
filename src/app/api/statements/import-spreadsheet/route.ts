import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localCreateStatementWithTransactions,
  localListRules,
} from "@/lib/local-store";
import { parseBankSpreadsheet } from "@/lib/parsers/spreadsheet-parser";
import type { MappingRule } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

const EPHEMERAL_STORAGE_MARKER = "ephemeral-deleted";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File CSV atau Excel (.xlsx) tidak ditemukan dalam request." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith(".csv") &&
      !lowerName.endsWith(".xlsx") &&
      !lowerName.endsWith(".xls")
    ) {
      return NextResponse.json(
        { error: "Format file harus .csv atau .xlsx." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);

    if (isLocalDevMode()) {
      const mappingRules = localListRules();
      const parsed = await parseBankSpreadsheet(buffer, file.name, mappingRules);

      const statementRow = localCreateStatementWithTransactions(
        {
          original_filename: file.name,
          storage_path: EPHEMERAL_STORAGE_MARKER,
          account_number: parsed.account_number,
          account_holder_name: parsed.account_holder_name,
          period_month: parsed.period_month,
          period_year: parsed.period_year,
          currency: parsed.currency,
          opening_balance: parsed.opening_balance,
          closing_balance_pdf: parsed.closing_balance_pdf,
          closing_balance_calculated: parsed.closing_balance_calculated,
          is_balanced: parsed.is_balanced,
        },
        parsed.transactions.map((tx) => ({
          row_number: tx.row_number,
          transaction_date: tx.transaction_date,
          description: tx.description,
          debit: tx.debit,
          credit: tx.credit,
          running_balance: tx.running_balance,
          account_classification: tx.account_classification,
          note: tx.note,
        }))
      );

      return NextResponse.json({
        statement_id: statementRow.id,
        summary: {
          account_number: parsed.account_number,
          account_holder_name: parsed.account_holder_name,
          period_month: parsed.period_month,
          period_year: parsed.period_year,
          transaction_count: parsed.transactions.length,
          is_balanced: parsed.is_balanced,
        },
      });
    }

    const { workspace } = await requireWorkspace();
    const supabase = await createClient();

    const { data: rulesData } = await supabase
      .from("mapping_rules")
      .select("keyword, account_classification, default_note, priority")
      .eq("workspace_id", workspace.id)
      .order("priority", { ascending: false });

    const mappingRules = (rulesData ?? []) as Pick<
      MappingRule,
      "keyword" | "account_classification" | "default_note" | "priority"
    >[];

    const parsed = await parseBankSpreadsheet(buffer, file.name, mappingRules);

    const { data: statementRow, error: insertStmtError } = await supabase
      .from("statements")
      .insert({
        workspace_id: workspace.id,
        original_filename: file.name,
        storage_path: EPHEMERAL_STORAGE_MARKER,
        account_number: parsed.account_number,
        account_holder_name: parsed.account_holder_name,
        period_month: parsed.period_month,
        period_year: parsed.period_year,
        currency: parsed.currency,
        opening_balance: parsed.opening_balance,
        closing_balance_pdf: parsed.closing_balance_pdf,
        closing_balance_calculated: parsed.closing_balance_calculated,
        is_balanced: parsed.is_balanced,
      })
      .select("id")
      .single();

    if (insertStmtError || !statementRow) {
      return NextResponse.json(
        {
          error: `Gagal menyimpan header mutasi: ${insertStmtError?.message ?? "Unknown error"}`,
        },
        { status: 500 }
      );
    }

    if (parsed.transactions.length > 0) {
      const txPayload = parsed.transactions.map((tx) => ({
        statement_id: statementRow.id,
        row_number: tx.row_number,
        transaction_date: tx.transaction_date,
        description: tx.description,
        debit: tx.debit,
        credit: tx.credit,
        running_balance: tx.running_balance,
        account_classification: tx.account_classification,
        note: tx.note,
      }));

      const { error: insertTxError } = await supabase
        .from("statement_transactions")
        .insert(txPayload);

      if (insertTxError) {
        await supabase.from("statements").delete().eq("id", statementRow.id);
        return NextResponse.json(
          { error: `Gagal menyimpan baris mutasi: ${insertTxError.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      statement_id: statementRow.id,
      summary: {
        account_number: parsed.account_number,
        account_holder_name: parsed.account_holder_name,
        period_month: parsed.period_month,
        period_year: parsed.period_year,
        transaction_count: parsed.transactions.length,
        is_balanced: parsed.is_balanced,
      },
    });
  } catch (err) {
    console.error("Spreadsheet import error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memproses file CSV/XLSX.",
      },
      { status: 500 }
    );
  }
}
