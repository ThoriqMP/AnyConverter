"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Crown,
  Loader2,
  Search,
  ShieldCheck,
  UserPlus,
  CheckCircle2,
} from "lucide-react";
import {
  activateUserPlanAction,
  type AdminUserRow,
} from "@/app/actions/admin";
import type { UserRole, WorkspacePlan } from "@/types/database";

export function AdminPanelClient({
  initialUsers,
}: {
  initialUsers: AdminUserRow[];
}) {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [search, setSearch] = useState("");
  const [filterPlan, setFilterPlan] = useState<"ALL" | WorkspacePlan>("ALL");

  // Initiate / Activate form
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [plan, setPlan] = useState<WorkspacePlan>("PRO");
  const [role, setRole] = useState<UserRole>("USER");
  const [durationDays, setDurationDays] = useState<string>("365");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterPlan !== "ALL" && u.plan !== filterPlan) return false;
      if (
        q &&
        !u.email.toLowerCase().includes(q) &&
        !u.workspace_name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, search, filterPlan]);

  const proCount = users.filter((u) => u.plan === "PRO").length;

  async function handleInitiate(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanWs = workspaceName.trim();
    const forbidden = /(--|;|\/\*|\*\/|['"`<>\\])/;

    if (!cleanEmail || submitting) return;
    if (forbidden.test(cleanEmail) || forbidden.test(cleanWs)) {
      setError("Input mengandung karakter yang tidak diizinkan.");
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    setError(null);

    const days = durationDays === "FOREVER" ? null : Number(durationDays);
    const res = await activateUserPlanAction({
      email: cleanEmail,
      workspace_name: cleanWs,
      plan,
      role,
      durationDays: days,
    });

    setSubmitting(false);
    if (res.error || !res.user) {
      setError(res.error || "Gagal memproses user.");
      return;
    }

    setUsers((prev) => {
      const idx = prev.findIndex(
        (u) => u.email.toLowerCase() === res.user!.email.toLowerCase()
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = res.user!;
        return copy;
      }
      return [res.user!, ...prev];
    });

    setFeedback(
      res.createdNewAuthUser
        ? `Akun baru ${res.user.email} berhasil diinisiasi sebagai ${res.user.plan}!`
        : `Status ${res.user.email} berhasil diperbarui ke ${res.user.plan}.`
    );
    setEmail("");
    setWorkspaceName("");
    router.refresh();
  }

  async function handleQuickToggle(u: AdminUserRow, nextPlan: WorkspacePlan) {
    setBusyEmail(u.email);
    setFeedback(null);
    setError(null);
    const res = await activateUserPlanAction({
      email: u.email,
      plan: nextPlan,
      durationDays: nextPlan === "PRO" ? 365 : null,
    });
    setBusyEmail(null);
    if (res.error || !res.user) {
      setError(res.error || "Gagal mengubah status.");
      return;
    }
    setUsers((prev) =>
      prev.map((row) =>
        row.email.toLowerCase() === res.user!.email.toLowerCase()
          ? res.user!
          : row
      )
    );
    setFeedback(`User ${res.user.email} sekarang berstatus ${res.user.plan}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#CFEAE0] text-[#131B2B] text-[11px] font-bold mb-2">
          <ShieldCheck className="w-3.5 h-3.5" />
          ADMIN PANEL
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#131B2B]">
          Manajemen User & Paket Pro
        </h1>
        <p className="text-sm text-[#2F4A63]/80 mt-0.5">
          Inisiasikan user baru atau aktifkan akun yang sudah terdaftar menjadi{" "}
          <strong>Premium (PRO)</strong> untuk mengakses fitur Kartu Utang.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase text-[#5B91A3]">
            Total User
          </p>
          <p className="text-xl font-bold text-[#131B2B] mt-1 tabular-nums">
            {users.length}
          </p>
        </div>
        <div className="bg-white border border-[#B7D894] bg-[#CFEAE0]/20 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase text-[#2F4A63]">
            User Pro Aktif
          </p>
          <p className="text-xl font-bold text-[#2F4A63] mt-1 tabular-nums">
            {proCount}
          </p>
        </div>
        <div className="bg-white border border-[#A6C8E2]/70 rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase text-[#5B91A3]">
            User Free
          </p>
          <p className="text-xl font-bold text-[#131B2B] mt-1 tabular-nums">
            {users.length - proCount}
          </p>
        </div>
      </div>

      {/* Form Inisiasi / Aktivasi User Premium */}
      <div className="bg-white border border-[#A6C8E2] rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-[#2F4A63]" />
          <h2 className="text-sm font-bold text-[#131B2B]">
            Inisiasi / Aktivasi User Premium (PRO)
          </h2>
        </div>

        <form
          onSubmit={handleInitiate}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email user (cth. finance@ptsas.co.id)"
            className="lg:col-span-2 px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm focus:outline-none focus:ring-2 focus:ring-[#619DC6]/30"
          />
          <input
            type="text"
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            placeholder="Nama Workspace (opsional)"
            className="px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm focus:outline-none focus:ring-2 focus:ring-[#619DC6]/30"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={plan}
              onChange={(e) => setPlan(e.target.value as WorkspacePlan)}
              className="px-2.5 py-2 rounded-xl border border-[#A6C8E2] text-xs font-semibold bg-white"
            >
              <option value="PRO">PRO (Premium)</option>
              <option value="FREE">FREE</option>
            </select>
            <select
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              disabled={plan === "FREE"}
              className="px-2.5 py-2 rounded-xl border border-[#A6C8E2] text-xs bg-white disabled:opacity-50"
            >
              <option value="30">30 Hari</option>
              <option value="90">90 Hari</option>
              <option value="365">1 Tahun</option>
              <option value="FOREVER">Selamanya</option>
            </select>
          </div>
          <div className="flex gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="px-2.5 py-2 rounded-xl border border-[#A6C8E2] text-xs bg-white"
            >
              <option value="USER">Role: User</option>
              <option value="ADMIN">Role: Admin</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-xs font-semibold hover:bg-[#131B2B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Crown className="w-3.5 h-3.5" />
              )}
              Aktifkan
            </button>
          </div>
        </form>

        {feedback && (
          <div className="mt-3 flex items-center gap-2 text-xs font-medium text-[#131B2B] bg-[#CFEAE0] px-3 py-2 rounded-xl">
            <CheckCircle2 className="w-4 h-4 text-[#2F4A63] shrink-0" />
            {feedback}
          </div>
        )}
        {error && (
          <div className="mt-3 text-xs font-medium text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-xl">
            {error}
          </div>
        )}
      </div>

      {/* Filter & User List */}
      <div className="bg-white border border-[#A6C8E2]/80 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#5B91A3] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari email atau workspace..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#A6C8E2] text-xs"
            />
          </div>
          <select
            value={filterPlan}
            onChange={(e) =>
              setFilterPlan(e.target.value as "ALL" | WorkspacePlan)
            }
            className="px-3 py-2 rounded-xl border border-[#A6C8E2] text-xs bg-white font-semibold text-[#2F4A63]"
          >
            <option value="ALL">Semua Paket</option>
            <option value="PRO">PRO Saja</option>
            <option value="FREE">FREE Saja</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F8FB] border-b border-[#A6C8E2]/50 text-[#2F4A63] font-semibold uppercase">
              <tr>
                <th className="px-4 py-3">Email</th>
                <th className="px-3 py-3">Workspace</th>
                <th className="px-3 py-3 text-center">Role</th>
                <th className="px-3 py-3 text-center">Paket</th>
                <th className="px-3 py-3">Masa Aktif</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => (
                <tr key={u.email} className="hover:bg-[#F4F8FB]/70">
                  <td className="px-4 py-3 font-semibold text-[#131B2B]">
                    {u.email}
                  </td>
                  <td className="px-3 py-3 text-[#2F4A63]">
                    {u.workspace_name}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#A6C8E2]/30 text-[#2F4A63]">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        u.plan === "PRO"
                          ? "bg-[#CFEAE0] text-[#131B2B]"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {u.plan}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-slate-500">
                    {u.plan === "FREE"
                      ? "-"
                      : u.plan_expires_at
                        ? `s/d ${u.plan_expires_at.slice(0, 10)}`
                        : "Selamanya"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.plan === "PRO" ? (
                      <button
                        type="button"
                        disabled={busyEmail === u.email}
                        onClick={() => void handleQuickToggle(u, "FREE")}
                        className="px-2.5 py-1 rounded-lg border border-[#8E1523]/30 text-[#8E1523] hover:bg-[#8E1523]/10 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busyEmail === u.email ? "..." : "Set Free"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyEmail === u.email}
                        onClick={() => void handleQuickToggle(u, "PRO")}
                        className="px-2.5 py-1 rounded-lg bg-[#2F4A63] text-white hover:bg-[#131B2B] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busyEmail === u.email ? "..." : "Aktifkan Pro"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
