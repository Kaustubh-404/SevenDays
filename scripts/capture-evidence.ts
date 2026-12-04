// pnpm stats:snapshot [--env <name>] — writes evidence/numbers/<timestamp>.json with every §21.4 counter and derived
// metric, the timestamp and the Git SHA (FR-OPS-005). Numbers are generated, never typed (§19.6).
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { adminClient, argEnv, loadEnv } from "./env";

async function main() {
  loadEnv(argEnv());
  const db = adminClient();
  const { data: stats } = await db.from("stats").select("*").single();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase-js filter-builder generics; script-only
  const real = async (table: string, f: (q: any) => any) => {
    const { count } = await f(db.from(table).select("*", { count: "exact", head: true }));
    return count ?? 0;
  };
  const warmed = await real("nodes", (q) => q.eq("is_demo", false).not("warmed_at", "is", null));
  const forgiven = await real("nodes", (q) => q.eq("is_demo", false).not("lapsed_at", "is", null));
  const polaroids = await real("polaroids", (q) => q.eq("is_demo", false).is("deleted_at", null));
  const summonsConfirmed = await real("summons", (q) => q.eq("is_demo", false).eq("status", "confirmed"));
  const { data: bonds } = await db.from("bonds").select("origin").eq("status", "active").eq("is_demo", false);
  const bondsByOrigin: Record<string, number> = {};
  for (const b of (bonds ?? []) as { origin: string }[]) bondsByOrigin[b.origin] = (bondsByOrigin[b.origin] ?? 0) + 1;
  const { data: rooms } = await db.from("rooms").select("kind").eq("is_demo", false);
  const gamesStarted: Record<string, number> = {};
  for (const r of (rooms ?? []) as { kind: string }[]) gamesStarted[r.kind] = (gamesStarted[r.kind] ?? 0) + 1;
  // R per generation: claimed children ÷ claimed parents, per depth
  const { data: nodes } = await db.from("nodes").select("id, parent_id, depth").eq("is_demo", false);
  const byDepth = new Map<number, { parents: Set<string>; children: number }>();
  for (const n of (nodes ?? []) as { id: string; parent_id: string | null; depth: number }[]) {
    if (!n.parent_id) continue;
    const g = byDepth.get(n.depth - 1) ?? { parents: new Set(), children: 0 };
    g.parents.add(n.parent_id);
    g.children++;
    byDepth.set(n.depth - 1, g);
  }
  const rPerGeneration = [...byDepth.entries()].sort((a, b) => a[0] - b[0]).map(([gen, g]) => ({ gen, r: g.children / Math.max(1, g.parents.size) }));
  const relit = await real("events", (q) => q.eq("type", "candle_band_up"));
  let sha = "unknown";
  try {
    sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {}
  const at = new Date().toISOString();
  const out = {
    at,
    sha,
    note: "replies_self and reached_out are self-reported; replies_verified, verified and ghosts_joined are verified by the ghost's own tap.",
    counters: stats,
    derived: { warmed, forgiven, rPerGeneration, bondsByOrigin, gamesStarted, polaroids, summonsConfirmed, candlesRelit: relit },
  };
  mkdirSync("evidence/numbers", { recursive: true });
  const file = `evidence/numbers/${at.replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(file);
}
main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
