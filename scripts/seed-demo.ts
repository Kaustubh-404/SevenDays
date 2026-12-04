// pnpm seed:demo [--env <name>] — creates (or refreshes) the multi-use demo invite from DEMO_INVITE_TOKEN and checks
// the demo partition from supabase/seed.sql exists (§12.12). Only the token's hash is stored.
import { hashToken } from "@sd/chain-core";
import { adminClient, argEnv, loadEnv } from "./env";

const DEMO_ROOT = "de000000-0000-4000-8000-000000000000";

async function main() {
  loadEnv(argEnv());
  const token = process.env.DEMO_INVITE_TOKEN;
  if (!token || !/^[A-Za-z0-9_-]{22}$/.test(token)) throw new Error("DEMO_INVITE_TOKEN must be a 22-char base64url token");
  const db = adminClient();
  const { data: root } = await db.from("nodes").select("id").eq("id", DEMO_ROOT).maybeSingle();
  if (!root) throw new Error("Demo partition missing: apply supabase/seed.sql first (pnpm db:reset locally, or run it in the SQL editor).");
  const hash = "\\x" + Buffer.from(await hashToken(token)).toString("hex");
  const { error } = await db.from("invites").upsert(
    { token_hash: hash, from_node_id: DEMO_ROOT, kind: "demo", max_claims: 1_000_000, status: "open",
      expires_at: new Date(Date.now() + 365 * 86400_000).toISOString() },
    { onConflict: "token_hash" },
  );
  if (error) throw error;
  const { count } = await db.from("nodes").select("id", { count: "exact", head: true }).eq("is_demo", true);
  console.log(JSON.stringify({ demoInvite: "ready", demoNodes: count }));
}
main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
