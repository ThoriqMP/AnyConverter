import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocalDevMode, LOCAL_AUTH_COOKIE } from "@/lib/dev-mode";

const PROTECTED_PREFIXES = [
  "/workspaces",
  "/dashboard",
  "/statements",
  "/rules",
  "/history",
  "/kartu-utang",
  "/petty-cash",
  "/cash-flow",
  "/reimbursement",
  "/kasbon",
  "/profile",
  "/admin",
];
const AUTH_ROUTES = ["/login", "/register"];

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isLocalDevMode()) {
    const isLoggedIn = request.cookies.get(LOCAL_AUTH_COOKIE)?.value === "1";
    const isProtected = PROTECTED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
    const isAuthRoute = AUTH_ROUTES.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    );

    if (!isLoggedIn && isProtected) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (isLoggedIn && isAuthRoute) {
      const workspacesUrl = request.nextUrl.clone();
      workspacesUrl.pathname = "/workspaces";
      workspacesUrl.search = "";
      return NextResponse.redirect(workspacesUrl);
    }

    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options?: CookieOptions;
          }[]
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session token and retrieve authenticated user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (!user && isProtected) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && isAuthRoute) {
    const workspacesUrl = request.nextUrl.clone();
    workspacesUrl.pathname = "/workspaces";
    workspacesUrl.search = "";
    return NextResponse.redirect(workspacesUrl);
  }

  return supabaseResponse;
}
