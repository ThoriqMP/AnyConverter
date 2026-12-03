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
  WalletCards,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Banknote,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { AppLogo } from "@/components/AppLogo";

interface AppShellProps {
  workspaceName: string;
  userEmail: string | undefined;
  isLocalDev?: boolean;
  isPro?: boolean;
  isAdmin?: boolean;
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
    href: "/kartu-utang",
    label: "Kartu Utang",
    shortLabel: "Utang",
    icon: WalletCards,
  },
  {
    href: "/petty-cash",
    label: "Petty Cash",
    shortLabel: "Kas",
    icon: Banknote,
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
  isPro = false,
  isAdmin = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const visibleNavItems = isAdmin
    ? [
        ...NAV_ITEMS,
        {
          href: "/admin",
          label: "Admin Panel",
          shortLabel: "Admin",
          icon: ShieldCheck,
        },
      ]
    : NAV_ITEMS;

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
    <div className="min-h-screen flex bg-[#F4F8FB] text-[#131B2B]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 z-30 bg-[#131B2B] text-white border-r border-[#2F4A63]/60 transition-all duration-200 ${
          collapsed ? "md:w-[72px]" : "md:w-64"
        }`}
      >
        {/* Floating 3D Rounded-Trapezoid Edge Handle */}
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          title={collapsed ? "Perluas Sidebar" : "Kecilkan Sidebar"}
          aria-label={collapsed ? "Perluas Sidebar" : "Kecilkan Sidebar"}
          className="hidden md:flex items-center justify-center group absolute left-full top-1/2 -translate-y-1/2 z-40 w-7 h-24 cursor-pointer focus:outline-none drop-shadow-[3px_4px_8px_rgba(19,27,43,0.32)] hover:drop-shadow-[4px_5px_10px_rgba(19,27,43,0.45)] active:scale-95 transition-all"
        >
          <svg
            viewBox="0 0 28 96"
            className="absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="sidebarTab3dGrad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#3B5B78" />
                <stop offset="55%" stopColor="#2F4A63" />
                <stop offset="100%" stopColor="#131B2B" />
              </linearGradient>
            </defs>
            {/* Rounded trapezoid attached to sidebar right edge */}
            <path
              d="M 0,2 Q 2,2 5,5 L 22,16 Q 26,19 26,25 L 26,71 Q 26,77 22,80 L 5,91 Q 2,94 0,94 Z"
              fill="url(#sidebarTab3dGrad)"
              stroke="#619DC6"
              strokeWidth="1.2"
              className="group-hover:stroke-[#CFEAE0] transition-colors"
            />
            {/* Inner 3D top-edge highlight */}
            <path
              d="M 2,6 L 21,17.5 Q 24,19.5 24,24.5 L 24,71.5"
              fill="none"
              stroke="#A6C8E2"
              strokeOpacity="0.4"
              strokeWidth="1"
            />
          </svg>
          <span className="relative z-10 flex flex-col items-center justify-center gap-1 pr-0.5 select-none">
            {collapsed ? (
              <ChevronRight className="w-3.5 h-3.5 text-[#CFEAE0] drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5 text-[#CFEAE0] drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
            )}
            <span
              style={{ writingMode: "vertical-rl" }}
              className="rotate-180 text-[9px] font-extrabold tracking-[0.16em] uppercase text-white [text-shadow:0_1px_0_rgba(166,200,226,0.35),0_-1px_1px_rgba(0,0,0,0.75)]"
            >
              {collapsed ? "Expand" : "Hide"}
            </span>
          </span>
        </button>

        <div
          className={`h-16 flex items-center border-b border-[#2F4A63]/60 ${
            collapsed ? "justify-center px-2" : "px-4"
          }`}
        >
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <AppLogo size="sm" />
            {!collapsed && (
              <div className="leading-tight min-w-0">
                <span className="font-bold text-base tracking-tight text-white block">
                  AnyConverter
                </span>
                {isLocalDev && (
                  <span className="text-[10px] font-semibold text-[#CFEAE0] block">
                    Local Dev Mode
                  </span>
                )}
              </div>
            )}
          </Link>
        </div>

        <nav className="flex-1 px-2.5 py-5 space-y-1.5 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex items-center rounded-xl text-sm font-semibold transition-all ${
                  collapsed
                    ? "justify-center p-2.5"
                    : "justify-between gap-2 px-3.5 py-2.5"
                } ${
                  active
                    ? "bg-[#2F4A63] text-white shadow-sm border border-[#619DC6]/40"
                    : "text-[#A6C8E2] hover:text-white hover:bg-[#2F4A63]/45"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? "text-[#CFEAE0]" : "text-[#619DC6]"
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed &&
                  (item.href === "/kartu-utang" || item.href === "/petty-cash") &&
                  !isPro && (
                  <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-[#CFEAE0] text-[#131B2B] shrink-0">
                    PRO
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-[#2F4A63]/60 space-y-2">
          <div
            title={collapsed ? `${workspaceName} (${isPro ? "PRO" : "FREE"})` : undefined}
            className={`flex items-center rounded-xl bg-[#2F4A63]/45 border border-[#5B91A3]/30 ${
              collapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2.5"
            }`}
          >
            <Building2 className="w-4 h-4 text-[#A6C8E2] shrink-0" />
            {!collapsed && (
              <div className="leading-tight min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-semibold text-white truncate">
                    {workspaceName}
                  </p>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                      isPro
                        ? "bg-[#CFEAE0] text-[#131B2B]"
                        : "bg-[#131B2B] text-[#A6C8E2]"
                    }`}
                  >
                    {isPro ? "PRO" : "FREE"}
                  </span>
                </div>
                {userEmail && (
                  <p className="text-[10px] text-[#A6C8E2] truncate">
                    {userEmail}
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            title={collapsed ? "Keluar" : undefined}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#A6C8E2] hover:text-white hover:bg-[#8E1523]/80 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
          >
            {signingOut ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4" />
            )}
            {!collapsed && <span>{signingOut ? "Keluar..." : "Keluar"}</span>}
          </button>
        </div>
      </aside>

      {/* Right Content Wrapper */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? "md:pl-[72px]" : "md:pl-64"
        }`}
      >
        {/* Mobile Slim Header */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#A6C8E2]/60">
          <div className="px-4 h-14 flex items-center justify-between gap-3">
            <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
              <AppLogo size="sm" />
              <div className="leading-tight">
                <span className="font-semibold text-base tracking-tight text-[#131B2B] block">
                  AnyConverter
                </span>
                {isLocalDev && (
                  <span className="text-[10px] font-semibold text-[#5B91A3] block">
                    Local Dev
                  </span>
                )}
              </div>
            </Link>

            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-[#2F4A63] hover:text-[#8E1523] hover:bg-red-50 disabled:opacity-60 rounded-full transition-colors cursor-pointer"
              title="Keluar"
            >
              {signingOut ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28 md:py-8 ${
            collapsed ? "max-w-full" : "max-w-7xl"
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Full-Rounded Floating Bottom Navigation Dock */}
      <div className="md:hidden fixed bottom-3 inset-x-0 z-40 px-3 pointer-events-none">
        <nav
          aria-label="Navigasi utama mobile"
          className="pointer-events-auto mx-auto w-full max-w-lg rounded-full bg-white/95 backdrop-blur-lg border border-[#A6C8E2]/90 shadow-[0_14px_36px_-8px_rgba(19,27,43,0.28)] p-1.5 flex items-center justify-between gap-1"
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-2 px-1.5 rounded-full text-[11px] leading-none font-semibold transition-all duration-200 ${
                  active
                    ? "bg-[#2F4A63] text-white shadow-sm"
                    : "text-[#2F4A63]/85 hover:text-[#131B2B] hover:bg-[#A6C8E2]/25"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
