// Integration helpers: real anonymous Supabase sessions against the local stack + the running app (BASE_URL).
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

export const APP_URL_ = process.env.APP_URL ?? "http://localhost:3000";
export const BASE = process.env.APP_URL ?? "http://localhost:3000";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
export const admin = () =>
  createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests read response bodies dynamically
export type Player = { id: string; token: string; call: <T = any>(method: string, path: string, body?: unknown) => Promise<{ status: number; body: T; headers: Headers }> };

/** `ip` (optional) is sent as X-Forwarded-For, so per-IP limits (§15.6) are per test "device" on the local server. */
export async function newPlayer(opts: { ip?: string } = {}): Promise<Player> {
  const c = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInAnonymously();
  if (error || !data.session) throw error ?? new Error("no session");
  const token = data.session.access_token;
  return {
    id: data.user!.id,
    token,
    async call(method, path, body) {
      const res = await fetch(BASE + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(opts.ip ? { "X-Forwarded-For": opts.ip } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
    },
  };
}
export const cei = () => randomUUID();
export const tokenOf = (url: string) => url.split("/").pop()!.split("#")[0]!;

/**
 * Documentation-range client IPs (RFC 5737 TEST-NET-3, 203.0.113.0/24) for per-IP limits. Other suites use
 * 198.51.100.7/.8 and the E2E fixtures 198.51.x.y, so these never share a limiter bucket with them.
 */
let ipSeq = Math.floor(Math.random() * 200);
export const testIp = () => `203.0.113.${1 + (ipSeq++ % 254)}`;

/**
 * The DB limiter uses fixed windows aligned to the epoch (rate_limit_hit, §12.2). Before a test that counts up to a
 * limit, wait out the current window if fewer than `needMs` remain, so the count can't straddle two windows.
 */
export async function awayFromWindowEdge(windowSec: number, needMs: number): Promise<void> {
  const left = windowSec * 1000 - (Date.now() % (windowSec * 1000));
  if (left < needMs) await new Promise((r) => setTimeout(r, left + 1000));
}

/** Local only: reset fixed-window rate-limit counters so repeated test runs from one IP don't trip per-IP limits. */
export async function resetRateLimits() {
  await admin().from("rate_limits").delete().neq("key", "");
}
let n = 0;
export const uniqueHandle = (p = "t") => `${p}${Date.now().toString(36)}${(n++).toString(36)}`.slice(0, 20);
export async function withHaunt(p: Player, handle = uniqueHandle()): Promise<string> {
  const r = await p.call("POST", "/api/haunt/claim", { handle, displayName: "Test Ghost", costumeId: "pumpkin", ageOk: true, tz: "Asia/Kolkata" });
  if (r.status !== 200) throw new Error(`claim failed ${r.status} ${JSON.stringify(r.body)}`);
  return handle;
}
export async function bondPlayers(a: Player, b: Player): Promise<string> {
  const inv = await a.call("POST", "/api/bonds/invite", { clientRef: cei() });
  const res = await b.call("POST", "/api/bonds/invite/claim", { token: tokenOf(inv.body.url) });
  if (res.status !== 200) throw new Error(`bond failed ${JSON.stringify(res.body)}`);
  return res.body.bond.id as string;
}
export async function liftedNode(p: Player): Promise<string> {
  const node = (await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body.node;
  await p.call("POST", "/api/curse/pass", { nodeId: node.id, clientEventId: cei() });
  for (const event of ["warm", "summon"]) await p.call("POST", "/api/curse/advance", { nodeId: node.id, event, clientEventId: cei() });
  return node.id as string;
}
