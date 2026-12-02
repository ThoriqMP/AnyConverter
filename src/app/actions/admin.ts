"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLocalDevMode } from "@/lib/dev-mode";
import {
  localListManagedUsers,
  localUpsertManagedUser,
} from "@/lib/local-store";
import { isAdminUser, requireWorkspace } from "@/lib/workspace";
import type { UserRole, WorkspacePlan } from "@/types/database";

export interface AdminUserRow {
  user_id: string;
  email: string;
  workspace_id: string;
  workspace_name: string;
  plan: WorkspacePlan;
  role: UserRole;
  plan_activated_at: string | null;
  plan_expires_at: string | null;
}

async function requireAdmin() {
  const { user, workspace } = await requireWorkspace();
  if (!isAdminUser(user.email, workspace)) {
    throw new Error("Akses ditolak: hanya Admin yang dapat melakukan aksi ini.");
  }
  return { user, workspace };
}

export async function listAdminUsersAction(): Promise<{
  users?: AdminUserRow[];
  error?: string;
}> {
  try {
    await requireAdmin();
    if (isLocalDevMode()) {
      return { users: localListManagedUsers() };
    }

    const admin = createAdminClient();
    const [{ data: authData, error: authErr }, { data: wsData, error: wsErr }] =
      await Promise.all([
        admin.auth.admin.listUsers({ perPage: 500 }),
        admin
          .from("workspaces")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

    if (authErr) return { error: authErr.message };
    if (wsErr) return { error: wsErr.message };

    const wsByUserId = new Map(
      (wsData ?? []).map((w) => [w.user_id as string, w])
    );

    const rows: AdminUserRow[] = (authData.users ?? []).map((u) => {
      const ws = wsByUserId.get(u.id);
      return {
        user_id: u.id,
        email: u.email ?? "-",
        workspace_id: (ws?.id as string) ?? "",
        workspace_name: (ws?.name as string) ?? "Personal Workspace",
        plan: ((ws?.plan as WorkspacePlan) ?? "FREE"),
        role: ((ws?.role as UserRole) ?? "USER"),
        plan_activated_at: (ws?.plan_activated_at as string | null) ?? null,
        plan_expires_at: (ws?.plan_expires_at as string | null) ?? null,
      };
    });

    return { users: rows };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal memuat daftar user.",
    };
  }
}

const SUSPICIOUS_PATTERN = /(--|;|\/\*|\*\/|['"`<>\\])/;

const activatePlanSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Format email tidak valid.")
    .max(254)
    .refine((v) => !SUSPICIOUS_PATTERN.test(v), {
      message: "Email mengandung karakter yang tidak diizinkan.",
    }),
  workspace_name: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !SUSPICIOUS_PATTERN.test(v), {
      message: "Nama workspace mengandung karakter yang tidak diizinkan.",
    })
    .optional(),
  plan: z.enum(["FREE", "PRO"]),
  role: z.enum(["USER", "ADMIN"]).optional(),
  durationDays: z.number().int().min(1).max(3650).nullable().optional(),
});

export async function activateUserPlanAction(input: {
  email: string;
  workspace_name?: string;
  plan: WorkspacePlan;
  role?: UserRole;
  durationDays?: number | null;
}): Promise<{ user?: AdminUserRow; createdNewAuthUser?: boolean; error?: string }> {
  try {
    await requireAdmin();
    const parsed = activatePlanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message || "Input tidak valid.",
      };
    }

    const email = parsed.data.email;
    const cleanWorkspaceName = parsed.data.workspace_name;
    const targetPlan = parsed.data.plan;
    const targetRole = parsed.data.role;
    const durationDays = parsed.data.durationDays;

    const now = new Date();
    const expiresAt =
      targetPlan === "PRO" && durationDays && durationDays > 0
        ? new Date(now.getTime() + durationDays * 86400000).toISOString()
        : null;

    if (isLocalDevMode()) {
      const row = localUpsertManagedUser({
        email,
        workspace_name: cleanWorkspaceName,
        plan: targetPlan,
        role: targetRole,
        plan_expires_at: expiresAt,
      });
      revalidatePath("/admin");
      revalidatePath("/kartu-utang");
      return { user: row };
    }

    const admin = createAdminClient();
    const { data: authList, error: listErr } = await admin.auth.admin.listUsers({
      perPage: 1000,
    });
    if (listErr) return { error: listErr.message };

    let targetUser = (authList.users ?? []).find(
      (u) => (u.email ?? "").toLowerCase() === email
    );
    let createdNewAuthUser = false;

    if (!targetUser) {
      // Initiate / provision a new user account directly as Admin
      const tempPassword = crypto.randomBytes(16).toString("hex");
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: {
            workspace_name: cleanWorkspaceName || "Personal Workspace",
          },
        });
      if (createErr || !created.user) {
        return {
          error:
            createErr?.message ||
            "Gagal menginisiasi akun user baru di Supabase Auth.",
        };
      }
      targetUser = created.user;
      createdNewAuthUser = true;
    }

    // Ensure workspace exists for targetUser
    const { data: existingWs } = await admin
      .from("workspaces")
      .select("*")
      .eq("user_id", targetUser.id)
      .maybeSingle();

    let wsId = existingWs?.id as string | undefined;
    if (!wsId) {
      const { data: newWs, error: wsInsErr } = await admin
        .from("workspaces")
        .insert({
          user_id: targetUser.id,
          name: cleanWorkspaceName || "Personal Workspace",
        })
        .select("*")
        .single();
      if (wsInsErr || !newWs) {
        return { error: wsInsErr?.message || "Gagal membuat workspace user." };
      }
      wsId = newWs.id as string;
    }

    const updatePayload: Record<string, unknown> = {
      plan: targetPlan,
      plan_activated_at: targetPlan === "PRO" ? now.toISOString() : null,
      plan_expires_at: expiresAt,
    };
    if (targetRole) updatePayload.role = targetRole;
    if (cleanWorkspaceName) {
      updatePayload.name = cleanWorkspaceName;
    }

    const { data: updatedWs, error: updErr } = await admin
      .from("workspaces")
      .update(updatePayload)
      .eq("id", wsId)
      .select("*")
      .single();

    if (updErr || !updatedWs) {
      return { error: updErr?.message || "Gagal memperbarui plan user." };
    }

    revalidatePath("/admin");
    revalidatePath("/kartu-utang");

    return {
      createdNewAuthUser,
      user: {
        user_id: targetUser.id,
        email,
        workspace_id: updatedWs.id as string,
        workspace_name: updatedWs.name as string,
        plan: (updatedWs.plan as WorkspacePlan) ?? "FREE",
        role: (updatedWs.role as UserRole) ?? "USER",
        plan_activated_at:
          (updatedWs.plan_activated_at as string | null) ?? null,
        plan_expires_at: (updatedWs.plan_expires_at as string | null) ?? null,
      },
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Gagal mengaktifkan plan.",
    };
  }
}
