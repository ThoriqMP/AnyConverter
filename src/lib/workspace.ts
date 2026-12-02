import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  isLocalDevMode,
  LOCAL_AUTH_COOKIE,
  LOCAL_EMAIL_COOKIE,
} from "@/lib/dev-mode";
import { LOCAL_USER, localGetWorkspace } from "@/lib/local-store";
import type { Workspace } from "@/types/database";

export async function requireWorkspace(): Promise<{
  user: { id: string; email: string | undefined };
  workspace: Workspace;
}> {
  if (isLocalDevMode()) {
    const cookieStore = await cookies();
    if (cookieStore.get(LOCAL_AUTH_COOKIE)?.value !== "1") {
      redirect("/login");
    }
    const email =
      cookieStore.get(LOCAL_EMAIL_COOKIE)?.value ?? LOCAL_USER.email;
    return {
      user: { id: LOCAL_USER.id, email },
      workspace: localGetWorkspace(),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: existingWorkspace, error: wsError } = await supabase
    .from("workspaces")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!wsError && existingWorkspace) {
    return {
      user: { id: user.id, email: user.email },
      workspace: existingWorkspace as Workspace,
    };
  }

  // Fallback: if user existed before trigger was installed, create personal workspace now
  const { data: createdWorkspace, error: createError } = await supabase
    .from("workspaces")
    .insert({ user_id: user.id, name: "Personal Workspace" })
    .select("*")
    .single();

  if (createError || !createdWorkspace) {
    console.error("[requireWorkspace] Failed:", {
      wsError: wsError?.message,
      createError: createError?.message,
    });
    throw new Error(
      `Gagal memuat Personal Workspace (${createError?.message ?? wsError?.message ?? "Unknown DB error"}). Pastikan SQL migration 001_init.sql sudah dijalankan di Supabase SQL Editor.`
    );
  }

  return {
    user: { id: user.id, email: user.email },
    workspace: createdWorkspace as Workspace,
  };
}

export function isWorkspacePro(workspace: Workspace): boolean {
  if ((workspace.plan ?? "FREE") !== "PRO") return false;
  if (workspace.plan_expires_at) {
    return new Date(workspace.plan_expires_at).getTime() > Date.now();
  }
  return true;
}

export function isAdminUser(
  email: string | undefined,
  workspace: Workspace
): boolean {
  if (workspace.role === "ADMIN") return true;
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (email && adminEmails.includes(email.toLowerCase())) {
    return true;
  }
  return false;
}
