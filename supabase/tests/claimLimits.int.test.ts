// Validates: FR-CURSE-003, FR-CURSE-004, FR-DEMO-002, FR-SAFE-007 | Property: P-LINK-d, P-CORE-j
// P-LINK-d: claims never exceed `max_claims` under concurrency; the demo and claim rate limits hold (§15.6).
//   - Parallel claims of one pass invite (random crowd sizes and arrival jitter): exactly one node, the rest
//     409 already_claimed; for a multi-use invite exactly max_claims nodes. The row never counts past max_claims.
//   - POST /api/curse/demo: 20/h per IP. POST /api/curse/claim: 10/min per IP and 10/h per player. Fired as bursts,
//     so the atomic counter (rate_limit_hit) is what holds the line; past the limit: 429 rate_limited + headers.
//   - Link pages: 60 GETs a minute per IP (the in-memory limiter in apps/web/src/proxy.ts).
// Every "device" gets its own documentation-range IP (helpers.testIp), so the limiters are never shared with other
// suites; the DB limiter's windows are epoch-aligned, so counted bursts wait out a window edge first.
import { createHash, randomBytes } from "node:crypto";
import fc from "fast-check";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, awayFromWindowEdge, BASE, cei, newPlayer, resetRateLimits, testIp, tokenOf, type Player } from "./helpers";

beforeAll(resetRateLimits);

const randomToken = () => randomBytes(16).toString("base64url"); // 128 bits → 22 base64url chars, never minted
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Res = Awaited<ReturnType<Player["call"]>>;
const tally = (rs: Res[]) => {
  const out: Record<string, number> = {};
  for (const r of rs) {
    const k = r.status === 200 ? "200" : `${r.status} ${r.body?.error?.code}`;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
};

async function rootWithPass(): Promise<{ owner: Player; nodeId: string; depth: number; token: string }> {
  const owner = await newPlayer({ ip: testIp() });
  const root = await owner.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
  expect(root.status, JSON.stringify(root.body)).toBe(200);
  const pass = await owner.call("POST", "/api/curse/pass", { nodeId: root.body.node.id, clientEventId: cei() });
  expect(pass.status, JSON.stringify(pass.body)).toBe(200);
  return { owner, nodeId: root.body.node.id, depth: root.body.node.depth, token: tokenOf(pass.body.url) };
}

/** Everyone taps "claim" at about the same moment (each after its own small jitter). */
async function claimTogether(token: string, claimers: Player[], jitter: number[]): Promise<Res[]> {
  return Promise.all(
    claimers.map(async (p, i) => {
      await sleep(jitter[i] ?? 0);
      return p.call("POST", "/api/curse/claim", { token, ageOk: true, cityOptIn: false, clientEventId: cei() });
    }),
  );
}

async function childrenOf(nodeId: string) {
  const { data } = await admin().from("nodes").select("id, depth, edge, player_id").eq("parent_id", nodeId);
  return data ?? [];
}

describe("claims never exceed max_claims under concurrency (P-LINK-d, P-CORE-j)", () => {
  it("a pass invite (max_claims = 1) claimed by a crowd: one node, everyone else 409 already_claimed", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 10 }).chain((n) =>
          fc.record({ n: fc.constant(n), jitter: fc.array(fc.integer({ min: 0, max: 25 }), { minLength: n, maxLength: n }) }),
        ),
        async ({ n, jitter }) => {
          const { nodeId, depth, token } = await rootWithPass();
          const crowd = await Promise.all(Array.from({ length: n }, () => newPlayer({ ip: testIp() })));
          const res = await claimTogether(token, crowd, jitter);
          expect(tally(res)).toEqual({ "200": 1, "409 already_claimed": n - 1 });

          const winner = res.find((r) => r.status === 200)!;
          expect(winner.body.node).toMatchObject({ depth: depth + 1, edge: "pass" });
          const { data: inv } = await admin()
            .from("invites")
            .select("status, claims, max_claims, claimed_node_id")
            .eq("from_node_id", nodeId)
            .eq("kind", "pass")
            .single();
          expect(inv).toEqual({ status: "claimed", claims: 1, max_claims: 1, claimed_node_id: winner.body.node.id });
          const kids = await childrenOf(nodeId);
          expect(kids.map((k) => k.id)).toEqual([winner.body.node.id]);
        },
      ),
      { numRuns: 3 },
    );
  });

  it("a multi-use invite (max_claims = k) claimed by more than k players: exactly k nodes", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 3 }).chain((k) =>
          fc.record({
            k: fc.constant(k),
            extra: fc.integer({ min: 2, max: 6 }),
            jitter: fc.array(fc.integer({ min: 0, max: 25 }), { minLength: 9, maxLength: 9 }),
          }),
        ),
        async ({ k, extra, jitter }) => {
          const { nodeId } = await rootWithPass();
          // A second invite on the same node, minted directly with max_claims = k (the claim route and the
          // claim_invite RPC are the same code path for every invite size; the demo invite is the real multi-use one).
          const token = randomToken();
          const { error } = await admin()
            .from("invites")
            .insert({
              token_hash: `\\x${createHash("sha256").update(token).digest("hex")}`,
              from_node_id: nodeId,
              kind: "pass",
              max_claims: k,
              expires_at: new Date(Date.now() + 86400_000).toISOString(),
            });
          expect(error).toBeNull();
          const crowd = await Promise.all(Array.from({ length: k + extra }, () => newPlayer({ ip: testIp() })));
          const res = await claimTogether(token, crowd, jitter);
          expect(tally(res)).toEqual({ "200": k, "409 already_claimed": extra });
          const { data: inv } = await admin()
            .from("invites")
            .select("status, claims, max_claims")
            .eq("from_node_id", nodeId)
            .eq("max_claims", k)
            .single();
          expect(inv).toEqual({ status: "claimed", claims: k, max_claims: k });
          const kids = await childrenOf(nodeId);
          expect(kids).toHaveLength(k);
          expect(new Set(kids.map((x) => x.player_id)).size).toBe(k);
        },
      ),
      { numRuns: 2 },
    );
  });
});

