"use client";
// Browser Supabase client: auth, Realtime subscriptions and the signed-upload PUT only (§15.4 layer 3).
// It never reads or writes tables directly; every data call goes through lib/api.ts.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
export function supa(): SupabaseClient {
  if (client) return client;
  client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "sd-auth" },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return client;
}

export async function currentToken(): Promise<string | null> {
  const { data } = await supa().auth.getSession();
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
      const { data, error } = await supa().auth.signInAnonymously();
      if (error || !data.session) throw new Error("Could not start a session");
      return data.session.access_token;
    } finally {
      signingIn = null;
    }
  })();
  return signingIn;
}

export async function signOutLocal(): Promise<void> {
  await supa().auth.signOut({ scope: "local" });
}
