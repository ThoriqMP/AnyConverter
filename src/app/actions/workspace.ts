"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localUpdateWorkspaceProfile } from "@/lib/local-store";
import { requireWorkspace } from "@/lib/workspace";
import type { Workspace } from "@/types/database";

const workspaceProfileSchema = z.object({
  name: z.string().trim().min(1, "Nama workspace/perusahaan wajib diisi.").max(100),
  logo_data_url: z
    .string()
    .max(900_000, "Ukuran logo terlalu besar (maks ~650KB).")
    .nullable()
    .optional(),
});

export async function updateWorkspaceProfileAction(input: {
  name: string;
  logo_data_url?: string | null;
}): Promise<{ workspace?: Workspace; error?: string }> {
  try {
    const { workspace } = await requireWorkspace();
    const parsed = workspaceProfileSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Data workspace tidak valid.",
      };
    }

    if (isLocalDevMode()) {
      const updated = localUpdateWorkspaceProfile({
        name: parsed.data.name,
        logo_data_url: parsed.data.logo_data_url,
      });
      revalidatePath("/", "layout");
      return { workspace: updated };
    }

    const supabase = await createClient();
    const patch: Record<string, unknown> = { name: parsed.data.name };
    if (parsed.data.logo_data_url !== undefined) {
      patch.logo_data_url = parsed.data.logo_data_url;
    }

    const { data, error } = await supabase
      .from("workspaces")
      .update(patch)
      .eq("id", workspace.id)
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidatePath("/", "layout");
    return { workspace: data as Workspace };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Gagal memperbarui workspace.",
    };
  }
}
