"use client";
// Browser Supabase access: auth, Realtime subscriptions and the signed-upload PUT only (§15.4 layer 3).
// It never reads or writes tables directly; every data call goes through lib/api.ts.
// supabase-js is loaded on first use (dynamic import of ./browser), so pages paint without it.
import type { SupabaseClient } from "@supabase/supabase-js";

let loading: Promise<SupabaseClient> | null = null;
/** The one browser client (created on first call). */
export function getSupa(): Promise<SupabaseClient> {
  loading ??= import("./browser").then((m) => m.supaNow());
  return loading;
}

/**
 * True when there can't be a session yet: nothing stored under the client's storage key and no auth redirect in the
 * URL (detectSessionInUrl). Lets a first-time visitor's page skip loading supabase-js just to learn "no session".
 */
function surelyNoSession(): boolean {
  if (typeof window === "undefined" || loading) return false;
  try {
    if (window.localStorage.getItem("sd-auth") !== null) return false;
  } catch {
    return false;
  }
  const u = window.location;
  return !/access_token=|refresh_token=|error_description=/.test(u.hash) && !/[?&]code=/.test(u.search);
}

export async function currentToken(): Promise<string | null> {
  if (surelyNoSession()) return null;
  const { data } = await (await getSupa()).auth.getSession();
  return data.session?.access_token ?? null;
}

/** Anonymous sign-in on the first meaningful tap (FR-CURSE-001). Returns the access token. */
let signingIn: Promise<string> | null = null;
export async function ensureSession(): Promise<string> {
  const existing = await currentToken();
  if (existing) return existing;
  // One sign-in at a time: INSERT TAPE and "Accept the tape" can both ask before the first one lands.
  signingIn ??= (async () => {
    try {
      const { data, error } = await (await getSupa()).auth.signInAnonymously();
      if (error || !data.session) throw new Error("Could not start a session");
      return data.session.access_token;
    } finally {
      signingIn = null;
    }
  })();
  return signingIn;
}

export async function signOutLocal(): Promise<void> {
  await (await getSupa()).auth.signOut({ scope: "local" });
}
