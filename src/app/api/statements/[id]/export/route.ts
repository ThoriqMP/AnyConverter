import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateAccountingExcelBuffer } from "@/lib/exporters/accounting-excel";
import { sanitizeFilename } from "@/lib/format";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetStatement, localGetTransactions } from "@/lib/local-store";
import type { Statement, StatementTransaction } from "@/types/database";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let typedStatement: Statement;
    let typedTransactions: StatementTransaction[];

    if (isLocalDevMode()) {
      const localStmt = localGetStatement(id);
      if (!localStmt) {
        return NextResponse.json(
          { error: "Statement tidak ditemukan." },
          { status: 404 }
        );
      }
      typedStatement = localStmt;
      typedTransactions = localGetTransactions(id);
    } else {
      const supabase = await createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const { data: statement, error: stmtError } = await supabase
        .from("statements")
        .select("*")
        .eq("id", id)
        .single();

      if (stmtError || !statement) {
        return NextResponse.json(
          { error: "Statement tidak ditemukan atau Anda tidak memiliki akses." },
          { status: 404 }
        );
      }

      const { data: transactions, error: txError } = await supabase
        .from("statement_transactions")
        .select("*")
        .eq("statement_id", id)
        .order("row_number", { ascending: true });

      if (txError) {
        return NextResponse.json(
          { error: `Gagal memuat transaksi: ${txError.message}` },
          { status: 500 }
        );
      }

      typedStatement = statement as Statement;
      typedTransactions = (transactions ?? []) as StatementTransaction[];
    }

    const excelBuffer = await generateAccountingExcelBuffer(
      typedStatement,
      typedTransactions
    );

    const baseName = typedStatement.original_filename.replace(/\.pdf$/i, "");
    const periodPart =
      typedStatement.period_year && typedStatement.period_month
        ? `${typedStatement.period_year}-${String(typedStatement.period_month).padStart(2, "0")}`
        : "statement";
    const downloadName = sanitizeFilename(
      `AnyConverter_${typedStatement.account_number ?? baseName}_${periodPart}.xlsx`
    );

    return new NextResponse(new Uint8Array(excelBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membuat file Excel.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
