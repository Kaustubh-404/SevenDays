// Shared env loader for scripts: apps/web/.env.local (local) or the process env (CI / a chosen environment).
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

export function loadEnv(envName?: string) {
  if (!envName || envName === "local") config({ path: "apps/web/.env.local" });
  else config({ path: `apps/web/.env.${envName}` });
  const need = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
  for (const k of need) if (!process.env[k]) throw new Error(`Missing ${k} (env: ${envName ?? "local"})`);
}
export function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
}
export function argEnv(): string | undefined {
  const i = process.argv.indexOf("--env");
  return i >= 0 ? process.argv[i + 1] : undefined;
}
