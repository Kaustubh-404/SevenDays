// pnpm seed:mint [--env <name>] [--count 8] — mint root tapes for one-to-one seeding (§21.2). Each seed is a fresh
// anonymous player with a root curse and one pass link. Logs ONLY {seed_id, minted_at} to docs/launch/seeding.md;
// the links are printed to your terminal and never written to disk.
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { argEnv, loadEnv } from "./env";

async function main() {
  loadEnv(argEnv());
  const i = process.argv.indexOf("--count");
  const n = i >= 0 ? Number(process.argv[i + 1]) : 8;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const log = "docs/launch/seeding.md";
  if (!existsSync(log)) writeFileSync(log, "# Seeding log\n\nIDs and times only (privacy.md rule 9).\n\n| seed_id | minted_at |\n|---|---|\n");
  for (let k = 0; k < n; k++) {
    const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data } = await c.auth.signInAnonymously();
    const token = data.session!.access_token;
    const call = async (path: string, body: unknown) => {
      const r = await fetch(site + path, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return r.json() as Promise<{ node: { id: string }; url: string }>;
    };
    const root = await call("/api/curse/root", { ageOk: true, clientEventId: randomUUID() });
    const pass = await call("/api/curse/pass", { nodeId: root.node.id, clientEventId: randomUUID() });
    const seedId = root.node.id.slice(0, 8);
    appendFileSync(log, `| ${seedId} | ${new Date().toISOString()} |\n`);
    console.log(`${seedId}  ${pass.url}`);
  }
}
main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
