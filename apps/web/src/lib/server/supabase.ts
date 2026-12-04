import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let admin: SupabaseClient | null = null;
/** The service-role client. Server-only (lint + `server-only` guard). Never shipped to the browser. */
export function db(): SupabaseClient {
  if (admin) return admin;
  const e = env();
  admin = createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-client-info": "seven-days-server" } },
  });
  return admin;
}

/** bytea values travel over PostgREST as `\x<hex>`. */
export function byteaHex(bytes: Uint8Array): string {
  return "\\x" + Buffer.from(bytes).toString("hex");
}
