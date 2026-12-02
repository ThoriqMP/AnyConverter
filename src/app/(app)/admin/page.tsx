import { redirect } from "next/navigation";
import { listAdminUsersAction } from "@/app/actions/admin";
import { AdminPanelClient } from "@/components/AdminPanelClient";
import { isAdminUser, requireWorkspace } from "@/lib/workspace";

export default async function AdminPage() {
  const { user, workspace } = await requireWorkspace();
  if (!isAdminUser(user.email, workspace)) {
    redirect("/dashboard");
  }

  const res = await listAdminUsersAction();

  return <AdminPanelClient initialUsers={res.users ?? []} />;
}
