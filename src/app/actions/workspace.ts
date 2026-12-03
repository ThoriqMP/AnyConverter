"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localCreateWorkspace,
  localUpdateWorkspaceProfile,
} from "@/lib/local-store";
import {
  ACTIVE_WORKSPACE_COOKIE,
  isWorkspacePro,
  listUserWorkspaces,
  requireWorkspace,
} from "@/lib/workspace";
import type { Workspace } from "@/types/database";

const workspaceProfileSchema = z.object({
  workspaceId: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Nama workspace/perusahaan wajib diisi.")
    .max(100)
    .optional(),
  logo_data_url: z
    .string()
    .max(900_000, "Ukuran logo terlalu besar (maks ~650KB).")
    .nullable()
    .optional(),
  owner_full_name: z.string().trim().max(100).nullable().optional(),
  owner_job_title: z.string().trim().max(80).nullable().optional(),
  owner_phone: z.string().trim().max(30).nullable().optional(),
  owner_avatar_data_url: z
    .string()
    .max(900_000, "Ukuran foto profil terlalu besar.")
    .nullable()
    .optional(),
  default_signature_data_url: z
    .string()
    .max(600_000, "Ukuran tanda tangan terlalu besar.")
    .nullable()
    .optional(),
});

export async function updateWorkspaceProfileAction(
  input: z.input<typeof workspaceProfileSchema>
): Promise<{ workspace?: Workspace; error?: string }> {
  try {
    const { user, workspace } = await requireWorkspace();
    const parsed = workspaceProfileSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Data profil tidak valid.",
      };
    }

    const targetWsId = parsed.data.workspaceId ?? workspace.id;

    if (isLocalDevMode()) {
      const updated = localUpdateWorkspaceProfile(parsed.data, targetWsId);
      revalidatePath("/", "layout");
      revalidatePath("/profile");
      return { workspace: updated };
    }

    const supabase = await createClient();
    const patch: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.logo_data_url !== undefined) {
      patch.logo_data_url = parsed.data.logo_data_url;
    }
    if (parsed.data.owner_full_name !== undefined) {
      patch.owner_full_name = parsed.data.owner_full_name || null;
    }
    if (parsed.data.owner_job_title !== undefined) {
      patch.owner_job_title = parsed.data.owner_job_title || null;
    }
    if (parsed.data.owner_phone !== undefined) {
      patch.owner_phone = parsed.data.owner_phone || null;
    }
    if (parsed.data.owner_avatar_data_url !== undefined) {
      patch.owner_avatar_data_url = parsed.data.owner_avatar_data_url;
    }
    if (parsed.data.default_signature_data_url !== undefined) {
      patch.default_signature_data_url = parsed.data.default_signature_data_url;
    }

    const { data, error } = await supabase
      .from("workspaces")
      .update(patch)
      .eq("id", targetWsId)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (error) return { error: error.message };
    revalidatePath("/", "layout");
    revalidatePath("/profile");
    return { workspace: data as Workspace };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Gagal memperbarui profil.",
    };
  }
}

const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama workspace/perusahaan wajib diisi.")
    .max(100),
  logo_data_url: z
    .string()
    .max(900_000, "Ukuran logo terlalu besar.")
    .nullable()
    .optional(),
});

export async function createWorkspaceAction(input: {
  name: string;
  logo_data_url?: string | null;
}): Promise<{ workspace?: Workspace; error?: string }> {
  try {
    const { user, workspaces, activeWorkspace } = await listUserWorkspaces();
    const isPro = isWorkspacePro(activeWorkspace);

    if (!isPro && workspaces.length >= 1) {
      return {
        error:
          "Paket Free terbatas maksimal 1 workspace. Upgrade ke Pro untuk membuat workspace tanpa batas.",
      };
    }

    const parsed = createWorkspaceSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Nama workspace tidak valid.",
      };
    }

    let created: Workspace;
    if (isLocalDevMode()) {
      created = localCreateWorkspace({
        name: parsed.data.name,
        logo_data_url: parsed.data.logo_data_url ?? null,
      });
    } else {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("workspaces")
        .insert({
          user_id: user.id,
          name: parsed.data.name,
          logo_data_url: parsed.data.logo_data_url ?? null,
          plan: activeWorkspace.plan ?? "PRO",
          role: activeWorkspace.role ?? "USER",
          plan_activated_at: activeWorkspace.plan_activated_at ?? null,
          plan_expires_at: activeWorkspace.plan_expires_at ?? null,
          owner_full_name: activeWorkspace.owner_full_name ?? null,
          owner_job_title: activeWorkspace.owner_job_title ?? null,
          owner_phone: activeWorkspace.owner_phone ?? null,
          owner_avatar_data_url: activeWorkspace.owner_avatar_data_url ?? null,
          default_signature_data_url:
            activeWorkspace.default_signature_data_url ?? null,
        })
        .select("*")
        .single();
      if (error || !data) {
        return { error: error?.message || "Gagal membuat workspace baru." };
      }
      created = data as Workspace;
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_WORKSPACE_COOKIE, created.id, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });

    revalidatePath("/", "layout");
    revalidatePath("/profile");
    return { workspace: created };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Gagal membuat workspace baru.",
    };
  }
}

export async function switchWorkspaceAction(
  workspaceId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { workspaces } = await listUserWorkspaces();
    const target = workspaces.find((w) => w.id === workspaceId);
    if (!target) {
      return { success: false, error: "Workspace tidak ditemukan." };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_WORKSPACE_COOKIE, target.id, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });

    revalidatePath("/", "layout");
    revalidatePath("/profile");
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal berpindah workspace.",
    };
  }
}
