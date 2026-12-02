export const LOCAL_AUTH_COOKIE = "anyconverter_local_auth";
export const LOCAL_EMAIL_COOKIE = "anyconverter_local_email";

/**
 * Returns true when running locally without Supabase credentials configured,
 * or when NEXT_PUBLIC_DEV_LOCAL_MODE=true is explicitly set.
 * In production (Vercel) with real Supabase env vars, this returns false.
 */
export function isLocalDevMode(): boolean {
  if (process.env.NEXT_PUBLIC_DEV_LOCAL_MODE === "true") {
    return true;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  if (!url || !anonKey) {
    return true;
  }

  if (
    url.includes("your-project-id") ||
    url.includes("placeholder.supabase.co") ||
    anonKey.includes("your-supabase-anon-key") ||
    anonKey === "placeholder-anon-key"
  ) {
    return true;
  }

  return false;
}
