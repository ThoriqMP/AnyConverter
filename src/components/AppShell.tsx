"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  History,
  LogOut,
  Building2,
  Loader2,
  WalletCards,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
  Banknote,
  HandCoins,
  TrendingUp,
  Pencil,
  Plus,
  Receipt,
  FileSpreadsheet,
  Upload,
  UserCircle2,
  Menu,
  X,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { updateWorkspaceProfileAction } from "@/app/actions/workspace";
import { createClient } from "@/lib/supabase/client";
import { AppLogo } from "@/components/AppLogo";
import { AppTutorialModal } from "@/components/AppTutorialModal";

interface AppShellProps {
  workspaceName: string;
  workspaceLogo?: string | null;
  userEmail: string | undefined;
  isLocalDev?: boolean;
  isPro?: boolean;
  isAdmin?: boolean;
  children: React.ReactNode;
}

// Tambahkan menu baru cukup di array ini, otomatis muncul di Desktop Sidebar & Mobile Menu Pop-up
const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Beranda",
    shortLabel: "Beranda",
    icon: Home,
    proBadge: false,
  },
  {
    href: "/kartu-utang",
    label: "Kartu Utang",
    shortLabel: "Utang",
    icon: WalletCards,
    proBadge: true,
  },
  {
    href: "/petty-cash",
    label: "Petty Cash",
    shortLabel: "Petty Cash",
    icon: Banknote,
    proBadge: true,
  },
  {
    href: "/cash-flow",
    label: "Cash Flow",
    shortLabel: "Cash Flow",
    icon: TrendingUp,
    proBadge: false,
  },
  {
    href: "/reimbursement",
    label: "Pengajuan & Reimburse",
    shortLabel: "Reimburse",
    icon: Receipt,
    proBadge: false,
  },
  {
    href: "/kasbon",
    label: "Kasbon Karyawan",
    shortLabel: "Kasbon",
    icon: HandCoins,
    proBadge: false,
  },
  {
    href: "/history",
    label: "Riwayat",
    shortLabel: "Riwayat",
    icon: History,
    proBadge: false,
  },
  {
    href: "/profile",
    label: "Profil & Akun",
    shortLabel: "Profil",
    icon: UserCircle2,
    proBadge: false,
  },
];

// Slot pada grid-cols-5 di Mobile Bottom Dock:
// index 0: Beranda | index 1: Utang | index 2: (+) | index 3: Reimburse | index 4: Menu
const MOBILE_LEFT_NAV = [
  { href: "/dashboard", label: "Beranda", icon: Home, gridIndex: 0 },
  { href: "/kartu-utang", label: "Utang", icon: WalletCards, gridIndex: 1 },
];

const MOBILE_RIGHT_MAIN = {
  href: "/reimbursement",
  label: "Reimburse",
  icon: Receipt,
  gridIndex: 3,
};

