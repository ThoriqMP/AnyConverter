import fs from "node:fs";

// 1. Update src/lib/supabase/middleware.ts
const mwPath = "src/lib/supabase/middleware.ts";
let mw = fs.readFileSync(mwPath, "utf8");
if (!mw.includes('"/workspaces"')) {
  mw = mw.replace(
    'const PROTECTED_PREFIXES = [\n',
    'const PROTECTED_PREFIXES = [\n  "/workspaces",\n'
  );
}
mw = mw.replaceAll('dashboardUrl.pathname = "/dashboard"', 'dashboardUrl.pathname = "/workspaces"');
mw = mw.replace(
  'const dashboardUrl = request.nextUrl.clone();\n      dashboardUrl.pathname = "/workspaces";',
  'const workspacesUrl = request.nextUrl.clone();\n      workspacesUrl.pathname = "/workspaces";'
);
mw = mw.replace(
  'const dashboardUrl = request.nextUrl.clone();\n    dashboardUrl.pathname = "/workspaces";',
  'const workspacesUrl = request.nextUrl.clone();\n    workspacesUrl.pathname = "/workspaces";'
);
mw = mw.replaceAll("return NextResponse.redirect(dashboardUrl);", "return NextResponse.redirect(workspacesUrl);");
fs.writeFileSync(mwPath, mw, "utf8");

// 2. Update src/components/AppShell.tsx untuk tombol Ganti Workspace (/workspaces)
const shellPath = "src/components/AppShell.tsx";
let shell = fs.readFileSync(shellPath, "utf8");

if (!shell.includes("ArrowLeftRight")) {
  shell = shell.replace(
    "  ChevronRight,\n",
    "  ChevronRight,\n  ArrowLeftRight,\n"
  );
}

const mobileAnchor = "{/* Mobile Floating Logo Badge */}";
if (shell.includes(mobileAnchor) && !shell.includes('href="/workspaces"')) {
  shell = shell.replace(
    mobileAnchor,
    `{/* Mobile Floating Switch Workspace Button */}
        <Link
          href="/workspaces"
          aria-label="Ganti Workspace"
          className="md:hidden fixed top-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/90 backdrop-blur-md border border-[#A6C8E2]/80 text-[#2F4A63] text-xs font-bold shadow-[0_8px_20px_-6px_rgba(19,27,43,0.22)] hover:scale-105 active:scale-95 transition-transform"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Workspace</span>
        </Link>

        ${mobileAnchor}`
  );
}

const logoutBtnNeedle = '<button\n            type="button"\n            disabled={signingOut}';
if (shell.includes(logoutBtnNeedle) && !shell.includes('title={collapsed ? "Ganti Workspace"')) {
  shell = shell.replace(
    logoutBtnNeedle,
    `<Link
            href="/workspaces"
            title={collapsed ? "Ganti Workspace" : undefined}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#A6C8E2] hover:text-white hover:bg-[#2F4A63]/60 rounded-xl transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Ganti Workspace</span>}
          </Link>

          ${logoutBtnNeedle}`
  );
}

fs.writeFileSync(shellPath, shell, "utf8");
console.log("Selesai update middleware.ts dan AppShell.tsx");
