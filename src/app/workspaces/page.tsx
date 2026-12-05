import { redirect } from "next/navigation";
import {
  isAdminUser,
  isWorkspacePro,
  listUserWorkspaces,
} from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { WorkspaceSelectorClient } from "@/components/WorkspaceSelectorClient";

export default async function WorkspacesPage() {
  const { user, workspaces, activeWorkspace } = await listUserWorkspaces();
  if (!user) {
    redirect("/login");
  }

  return (
    <WorkspaceSelectorClient
      initialWorkspaces={workspaces}
      userEmail={user.email}
      isPro={isWorkspacePro(activeWorkspace)}
      isAdmin={isAdminUser(user.email, activeWorkspace)}
      isLocalDev={isLocalDevMode()}
    />
  );
}
