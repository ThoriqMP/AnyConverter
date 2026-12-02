"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  History,
  BookOpenCheck,
  LogOut,
  Building2,
  Loader2,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { AppLogo } from "@/components/AppLogo";

interface AppShellProps {
  workspaceName: string;
  userEmail: string | undefined;
  isLocalDev?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    shortLabel: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/history",
    label: "Riwayat",
    shortLabel: "Riwayat",
    icon: History,
  },
  {
    href: "/rules",
    label: "Aturan Klasifikasi",
    shortLabel: "Aturan",
    icon: BookOpenCheck,
  },
];

export function AppShell({
  workspaceName,
  userEmail,
  isLocalDev = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (!isLocalDev) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      await signOutAction();
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Header (slim & single-row on mobile) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 shrink-0"
            >
              <AppLogo size="sm" />
              <div className="leading-tight">
                <span className="font-semibold text-base tracking-tight text-slate-900 block">
                  AnyConverter
                </span>
                {isLocalDev && (
                  <span className="md:hidden text-[10px] font-semibold text-amber-700 block">
                    Local Dev
                  </span>
                )}
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                      active
                        ? "bg-blue-50 text-blue-900"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {isLocalDev && (
              <span className="hidden lg:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                Local Dev Mode (No Supabase)
              </span>
            )}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200">
              <Building2 className="w-3.5 h-3.5 text-blue-900 shrink-0" />
              <div className="leading-tight">
                <p className="text-xs font-semibold text-slate-800 max-w-[150px] truncate">
                  {workspaceName}
                </p>
                {userEmail && (
                  <p className="text-[10px] text-slate-500 max-w-[150px] truncate">
                    {userEmail}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 disabled:opacity-60 rounded-full transition-colors cursor-pointer"
              title="Keluar"
            >
              {signingOut ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {signingOut ? "Keluar..." : "Keluar"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with extra bottom clearance on mobile for floating dock */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 md:py-8">
        {children}
      </main>

      {/* Mobile Full-Rounded Floating Bottom Navigation Dock */}
      <div className="md:hidden fixed bottom-4 inset-x-0 z-40 px-4 pointer-events-none">
        <nav
          aria-label="Navigasi utama mobile"
          className="pointer-events-auto mx-auto max-w-sm rounded-full bg-white/92 backdrop-blur-lg border border-slate-200/90 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.24)] p-1.5 flex items-center justify-between gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-semibold transition-all duration-200 ${
                  active
                    ? "bg-blue-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