export function AppShell({
  workspaceName,
  workspaceLogo = null,
  userEmail,
  isLocalDev = false,
  isPro = false,
  isAdmin = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isKartuUtangBranch = /^\/kartu-utang\/[^/]+$/.test(pathname);
  const [signingOut, setSigningOut] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Mobile Pop-up States (saling eksklusif antara Quick Action (+) dan Hamburger Menu)
  const [activeMobileSheet, setActiveMobileSheet] = useState<
    "quick" | "menu" | null
  >(null);

  // Tutup sheet otomatis saat rute berpindah
  useEffect(() => {
    setActiveMobileSheet(null);
  }, [pathname]);

  // Workspace Branding Modal
  const [wsName, setWsName] = useState(workspaceName);
  const [wsLogo, setWsLogo] = useState<string | null>(workspaceLogo);
  const [showWsModal, setShowWsModal] = useState(false);
  const [draftWsName, setDraftWsName] = useState(workspaceName);
  const [draftWsLogo, setDraftWsLogo] = useState<string | null>(workspaceLogo);
  const [wsSaving, setWsSaving] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);

  function handleWsLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
      setWsError("Format logo harus PNG atau JPG.");
      return;
    }
    if (file.size > 600_000) {
      setWsError("Ukuran logo maksimal 600KB.");
      return;
    }
    setWsError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftWsLogo(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!draftWsName.trim() || wsSaving) return;
    setWsSaving(true);
    setWsError(null);
    const res = await updateWorkspaceProfileAction({
      name: draftWsName,
      logo_data_url: draftWsLogo,
    });
    setWsSaving(false);
    if (res.error || !res.workspace) {
      setWsError(res.error || "Gagal menyimpan workspace.");
      return;
    }
    setWsName(res.workspace.name);
    setWsLogo(res.workspace.logo_data_url ?? null);
    setShowWsModal(false);
    router.refresh();
  }

  const visibleNavItems = isAdmin
    ? [
      ...NAV_ITEMS,
      {
        href: "/admin",
        label: "Admin Panel",
        shortLabel: "Admin",
        icon: ShieldCheck,
        proBadge: false,
      },
    ]
    : NAV_ITEMS;

  // Cek apakah halaman aktif berada di dalam menu yang tersembunyi di hamburger
  const isOverflowRouteActive = visibleNavItems.some(
    (item) =>
      (pathname === item.href || pathname.startsWith(`${item.href}/`)) &&
      !MOBILE_LEFT_NAV.some((l) => l.href === item.href) &&
      item.href !== MOBILE_RIGHT_MAIN.href
  );

  // Hitung posisi slot aktif (0, 1, 3, atau 4) untuk sliding pill di bottom nav mobile
  const activeDockSlotIndex: number | null =
    activeMobileSheet === "menu"
      ? 4
      : MOBILE_LEFT_NAV.find(
        (item) =>
          pathname === item.href || pathname.startsWith(`${item.href}/`)
      )?.gridIndex ??
      (pathname === MOBILE_RIGHT_MAIN.href ||
        pathname.startsWith(`${MOBILE_RIGHT_MAIN.href}/`)
        ? MOBILE_RIGHT_MAIN.gridIndex
        : isOverflowRouteActive
          ? 4
          : null);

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
      <style>{`
        @keyframes backdropFadeIn {
          0% {
            opacity: 0;
          }
          100% {
            opacity: 1;
          }
        }
        @keyframes popupFromMenu {
          0% {
            opacity: 0;
            transform: translateY(16px) scale(0.9);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes popupFromCenter {
          0% {
            opacity: 0;
            transform: translateY(16px) scale(0.94);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes navPillStretch {
          0% {
            transform: scaleX(0.92) scaleY(0.96);
          }
          50% {
            transform: scaleX(1.06) scaleY(0.94);
          }
          100% {
            transform: scaleX(1) scaleY(1);
          }
        }
      `}</style>

      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 z-30 bg-[#131B2B] text-white border-r border-[#2F4A63]/60 transition-all duration-200 ${collapsed ? "md:w-[72px]" : "md:w-64"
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
            <path
              d="M 0,2 Q 2,2 5,5 L 22,16 Q 26,19 26,25 L 26,71 Q 26,77 22,80 L 5,91 Q 2,94 0,94 Z"
              fill="url(#sidebarTab3dGrad)"
              stroke="#619DC6"
              strokeWidth="1.2"
              className="group-hover:stroke-[#CFEAE0] transition-colors"
            />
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
          className={`h-16 flex items-center border-b border-[#2F4A63]/60 ${collapsed ? "justify-center px-2" : "px-4"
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
                className={`flex items-center rounded-xl text-sm font-semibold transition-all ${collapsed
                    ? "justify-center p-2.5"
                    : "justify-between gap-2 px-3.5 py-2.5"
                  } ${active
                    ? "bg-[#2F4A63] text-white shadow-sm border border-[#619DC6]/40"
                    : "text-[#A6C8E2] hover:text-white hover:bg-[#2F4A63]/45"
                  }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? "text-[#CFEAE0]" : "text-[#619DC6]"
                      }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.proBadge && !isPro && (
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
            title={
              collapsed ? `${wsName} (${isPro ? "PRO" : "FREE"})` : undefined
            }
            className={`flex items-center rounded-xl bg-[#2F4A63]/45 border border-[#5B91A3]/30 ${collapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2.5"
              }`}
          >
            {wsLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={wsLogo}
                alt={wsName}
                className="w-6 h-6 rounded-md object-contain bg-white p-0.5 shrink-0"
              />
            ) : (
              <Building2 className="w-4 h-4 text-[#A6C8E2] shrink-0" />
            )}
            {!collapsed && (
              <div className="leading-tight min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-semibold text-white truncate">
                    {wsName}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${isPro
                          ? "bg-[#CFEAE0] text-[#131B2B]"
                          : "bg-[#131B2B] text-[#A6C8E2]"
                        }`}
                    >
                      {isPro ? "PRO" : "FREE"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftWsName(wsName);
                        setDraftWsLogo(wsLogo);
                        setWsError(null);
                        setShowWsModal(true);
                      }}
                      title="Edit Nama & Logo Perusahaan"
                      className="p-1 rounded-md text-[#A6C8E2] hover:text-white hover:bg-[#2F4A63] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {userEmail && (
                  <p className="text-[10px] text-[#A6C8E2] truncate">
                    {userEmail}
                  </p>
                )}
              </div>
            )}
          </div>

          <Link
            href="/workspaces"
            title={collapsed ? "Ganti Workspace" : undefined}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#A6C8E2] hover:text-white hover:bg-[#2F4A63]/60 rounded-xl transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Ganti Workspace</span>}
          </Link>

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
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${collapsed ? "md:pl-[72px]" : "md:pl-64"
          }`}
      >
        {/* Mobile Floating Switch Workspace Button */}
        <Link
          href="/workspaces"
          aria-label="Ganti Workspace"
          className="md:hidden fixed top-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/90 backdrop-blur-md border border-[#A6C8E2]/80 text-[#2F4A63] text-xs font-bold shadow-[0_8px_20px_-6px_rgba(19,27,43,0.22)] hover:scale-105 active:scale-95 transition-transform"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Workspace</span>
        </Link>

        {/* Mobile Floating Logo Badge */}
        <Link
          href="/dashboard"
          aria-label="Beranda AnyConverter"
          className="md:hidden fixed top-3 left-3 z-30 p-1.5 rounded-2xl bg-white/90 backdrop-blur-md border border-[#A6C8E2]/80 shadow-[0_8px_20px_-6px_rgba(19,27,43,0.22)] hover:scale-105 active:scale-95 transition-transform"
        >
          <AppLogo size="sm" />
        </Link>

        {/* Main Content */}
        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-28 md:py-8 ${collapsed ? "max-w-full" : "max-w-7xl"
            }`}
        >
          {children}
        </main>
      </div>

      {/* ================================================================= */}
      {/* MOBILE POP-UP 1: Quick Action (+) Anchored di Atas Bottom Dock    */}
      {/* ================================================================= */}
      {!isKartuUtangBranch && activeMobileSheet === "quick" && (
        <div
          style={{
            animation: "backdropFadeIn 180ms ease-out forwards",
          }}
          className="md:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] flex items-end justify-center pb-22 px-3"
          onClick={() => setActiveMobileSheet(null)}
        >
          <div
            style={{
              animation:
                "popupFromCenter 230ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
              transformOrigin: "50% 100%",
            }}
            className="w-full max-w-lg bg-white rounded-3xl border border-[#A6C8E2] shadow-2xl p-4 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-1">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
                  Akses Cepat Fitur
                </p>
                <p className="text-sm font-bold text-[#131B2B]">
                  Mulai transaksi atau konversi baru
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveMobileSheet(null)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 active:scale-95 transition-transform"
                aria-label="Tutup menu cepat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <Link
              href="/dashboard#converter"
              onClick={() => setActiveMobileSheet(null)}
              className="flex items-center gap-3 p-3 rounded-2xl border border-[#A6C8E2]/70 bg-[#F4F8FB] hover:bg-[#A6C8E2]/20 active:scale-[0.98] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#2F4A63] text-white flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#131B2B]">
                  Converter Rekening Koran
                </p>
                <p className="text-xs text-[#5B91A3]">
                  Upload PDF BCA & ekspor ke Excel pembukuan
                </p>
              </div>
            </Link>

            <Link
              href="/kartu-utang"
              onClick={() => setActiveMobileSheet(null)}
              className="flex items-center gap-3 p-3 rounded-2xl border border-[#A6C8E2]/70 bg-[#F4F8FB] hover:bg-[#A6C8E2]/20 active:scale-[0.98] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#619DC6] text-white flex items-center justify-center shrink-0">
                <WalletCards className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#131B2B]">Kartu Utang</p>
                <p className="text-xs text-[#5B91A3]">
                  Kelola cabang, vendor, tagihan & pelunasan utang
                </p>
              </div>
            </Link>

            <Link
              href="/petty-cash"
              onClick={() => setActiveMobileSheet(null)}
              className="flex items-center gap-3 p-3 rounded-2xl border border-[#A6C8E2]/70 bg-[#F4F8FB] hover:bg-[#A6C8E2]/20 active:scale-[0.98] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#5B91A3] text-white flex items-center justify-center shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#131B2B]">Petty Cash</p>
                <p className="text-xs text-[#5B91A3]">
                  Catat mutasi kas kecil, brankas & bukti PDF TTD
                </p>
              </div>
            </Link>

            <Link
              href="/reimbursement"
              onClick={() => setActiveMobileSheet(null)}
              className="flex items-center gap-3 p-3 rounded-2xl border border-[#A6C8E2]/70 bg-[#F4F8FB] hover:bg-[#A6C8E2]/20 active:scale-[0.98] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#131B2B] text-white flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#131B2B]">
                  Pengajuan & Reimbursement
                </p>
                <p className="text-xs text-[#5B91A3]">
                  Ajukan dana / klaim biaya & minta TTD via link
                </p>
              </div>
            </Link>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MOBILE POP-UP 2: Hamburger Menu (Semua Menu + Workspace + Keluar) */}
      {/* Anchored muncul dari posisi tombol Menu di kanan bawah            */}
      {/* ================================================================= */}
      {!isKartuUtangBranch && activeMobileSheet === "menu" && (
        <div
          style={{
            animation: "backdropFadeIn 180ms ease-out forwards",
          }}
          className="md:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] flex items-end justify-center pb-22 px-3"
          onClick={() => setActiveMobileSheet(null)}
        >
          <div
            style={{
              animation:
                "popupFromMenu 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
              transformOrigin: "92% 100%",
            }}
            className="w-full max-w-lg bg-white rounded-3xl border border-[#A6C8E2] shadow-2xl p-4 space-y-3 max-h-[78vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Pop-up Menu */}
            <div className="flex items-center justify-between px-1">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B91A3]">
                  Navigasi Aplikasi
                </p>
                <p className="text-sm font-bold text-[#131B2B]">Semua Menu</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveMobileSheet(null)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 active:scale-95 transition-transform"
                aria-label="Tutup menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Grid Semua Menu */}
            <div className="grid grid-cols-2 gap-2">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setActiveMobileSheet(null)}
                    className={`flex items-center justify-between gap-2 p-3 rounded-2xl border text-xs font-bold active:scale-95 transition-all duration-150 ${active
                        ? "bg-[#2F4A63] text-white border-[#2F4A63] shadow-sm"
                        : "bg-[#F4F8FB] text-[#131B2B] border-[#A6C8E2]/70 hover:bg-[#A6C8E2]/25"
                      }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${active ? "text-[#CFEAE0] scale-105" : "text-[#2F4A63]"
                          }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.proBadge && !isPro && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#CFEAE0] text-[#131B2B] shrink-0">
                        PRO
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            {/* Workspace Card + Tombol Keluar (Mobile) */}
            <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 bg-[#F4F8FB] border border-[#A6C8E2]/70 rounded-2xl px-3 py-2">
                {wsLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={wsLogo}
                    alt={wsName}
                    className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 border border-slate-200 shrink-0"
                  />
                ) : (
                  <Building2 className="w-4 h-4 text-[#2F4A63] shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-[#131B2B] truncate">
                      {wsName}
                    </p>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${isPro
                          ? "bg-[#CFEAE0] text-[#131B2B]"
                          : "bg-slate-200 text-slate-700"
                        }`}
                    >
                      {isPro ? "PRO" : "FREE"}
                    </span>
                  </div>
                  {userEmail && (
                    <p className="text-[10px] text-[#5B91A3] truncate">
                      {userEmail}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMobileSheet(null);
                    setDraftWsName(wsName);
                    setDraftWsLogo(wsLogo);
                    setWsError(null);
                    setShowWsModal(true);
                  }}
                  title="Edit Workspace"
                  className="p-1.5 rounded-lg text-[#2F4A63] hover:bg-[#A6C8E2]/30 active:scale-95 transition-transform shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-2xl bg-[#8E1523]/10 text-[#8E1523] hover:bg-[#8E1523] hover:text-white active:scale-95 text-xs font-bold transition-all shrink-0 cursor-pointer"
              >
                {signingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* Mobile Full-Rounded Floating Bottom Navigation Dock (5 Slots)     */}
      {/* Dengan Sliding Active Pill saat berpindah halaman                 */}
      {/* ================================================================= */}
      {!isKartuUtangBranch && (
        <div className="md:hidden fixed bottom-3 inset-x-0 z-40 px-3 pointer-events-none">
          <nav
            aria-label="Navigasi utama mobile"
            className="pointer-events-auto relative mx-auto w-full max-w-lg rounded-full bg-white/95 backdrop-blur-lg border border-[#A6C8E2]/90 shadow-[0_14px_36px_-8px_rgba(19,27,43,0.28)] px-2 py-1.5 grid grid-cols-5 items-center gap-1"
          >
            {/* Outer wrapper hanya mengurus posisi slide (tanpa key remount) */}
            {activeDockSlotIndex !== null && (
              <div
                aria-hidden="true"
                style={{
                  width: "calc((100% - 2rem) / 5)",
                  transform: `translateX(calc(${activeDockSlotIndex} * (100% + 0.25rem)))`,
                }}
                className="pointer-events-none absolute top-1.5 bottom-1.5 left-2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] z-0"
              >
                {/* Inner pill hanya mengurus stretch animation */}
                <div
                  key={`${pathname}-${activeMobileSheet ?? "none"}`}
                  style={{
                    animation:
                      "navPillStretch 300ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                  className="w-full h-full rounded-full bg-[#2F4A63] shadow-sm"
                />
              </div>
            )}

            {/* Slot 1 & 2: Kiri */}
            {MOBILE_LEFT_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                activeMobileSheet !== "menu" &&
                (pathname === item.href || pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setActiveMobileSheet(null)}
                  className={`relative z-10 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-0.5 rounded-full text-[10px] tracking-tight leading-none font-semibold active:scale-95 transition-colors duration-200 ${active
                      ? "text-white"
                      : "text-[#2F4A63]/85 hover:text-[#131B2B]"
                    }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-transform duration-200 ${active ? "scale-110 -translate-y-0.5" : "scale-100"
                      }`}
                  />
                  <span className="truncate max-w-full">{item.label}</span>
                </Link>
              );
            })}

            {/* Slot 3 (Tengah): Quick Action (+) */}
            <div className="relative z-10 flex items-center justify-center">
              <button
                type="button"
                onClick={() =>
                  setActiveMobileSheet((prev) =>
                    prev === "quick" ? null : "quick"
                  )
                }
                aria-label="Akses cepat fitur"
                aria-expanded={activeMobileSheet === "quick"}
                className={`-mt-6 w-13 h-13 rounded-full flex items-center justify-center shadow-[0_10px_24px_-4px_rgba(19,27,43,0.45)] border-4 border-[#F4F8FB] active:scale-90 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${activeMobileSheet === "quick"
                    ? "bg-[#131B2B] text-white rotate-45 scale-105"
                    : "bg-[#2F4A63] text-white hover:bg-[#131B2B]"
                  }`}
              >
                <Plus className="w-6 h-6" />
              </button>
            </div>

            {/* Slot 4: Menu Utama Kanan (Reimburse) */}
            {(() => {
              const RightIcon = MOBILE_RIGHT_MAIN.icon;
              const active =
                activeMobileSheet !== "menu" &&
                (pathname === MOBILE_RIGHT_MAIN.href ||
                  pathname.startsWith(`${MOBILE_RIGHT_MAIN.href}/`));
              return (
                <Link
                  href={MOBILE_RIGHT_MAIN.href}
                  onClick={() => setActiveMobileSheet(null)}
                  className={`relative z-10 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-0.5 rounded-full text-[10px] tracking-tight leading-none font-semibold active:scale-95 transition-colors duration-200 ${active
                      ? "text-white"
                      : "text-[#2F4A63]/85 hover:text-[#131B2B]"
                    }`}
                >
                  <RightIcon
                    className={`w-5 h-5 shrink-0 transition-transform duration-200 ${active ? "scale-110 -translate-y-0.5" : "scale-100"
                      }`}
                  />
                  <span className="truncate max-w-full">
                    {MOBILE_RIGHT_MAIN.label}
                  </span>
                </Link>
              );
            })()}

            {/* Slot 5 (Paling Kanan): Hamburger Menu Button */}
            <button
              type="button"
              onClick={() =>
                setActiveMobileSheet((prev) =>
                  prev === "menu" ? null : "menu"
                )
              }
              aria-label="Buka semua menu"
              aria-expanded={activeMobileSheet === "menu"}
              className={`relative z-10 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-0.5 rounded-full text-[10px] tracking-tight leading-none font-semibold active:scale-95 transition-colors duration-200 cursor-pointer ${activeMobileSheet === "menu" || isOverflowRouteActive
                  ? "text-white"
                  : "text-[#2F4A63]/85 hover:text-[#131B2B]"
                }`}
            >
              {activeMobileSheet === "menu" ? (
                <X className="w-5 h-5 shrink-0 transition-transform duration-200 rotate-90 scale-110" />
              ) : (
                <Menu
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${isOverflowRouteActive ? "scale-110 -translate-y-0.5" : ""
                    }`}
                />
              )}
              <span className="truncate max-w-full">Menu</span>
            </button>
          </nav>
        </div>
      )}

      {/* Modal Edit Nama & Logo Workspace */}
      {showWsModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#A6C8E2] shadow-xl w-full max-w-md p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#131B2B]">
                Identitas Perusahaan / Workspace
              </h2>
              <button
                type="button"
                onClick={() => setShowWsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveWorkspace} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Nama Perusahaan / Workspace *
                </label>
                <input
                  required
                  value={draftWsName}
                  onChange={(e) => setDraftWsName(e.target.value)}
                  placeholder="cth. PT. SENTOSA AIR SOLUSINDO"
                  className="w-full px-3 py-2 rounded-xl border border-[#A6C8E2] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#131B2B] mb-1">
                  Logo Perusahaan (PNG / JPG)
                </label>
                <div className="flex items-center gap-3">
                  {draftWsLogo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={draftWsLogo}
                      alt="Logo preview"
                      className="h-12 w-12 rounded-xl border border-[#A6C8E2] object-contain p-1 bg-white"
                    />
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#A6C8E2] bg-[#F4F8FB] text-[#2F4A63] text-xs font-semibold cursor-pointer hover:bg-[#A6C8E2]/25">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{draftWsLogo ? "Ganti Logo" : "Upload Logo"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={handleWsLogoFile}
                    />
                  </label>
                  {draftWsLogo && (
                    <button
                      type="button"
                      onClick={() => setDraftWsLogo(null)}
                      className="text-xs text-[#8E1523] hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
              {wsError && (
                <p className="text-xs text-[#8E1523] bg-[#8E1523]/10 px-3 py-2 rounded-lg">
                  {wsError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWsModal(false)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={wsSaving}
                  className="px-4 py-2 rounded-xl bg-[#2F4A63] text-white text-sm font-semibold hover:bg-[#131B2B] cursor-pointer"
                >
                  {wsSaving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* One-time In-App Tutorial Walkthrough */}
      <AppTutorialModal userEmail={userEmail} />
    </div>
  );
}