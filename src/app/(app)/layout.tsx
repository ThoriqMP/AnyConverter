import { isAdminUser, isWorkspacePro, requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { AppShell } from "@/components/AppShell";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, workspace } = await requireWorkspace();

  return (
    <AppShell
      workspaceName={workspace.name}
      workspaceLogo={workspace.logo_data_url ?? null}
      userEmail={user.email}
      isLocalDev={isLocalDevMode()}
      isPro={isWorkspacePro(workspace)}
      isAdmin={isAdminUser(user.email, workspace)}
    >
      {children}
    </AppShell>
  );
}
