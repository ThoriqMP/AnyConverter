import { createClient } from "@/lib/supabase/server";
import {
  isAdminUser,
  isWorkspacePro,
  listUserWorkspaces,
} from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localListRules } from "@/lib/local-store";
import { ProfileSettingsClient } from "@/components/ProfileSettingsClient";
import type { MappingRule } from "@/types/database";

export default async function ProfilePage() {
  const { user, workspaces, activeWorkspace } = await listUserWorkspaces();
  const localDev = isLocalDevMode();

  let initialRules: MappingRule[] = [];
  if (localDev) {
    initialRules = localListRules();
  } else {
    const supabase = await createClient();
    const { data: rules } = await supabase
      .from("mapping_rules")
      .select("*")
      .eq("workspace_id", activeWorkspace.id)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: true });
    initialRules = (rules ?? []) as MappingRule[];
  }

  return (
    <ProfileSettingsClient
      initialWorkspace={activeWorkspace}
      initialWorkspaces={workspaces}
      initialRules={initialRules}
      userEmail={user.email}
      isPro={isWorkspacePro(activeWorkspace)}
      isAdmin={isAdminUser(user.email, activeWorkspace)}
      isLocalDev={localDev}
    />
  );
}
