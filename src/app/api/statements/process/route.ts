import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseBcaStatementPdf } from "@/lib/parsers/bca-parser";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localCreateStatementWithTransactions,
  localListRules,
} from "@/lib/local-store";
import type { MappingRule } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

const EPHEMERAL_STORAGE_MARKER = "ephemeral-deleted";

const processSchema = z.object({
  storage_path: z.string().min(1, "storage_path wajib diisi"),
  original_filename: z.string().min(1, "original_filename wajib diisi"),
});

export async function POST(request: Request) {
  try {
    // Local Dev Mode (no Supabase required): parse directly in memory without saving PDF to disk
    if (isLocalDevMode()) {
      const formData = await request.formData();
      const file = formData.get("file");

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "File PDF tidak ditemukan dalam request." },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const pdfBuffer = new Uint8Array(arrayBuffer);
      const mappingRules = localListRules();
      const parsed = await parseBcaStatementPdf(pdfBuffer, mappingRules);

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

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized. Silakan login terlebih dahulu." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsedBody = processSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message ?? "Payload tidak valid" },
        { status: 400 }
      );
    }

    const { storage_path, original_filename } = parsedBody.data;

    // Defense-in-depth: ensure user can only process files inside their own folder
    if (!storage_path.startsWith(`${user.id}/`)) {
      return NextResponse.json(
        { error: "Forbidden: Anda tidak memiliki akses ke file ini." },
        { status: 403 }
      );
    }

    // Resolve user's personal workspace
    let { data: workspace } = await supabase
      .from("workspaces")
      .select("id")
      .eq("user_id", user.id)
      .single();

    if (!workspace) {
      const { data: created, error: createWsError } = await supabase
        .from("workspaces")
        .insert({ user_id: user.id, name: "Personal Workspace" })
        .select("id")
        .single();

      if (createWsError || !created) {
        return NextResponse.json(
          { error: "Gagal menyiapkan Personal Workspace." },
          { status: 500 }
        );
      }
      workspace = created;
    }

    // Load workspace mapping rules ordered by priority DESC
    const { data: rulesData } = await supabase
      .from("mapping_rules")
      .select("keyword, account_classification, default_note, priority")
      .eq("workspace_id", workspace.id)
      .order("priority", { ascending: false });

    const mappingRules = (rulesData ?? []) as Pick<
      MappingRule,
      "keyword" | "account_classification" | "default_note" | "priority"
    >[];

    // Download PDF from temporary Supabase Storage bucket, then immediately delete it
    let pdfBuffer: Uint8Array;
    try {
      const { data: fileBlob, error: downloadError } = await supabase.storage
        .from("bca-statements")
        .download(storage_path);

      if (downloadError || !fileBlob) {
        return NextResponse.json(
          {
            error: `Gagal mengunduh file PDF sementara: ${downloadError?.message ?? "File tidak ditemukan"}`,
          },
          { status: 404 }
        );
      }

      const arrayBuffer = await fileBlob.arrayBuffer();
      pdfBuffer = new Uint8Array(arrayBuffer);
    } finally {
      // Zero-retention policy: always remove the temporary PDF file immediately
      await supabase.storage.from("bca-statements").remove([storage_path]);
    }

    // Parse BCA e-Statement PDF in memory
    const parsed = await parseBcaStatementPdf(pdfBuffer, mappingRules);

    // Insert statement header (PDF is never persisted)
    const { data: statementRow, error: insertStmtError } = await supabase
      .from("statements")
      .insert({
        workspace_id: workspace.id,
        original_filename,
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
          error: `Gagal menyimpan header statement: ${insertStmtError?.message ?? "Unknown error"}`,
        },
        { status: 500 }
      );
    }

    // Batch insert extracted transactions (chunks of 500 rows)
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

    const CHUNK_SIZE = 500;
    for (let i = 0; i < txPayload.length; i += CHUNK_SIZE) {
      const chunk = txPayload.slice(i, i + CHUNK_SIZE);
      const { error: insertTxError } = await supabase
        .from("statement_transactions")
        .insert(chunk);

      if (insertTxError) {
        // Rollback statement header if transaction insert fails
        await supabase.from("statements").delete().eq("id", statementRow.id);
        return NextResponse.json(
          {
            error: `Gagal menyimpan baris transaksi: ${insertTxError.message}`,
          },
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
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat memproses PDF BCA.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
