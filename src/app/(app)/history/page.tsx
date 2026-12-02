import Link from "next/link";
import { UploadCloud } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localListStatements } from "@/lib/local-store";
import { HistoryTableClient } from "@/components/HistoryTableClient";
import type { Statement } from "@/types/database";

export default async function HistoryPage() {
  const { workspace } = await requireWorkspace();

  let initialStatements: Statement[] = [];

  if (isLocalDevMode()) {
    initialStatements = localListStatements();
  } else {
    const supabase = await createClient();
    const { data: statements } = await supabase
      .from("statements")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false });
    initialStatements = (statements ?? []) as Statement[];
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Riwayat Konversi
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar seluruh e-Statement BCA yang telah diproses di workspace
            Anda.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-900 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors"
        >
          <UploadCloud className="w-4 h-4" />
          Unggah PDF Baru
        </Link>
      </div>

      <HistoryTableClient initialStatements={initialStatements} />
    </div>
  );
}
