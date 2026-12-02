"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localCreateRule,
  localDeleteRule,
  localUpdateRule,
} from "@/lib/local-store";
import { ACCOUNT_CLASSIFICATIONS } from "@/types/database";

const ruleSchema = z.object({
  keyword: z.string().trim().min(2, "Keyword minimal 2 karakter").max(120),
  account_classification: z.enum(ACCOUNT_CLASSIFICATIONS),
  default_note: z.string().max(250).nullable().optional(),
  priority: z.coerce.number().int().min(0).max(1000).default(10),
});

export async function createRuleAction(input: {
  keyword: string;
  account_classification: (typeof ACCOUNT_CLASSIFICATIONS)[number];
  default_note?: string | null;
  priority?: number;
}) {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Input aturan tidak valid." };
  }

  if (isLocalDevMode()) {
    const rule = localCreateRule({
      keyword: parsed.data.keyword,
      account_classification: parsed.data.account_classification,
      default_note: parsed.data.default_note?.trim() || null,
      priority: parsed.data.priority,
    });
    revalidatePath("/rules");
    revalidatePath("/dashboard");
    return { success: true, rule };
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

  const { data, error } = await supabase
    .from("mapping_rules")
    .insert({
      workspace_id: workspace.id,
      keyword: parsed.data.keyword,
      account_classification: parsed.data.account_classification,
      default_note: parsed.data.default_note?.trim() || null,
      priority: parsed.data.priority,
    })
    .select("*")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/rules");
  revalidatePath("/dashboard");
  return { success: true, rule: data };
}

export async function updateRuleAction(
  id: string,
  input: {
    keyword: string;
    account_classification: (typeof ACCOUNT_CLASSIFICATIONS)[number];
    default_note?: string | null;
    priority?: number;
  }
) {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Input aturan tidak valid." };
  }

  if (isLocalDevMode()) {
    const rule = localUpdateRule(id, {
      keyword: parsed.data.keyword,
      account_classification: parsed.data.account_classification,
      default_note: parsed.data.default_note?.trim() || null,
      priority: parsed.data.priority,
    });
    if (!rule) return { error: "Aturan tidak ditemukan." };
    revalidatePath("/rules");
    return { success: true, rule };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const { data, error } = await supabase
    .from("mapping_rules")
    .update({
      keyword: parsed.data.keyword,
      account_classification: parsed.data.account_classification,
      default_note: parsed.data.default_note?.trim() || null,
      priority: parsed.data.priority,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/rules");
  return { success: true, rule: data };
}

export async function deleteRuleAction(id: string) {
  if (isLocalDevMode()) {
    localDeleteRule(id);
    revalidatePath("/rules");
    revalidatePath("/dashboard");
    return { success: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const { error } = await supabase.from("mapping_rules").delete().eq("id", id);
  if (error) {
    return { error: error.message };
  }

  revalidatePath("/rules");
  revalidatePath("/dashboard");
  return { success: true };
}
