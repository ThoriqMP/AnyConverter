import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  isLocalDevMode,
  LOCAL_AUTH_COOKIE,
  LOCAL_EMAIL_COOKIE,
} from "@/lib/dev-mode";
import {
  LOCAL_USER,
  localGetWorkspace,
  localListWorkspaces,
} from "@/lib/local-store";
import type { Workspace } from "@/types/database";

export const ACTIVE_WORKSPACE_COOKIE = "anyconverter_active_ws";

export async function listUserWorkspaces(): Promise<{
  user: { id: string; email: string | undefined };
  workspaces: Workspace[];
  activeWorkspace: Workspace;
}> {
  const cookieStore = await cookies();
  const activeWsId = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value;

  if (isLocalDevMode()) {
    if (cookieStore.get(LOCAL_AUTH_COOKIE)?.value !== "1") {
      redirect("/login");
    }
    const email =
      cookieStore.get(LOCAL_EMAIL_COOKIE)?.value ?? LOCAL_USER.email;
    const workspaces = localListWorkspaces();
    const activeWorkspace = localGetWorkspace(activeWsId);
    return {
      user: { id: LOCAL_USER.id, email },
      workspaces,
      activeWorkspace,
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

  const { data: existingWorkspaces, error: wsError } = await supabase
    .from("workspaces")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  let workspaces = (!wsError ? existingWorkspaces ?? [] : []) as Workspace[];

  if (workspaces.length === 0) {
    const { data: createdWorkspace, error: createError } = await supabase
      .from("workspaces")
      .insert({ user_id: user.id, name: "Personal Workspace" })
      .select("*")
      .single();

    if (createError || !createdWorkspace) {
      throw new Error(
        `Gagal memuat Personal Workspace (${createError?.message ?? wsError?.message ?? "Unknown DB error"}).`
      );
    }
    workspaces = [createdWorkspace as Workspace];
  }

  // Inherit PRO / ADMIN status if any of the user's workspaces holds it
  const proWs = workspaces.find((w) => isWorkspacePro(w));
  const adminWs = workspaces.find((w) => w.role === "ADMIN");
  const normalized = workspaces.map((w) => ({
    ...w,
    ...(proWs && !isWorkspacePro(w)
      ? {
          plan: proWs.plan,
          plan_activated_at: proWs.plan_activated_at,
          plan_expires_at: proWs.plan_expires_at,
        }
      : {}),
    ...(adminWs && w.role !== "ADMIN" ? { role: adminWs.role } : {}),
  }));

  const activeWorkspace =
    (activeWsId ? normalized.find((w) => w.id === activeWsId) : undefined) ??
    normalized[0];

  return {
    user: { id: user.id, email: user.email },
    workspaces: normalized,
    activeWorkspace,
  };
}

export async function requireWorkspace(): Promise<{
  user: { id: string; email: string | undefined };
  workspace: Workspace;
}> {
  const { user, activeWorkspace } = await listUserWorkspaces();
  return { user, workspace: activeWorkspace };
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

export async function requireSelectedWorkspace(): Promise<{
  user: { id: string; email: string | undefined };
  workspaces: Workspace[];
  selectedWorkspace: Workspace | null;
}> {
  const cookieStore = await cookies();
  const activeWsId = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value;
  const { user, workspaces } = await listUserWorkspaces();
  const matched = activeWsId
    ? workspaces.find((w) => w.id === activeWsId) ?? null
    : null;
  return { user, workspaces, selectedWorkspace: matched };
}
