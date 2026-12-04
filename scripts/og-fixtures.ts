// pnpm og:fixtures — mint fresh fixture links for guard G6 (scripts/guards/og-snapshots.mjs) on the LOCAL stack and
// print them as OG_FIXTURE_TOKENS JSON. Fictional, throwaway anonymous players only; tokens are printed, never written
// to disk. Usage:
//   OG_FIXTURE_TOKENS="$(pnpm -s og:fixtures)" OG_BASE_URL=http://localhost:3000 node scripts/guards/og-snapshots.mjs
// The tape card is English-only by spec (§13.7, FR-LINK-005), so the fixtures vary what the card can show: the tape
// counter at a few depths, the opt-in city line, and the ghost card (docs/spec-decisions.md #52).
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { argEnv, loadEnv } from "./env";

type Call = (path: string, body: unknown) => Promise<{ status: number; body: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any -- loose JSON for a dev script

async function main() {
  loadEnv(argEnv());
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(supa) || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(site)) {
    throw new Error("og:fixtures only runs against the local stack (it creates throwaway players).");
  }
  // Each throwaway player gets its own documentation-range IP, so the per-IP claim limit (10/min) and a developer's
  // own rate-limit budget are untouched.
  let ipN = 10;

  async function player(city: string | null = null): Promise<Call> {
    const c = createClient(supa, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data, error } = await c.auth.signInAnonymously();
    if (error || !data.session) throw new Error("anonymous sign-in failed");
    const token = data.session.access_token;
    const ip = `203.0.113.${ipN++}`;
    return async (path, body) => {
      const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Forwarded-For": ip };
      if (city) headers["x-vercel-ip-city"] = encodeURIComponent(city);
      const r = await fetch(site + path, { method: "POST", headers, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
  }
  const tokenOf = (url: string) => new URL(url).pathname.split("/")[2]!;
  const ok = (r: { status: number; body: unknown }, what: string) => {
    if (r.status !== 200) throw new Error(`${what} failed: ${r.status} ${JSON.stringify(r.body)}`);
    return r;
  };

  /** A pass link from a node `depth` tapes deep (0 = root). */
  async function tapeAtDepth(depth: number, city: string | null = null): Promise<string> {
    let call = await player(depth === 0 ? city : null);
    let node = ok(await call("/api/curse/root", { ageOk: true, cityOptIn: Boolean(city), clientEventId: randomUUID() }), "root").body.node;
    for (let d = 1; d <= depth; d++) {
      const pass = ok(await call("/api/curse/pass", { nodeId: node.id, clientEventId: randomUUID() }), "pass").body;
      call = await player(d === depth ? city : null);
      node = ok(await call("/api/curse/claim", { token: tokenOf(pass.url), ageOk: true, cityOptIn: Boolean(city), clientEventId: randomUUID() }), "claim").body.node;
    }
    return tokenOf(ok(await call("/api/curse/pass", { nodeId: node.id, clientEventId: randomUUID() }), "pass").body.url);
  }

  async function ghostCard(): Promise<string> {
    const call = await player();
    const node = ok(await call("/api/curse/root", { ageOk: true, clientEventId: randomUUID() }), "root").body.node;
    ok(await call("/api/curse/pass", { nodeId: node.id, clientEventId: randomUUID() }), "pass");
    for (const event of ["warm", "summon"]) ok(await call("/api/curse/advance", { nodeId: node.id, event, clientEventId: randomUUID() }), event);
    return tokenOf(ok(await call("/api/ghost-link", { nodeId: node.id, clientEventId: randomUUID() }), "ghost-link").body.url);
  }

  const out: Record<string, string> = {
    "tape-depth0": await tapeAtDepth(0),
    "tape-depth1": await tapeAtDepth(1),
    "tape-depth5": await tapeAtDepth(5),
    "tape-depth12": await tapeAtDepth(12),
    "tape-depth5-city": await tapeAtDepth(5, "Pune"),
    "ghost-card": await ghostCard(),
  };
  process.stdout.write(JSON.stringify(out) + "\n");
}

main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
