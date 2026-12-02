import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspace";
import { isLocalDevMode } from "@/lib/dev-mode";
import { localListRules } from "@/lib/local-store";
import { RulesManagerClient } from "@/components/RulesManagerClient";
import type { MappingRule } from "@/types/database";

export default async function RulesPage() {
  const { workspace } = await requireWorkspace();

  let initialRules: MappingRule[] = [];

  if (isLocalDevMode()) {
    initialRules = localListRules();
  } else {
    const supabase = await createClient();
    const { data: rules } = await supabase
      .from("mapping_rules")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: true });
    initialRules = (rules ?? []) as MappingRule[];
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Kamus Aturan Klasifikasi
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Aturan ini dijalankan otomatis setiap kali Anda mengunggah e-Statement
          PDF BCA baru. Aturan dengan angka prioritas lebih tinggi dicocokkan
          lebih dahulu.
        </p>
      </div>

      <RulesManagerClient initialRules={initialRules} />
    </div>
  );
}