describe("the demo and claim rate limits hold (§15.6, FR-DEMO-002, FR-SAFE-007)", () => {
  const expect429 = (r: Res, limit: number) => {
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe("rate_limited");
    expect(r.headers.get("ratelimit-limit")).toBe(String(limit));
    expect(r.headers.get("ratelimit-remaining")).toBe("0");
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
  };

  it("POST /api/curse/demo: a burst of 24 from one IP → exactly 20 demo nodes, then 429; another IP is unaffected", async () => {
    await awayFromWindowEdge(3600, 20_000);
    const ip = testIp();
    const visitors = await Promise.all(Array.from({ length: 24 }, () => newPlayer({ ip })));
    const res = await Promise.all(visitors.map((v) => v.call("POST", "/api/curse/demo", { ageOk: true, clientEventId: cei() })));
    expect(tally(res)).toEqual({ "200": 20, "429 rate_limited": 4 });
    for (const r of res.filter((x) => x.status === 429)) expect429(r, 20);
    for (const r of res.filter((x) => x.status === 200)) expect(r.body.node).toMatchObject({ edge: "demo", isDemo: true });
    const other = await newPlayer({ ip: testIp() });
    expect((await other.call("POST", "/api/curse/demo", { ageOk: true, clientEventId: cei() })).status).toBe(200);
  });

  it("POST /api/curse/claim: 10 a minute per IP (12 players, one IP)", async () => {
    await awayFromWindowEdge(60, 15_000);
    const ip = testIp();
    const players = await Promise.all(Array.from({ length: 12 }, () => newPlayer({ ip })));
    const res = await Promise.all(
      players.map((p) => p.call("POST", "/api/curse/claim", { token: randomToken(), ageOk: true, clientEventId: cei() })),
    );
    // Unknown tokens read as worn out (never revealing whether a token existed); the limiter counts every attempt.
    expect(tally(res)).toEqual({ "410 invite_expired": 10, "429 rate_limited": 2 });
    for (const r of res.filter((x) => x.status === 429)) expect429(r, 10);
  });

  it("POST /api/curse/claim: 10 an hour per player (one player, 12 IPs)", async () => {
    await awayFromWindowEdge(3600, 20_000);
    const p = await newPlayer({ ip: testIp() });
    const res = await Promise.all(
      Array.from({ length: 12 }, async () => {
        const ip = testIp();
        const r = await fetch(`${BASE}/api/curse/claim`, {
          method: "POST",
          headers: { Authorization: `Bearer ${p.token}`, "Content-Type": "application/json", "X-Forwarded-For": ip },
          body: JSON.stringify({ token: randomToken(), ageOk: true, clientEventId: cei() }),
        });
        return { status: r.status, body: await r.json(), headers: r.headers } as Res;
      }),
    );
    expect(tally(res)).toEqual({ "410 invite_expired": 10, "429 rate_limited": 2 });
    for (const r of res.filter((x) => x.status === 429)) expect429(r, 10);
  });

  it("link pages: 60 GETs a minute per IP, then 429 (other IPs unaffected)", async () => {
    const ip = testIp();
    const get = (path: string, from = ip) =>
      fetch(BASE + path, { headers: { "X-Forwarded-For": from, "User-Agent": "Mozilla/5.0 (contract test)" } });
    const statuses: number[] = [];
    for (let i = 0; i < 60; i++) statuses.push((await get(`/t/${randomToken()}`)).status);
    expect(statuses.every((s) => s === 200)).toBe(true);
    const over = await get(`/r/${randomToken()}`);
    expect(over.status).toBe(429);
    expect(over.headers.get("retry-after")).toBe("60");
    expect((await get(`/t/${randomToken()}`, testIp())).status).toBe(200);
  });
});
