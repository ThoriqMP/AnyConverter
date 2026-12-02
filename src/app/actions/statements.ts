"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localApplyRuleToStatement,
  localCreateRule,
  localDeleteStatement,
  localUpdateTransaction,
} from "@/lib/local-store";
import { ACCOUNT_CLASSIFICATIONS } from "@/types/database";

const classificationEnum = z.enum(ACCOUNT_CLASSIFICATIONS);

const updateTransactionSchema = z.object({
  transactionId: z.string().uuid(),
  account_classification: classificationEnum.nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

export async function updateTransactionAction(input: {
  transactionId: string;
  account_classification?: (typeof ACCOUNT_CLASSIFICATIONS)[number] | null;
  note?: string | null;
}) {
  const parsed = updateTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Input transaksi tidak valid." };
  }

  if (isLocalDevMode()) {
    const ok = localUpdateTransaction(parsed.data.transactionId, {
      account_classification: parsed.data.account_classification,
      note:
        parsed.data.note !== undefined
          ? parsed.data.note?.trim() || null
          : undefined,
    });
    return ok ? { success: true } : { error: "Transaksi tidak ditemukan." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const updatePayload: Record<string, string | null> = {};
  if (parsed.data.account_classification !== undefined) {
    updatePayload.account_classification = parsed.data.account_classification;
  }
  if (parsed.data.note !== undefined) {
    updatePayload.note = parsed.data.note?.trim() ? parsed.data.note.trim() : null;
  }

  const { error } = await supabase
    .from("statement_transactions")
    .update(updatePayload)
    .eq("id", parsed.data.transactionId);

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

const saveRuleFromTxSchema = z.object({
  statementId: z.string().uuid(),
  keyword: z.string().trim().min(2, "Keyword minimal 2 karakter").max(120),
  account_classification: classificationEnum,
  default_note: z.string().max(250).nullable().optional(),
  priority: z.number().int().min(0).max(1000).default(10),
});

export async function saveRuleFromTransactionAction(input: {
  statementId: string;
  keyword: string;
  account_classification: (typeof ACCOUNT_CLASSIFICATIONS)[number];
  default_note?: string | null;
  priority?: number;
}) {
  const parsed = saveRuleFromTxSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Input aturan tidak valid." };
  }

  const cleanNote = parsed.data.default_note?.trim()
    ? parsed.data.default_note.trim()
    : null;

  if (isLocalDevMode()) {
    const rule = localCreateRule({
      keyword: parsed.data.keyword,
      account_classification: parsed.data.account_classification,
      default_note: cleanNote,
      priority: parsed.data.priority,
    });
    const updatedIds = localApplyRuleToStatement(
      parsed.data.statementId,
      parsed.data.keyword,
      parsed.data.account_classification,
      cleanNote
    );

    revalidatePath(`/statements/${parsed.data.statementId}`);
    revalidatePath("/rules");
    revalidatePath("/dashboard");

    return {
      success: true,
      rule,
      appliedCount: updatedIds.length,
      updatedIds,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const { data: workspace, error: wsError } = await supabase
    .from("workspaces")
    .select("id")
    .eq("user_id", user.id)
    .single();

  if (wsError || !workspace) {
    return { error: "Workspace tidak ditemukan." };
  }

  // 1. Insert new mapping rule into user's workspace
  const { data: rule, error: insertError } = await supabase
    .from("mapping_rules")
    .insert({
      workspace_id: workspace.id,
      keyword: parsed.data.keyword,
      account_classification: parsed.data.account_classification,
      default_note: cleanNote,
      priority: parsed.data.priority,
    })
    .select("*")
    .single();

  if (insertError || !rule) {
    return { error: insertError?.message ?? "Gagal menyimpan aturan." };
  }

  // 2. Apply immediately to all matching transactions in the current statement
  const { data: statementTxs, error: fetchTxError } = await supabase
    .from("statement_transactions")
    .select("id, description")
    .eq("statement_id", parsed.data.statementId);

  let updatedIds: string[] = [];
  if (!fetchTxError && statementTxs) {
    const needle = parsed.data.keyword.toUpperCase();
    updatedIds = statementTxs
      .filter((tx) => tx.description.toUpperCase().includes(needle))
      .map((tx) => tx.id);

    if (updatedIds.length > 0) {
      await supabase
        .from("statement_transactions")
        .update({
          account_classification: parsed.data.account_classification,
          note: cleanNote,
        })
        .in("id", updatedIds);
    }
  }

  revalidatePath(`/statements/${parsed.data.statementId}`);
  revalidatePath("/rules");
  revalidatePath("/dashboard");

  return {
    success: true,
    rule,
    appliedCount: updatedIds.length,
    updatedIds,
  };
}

export async function deleteStatementAction(statementId: string) {
  if (isLocalDevMode()) {
    const ok = localDeleteStatement(statementId);
    if (!ok) return { error: "Statement tidak ditemukan." };
    revalidatePath("/history");
    revalidatePath("/dashboard");
    return { success: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  // Fetch storage_path first (RLS ensures ownership)
  const { data: stmt, error: fetchError } = await supabase
    .from("statements")
    .select("id, storage_path")
    .eq("id", statementId)
    .single();

  if (fetchError || !stmt) {
    return { error: "Statement tidak ditemukan." };
  }

  // Delete DB row (ON DELETE CASCADE removes statement_transactions)
  const { error: deleteError } = await supabase
    .from("statements")
    .delete()
    .eq("id", statementId);

  if (deleteError) {
    return { error: deleteError.message };
  }

  // Delete PDF from Supabase Storage only if an older record still has a stored file
  if (stmt.storage_path && stmt.storage_path !== "ephemeral-deleted") {
    await supabase.storage.from("bca-statements").remove([stmt.storage_path]);
  }

  revalidatePath("/history");
  revalidatePath("/dashboard");
  return { success: true };
}
