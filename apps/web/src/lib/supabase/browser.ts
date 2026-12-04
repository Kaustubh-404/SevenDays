"use client";
// The browser Supabase client itself (auth, Realtime, the signed-upload PUT; §15.4 layer 3). Loaded on demand by
// lib/supabase/client.ts so supabase-js (~65 KB gz) stays off every route's critical path (brief §7).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
export function supaNow(): SupabaseClient {
  if (client) return client;
  client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "sd-auth" },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return client;
}
