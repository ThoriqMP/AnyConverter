"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  isLocalDevMode,
  LOCAL_AUTH_COOKIE,
  LOCAL_EMAIL_COOKIE,
} from "@/lib/dev-mode";

export async function localSignInAction(email: string) {
  if (!isLocalDevMode()) {
    return { error: "Local Dev Mode tidak aktif." };
  }
  const cookieStore = await cookies();
  cookieStore.set(LOCAL_AUTH_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  cookieStore.set(LOCAL_EMAIL_COOKIE, email.trim() || "dev@anyconverter.local", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return { success: true };
}

export async function signOutAction() {
  if (isLocalDevMode()) {
    const cookieStore = await cookies();
    cookieStore.delete(LOCAL_AUTH_COOKIE);
    cookieStore.delete(LOCAL_EMAIL_COOKIE);
    redirect("/login");
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
