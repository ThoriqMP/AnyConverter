import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localGetStatement, localGetTransactions } from "@/lib/local-store";
import { StatementReviewClient } from "@/components/StatementReviewClient";
import type { Statement, StatementTransaction } from "@/types/database";

export default async function StatementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireWorkspace();

  if (isLocalDevMode()) {
    const statement = localGetStatement(id);
    if (!statement) {
      notFound();
    }
    const transactions = localGetTransactions(id);
    return (
      <StatementReviewClient
        statement={statement}
        initialTransactions={transactions}
      />
    );
  }

  const supabase = await createClient();

  const { data: statement, error: stmtError } = await supabase
    .from("statements")
    .select("*")
    .eq("id", id)
    .single();

  if (stmtError || !statement) {
    notFound();
  }

  const { data: transactions } = await supabase
    .from("statement_transactions")
    .select("*")
    .eq("statement_id", id)
    .order("row_number", { ascending: true });

  return (
    <StatementReviewClient
      statement={statement as Statement}
      initialTransactions={(transactions ?? []) as StatementTransaction[]}
    />
  );
}
