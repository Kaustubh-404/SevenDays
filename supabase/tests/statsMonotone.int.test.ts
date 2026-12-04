// Validates: FR-SPREAD-004, FR-PRIV-009 | Property: P-STATS-c
// P-STATS-c: the public counters (GET /api/stats) are non-decreasing over time; deletions via DELETE /api/profile are
// excepted and logged (an `events` row of type `haunt_deleted`).
//
// Random short histories of real API operations over a world of four players (root, pass, claim, every advance event,
// lapse via the sweep, rewind, remembered links with every response, bond, end, block, a Coffin Drop game to the
// finish, Delete my Haunt), with every counter read after every state-changing request. Polaroids are left out: no
// counter reads them.
//
// What the spec's own counter definitions allow (§7.4), asserted exactly rather than waved through:
//   - `bonds` is "count of bonds with status = 'active'": ending or blocking an active bond lowers it by that bond;
//   - `replies_self` is "ghost_replied = 'yes' and no L2b": a verified reply (heart/joined) moves the node to
//     `replies_verified` (so `replies` holds), and a self-report changed from yes (T10 allows re-answering within
//     30 days) lowers `replies_self` and `replies` by that node.
// Those are the only decreases outside a deletion; each one is logged by the test. After DELETE /api/profile only the
// counters built from the deleted rows may fall (`bonds`, `gamesFinished`, `cities`), by at most the player's share,
// and only with the `haunt_deleted` event logged; every curse counter holds because the nodes pass to the tombstone.
// Run inside the sequential integration project: another writer ending bonds on the same database at the same time
// would show up as an unexplained decrease.
import fc from "fast-check";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, BASE, cei, newPlayer, resetRateLimits, testIp, tokenOf, withHaunt, type Player } from "./helpers";

beforeAll(resetRateLimits);

const COUNTERS = [
  "cursed", "passed", "reachedOut", "verified", "repliesSelf", "repliesVerified", "replies", "ghostsJoined", "lifted",
  "maxDepth", "bonds", "gamesFinished", "cities",
] as const;
type Counter = (typeof COUNTERS)[number];
type Counts = Record<Counter, number>;
type Allowance = Partial<Record<Counter, number>>;

async function counters(ip: string): Promise<Counts> {
  const r = await fetch(`${BASE}/api/stats?at=${Date.now()}`, { headers: { "X-Forwarded-For": ip, "Cache-Control": "no-cache" } });
  expect(r.status).toBe(200);
  const body = (await r.json()) as Counts;
  return Object.fromEntries(COUNTERS.map((k) => [k, body[k]])) as Counts;
}
async function hauntDeletedEvents(): Promise<number> {
  const { count } = await admin().from("events").select("id", { count: "exact", head: true }).eq("type", "haunt_deleted");
  return count ?? 0;
}

// ---- the world ----------------------------------------------------------------------------------------------------
type Ghost = { p: Player; handle: string; alive: boolean; node: string | null; tokens: string[] };
type World = { players: Ghost[]; bonds: Map<string, string>; log: string[] };
const pairKey = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);

async function newWorld(): Promise<World> {
  const players = await Promise.all(
    Array.from({ length: 4 }, async () => {
      const p = await newPlayer({ ip: testIp() });
      return { p, handle: await withHaunt(p), alive: true, node: null, tokens: [] } as Ghost;
    }),
  );
  return { players, bonds: new Map(), log: [] };
}

/** A node's self-report and whether it already has a verified reply (L2b). */
async function replyState(nodeId: string): Promise<{ yes: boolean; l2b: boolean }> {
  const { data: n } = await admin().from("nodes").select("ghost_replied").eq("id", nodeId).single();
  const { data: gl } = await admin().from("ghost_links").select("response").eq("node_id", nodeId);
  return { yes: n?.ghost_replied === "yes", l2b: (gl ?? []).some((g) => g.response === "heart" || g.response === "joined") };
}
async function bondActive(bondId: string): Promise<boolean> {
  const { data } = await admin().from("bonds").select("status").eq("id", bondId).maybeSingle();
  return data?.status === "active";
}

/** Make the node overdue and run the sweep under its lease, as POST /api/cron/sweep does (clock injection, E2E-17). */
async function lapseNow(nodeId: string) {
  const db = admin();
  const now = Date.now();
  await db
    .from("nodes")
    .update({ cursed_at: new Date(now - 8 * 86_400_000).toISOString(), deadline_at: new Date(now - 60_000).toISOString() })
    .eq("id", nodeId)
    .in("state", ["received", "warmed", "summoned", "rewound"]);
  for (let i = 0; i < 20; i++) {
    const { data } = await db.rpc("take_sweep_lease", { p_seconds: 60 });
    if (data === true) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  try {
    const { error } = await db.rpc("sweep_run", { p_now: new Date().toISOString() });
    expect(error).toBeNull();
  } finally {
    await db.rpc("release_sweep_lease");
  }
}

const RANDOM_ADVANCE = [
  { event: "warm" },
  { event: "summon" },
  { event: "reached_out" },
  { event: "ghost_replied", value: "yes" },
  { event: "ghost_replied", value: "not_yet" },
  { event: "ghost_replied", value: "no" },
  { event: "break" },
] as const;
type Advance = (typeof RANDOM_ADVANCE)[number];
const REPLIES = ["yes", "yes", "not_yet", "no"] as const;
const GHOST_RESPONSES = ["heart", "joined", "not_now", "none"] as const;

const OP_KINDS = [
  "root", "pass", "claim", "claim", "advance", "advance", "advance", "advance", "advance", "lapse", "rewind",
  "ghost", "ghost", "ghost", "bond", "bond", "end", "block", "game", "delete",
] as const;
type Op = { kind: (typeof OP_KINDS)[number]; a: number; b: number; x: number; optIn: boolean };
const opArb: fc.Arbitrary<Op> = fc.record({
  kind: fc.constantFrom(...OP_KINDS),
  a: fc.nat(3),
  b: fc.nat(3),
  x: fc.nat(20),
  optIn: fc.boolean(),
});

/** The first live player from index `i` (wrapping) that satisfies `ok`, or null. */
function pick(w: World, i: number, ok: (g: Ghost, idx: number) => boolean = () => true): number | null {
  for (let k = 0; k < w.players.length; k++) {
    const idx = (i + k) % w.players.length;
    const g = w.players[idx]!;
    if (g.alive && ok(g, idx)) return idx;
  }
  return null;
}

/**
 * After every state-changing request: read the counters and compare with the previous reading. `allow` is what the
 * request may lower by definition (§7.4) or, for Delete my Haunt, by deletion.
 */
type Check = (allow?: Allowance, deleted?: boolean) => Promise<void>;

/**
 * Run one operation. An operation whose precondition isn't met falls back to the request that moves the world toward
 * it (no node → start one; no open link → pass; no bond → bond; not lifted → the next step of the curse), so every
 * operation makes a real request. The API may still refuse it; refusals are part of the history too.
 */
async function step(w: World, op: Op, check: Check): Promise<void> {
  const P = w.players;
  const say = (s: string): void => void w.log.push(s);
  const call = async (i: number, method: string, path: string, body?: unknown) => P[i]!.p.call(method, path, body);

  const root = async (a: number) => {
    const r = await call(a, "POST", "/api/curse/root", { ageOk: true, cityOptIn: op.optIn, clientEventId: cei() });
    if (r.status === 200) P[a]!.node = r.body.node.id;
    say(`root(${a}) ${r.status}`);
    await check();
  };
  const pass = async (a: number) => {
    const r = await call(a, "POST", "/api/curse/pass", { nodeId: P[a]!.node, clientEventId: cei() });
    if (r.status === 200) P[a]!.tokens.push(tokenOf(r.body.url));
    say(`pass(${a}) ${r.status}`);
    await check();
  };
  const advance = async (a: number, ev: Advance) => {
    const nodeId = P[a]!.node!;
    const before = await replyState(nodeId);
    const r = await call(a, "POST", "/api/curse/advance", { nodeId, ...ev, clientEventId: cei() });
    say(`advance(${a}, ${ev.event}${"value" in ev ? `=${ev.value}` : ""}) ${r.status}`);
    // §7.4: a self-report taken back (yes → not_yet/no) leaves `replies_self` (and `replies`) by definition.
    const takenBack = r.status === 200 && ev.event === "ghost_replied" && ev.value !== "yes" && before.yes && !before.l2b;
    await check(takenBack ? { repliesSelf: 1, replies: 1 } : {});
  };
  /** The curse's next step for the node's state (§6.3: pass 1 unlocks warming; a lifted node self-reports). */
  const natural = async (a: number): Promise<"pass" | Advance | null> => {
    const { data: n } = await admin()
      .from("nodes")
      .select("state, passes_used, warmed_at, summoned_at")
      .eq("id", P[a]!.node!)
      .single();
    const passed = (n?.passes_used ?? 0) > 0;
    switch (n?.state) {
      case "received":
        return passed ? { event: "warm" } : "pass";
      case "warmed":
        return { event: "summon" };
      case "summoned":
        return { event: "reached_out" };
      case "rewound":
        if (!n.warmed_at) return passed ? { event: "warm" } : "pass";
        return n.summoned_at ? { event: "reached_out" } : { event: "summon" };
      case "lifted":
        return { event: "ghost_replied", value: REPLIES[op.x % REPLIES.length]! };
      default:
        return null;
    }
  };
  const progress = async (a: number) => {
    const next = await natural(a);
    if (next === "pass") await pass(a);
    else if (next) await advance(a, next);
    else await root(a); // a lapsed/broken/lifted-for-good node: try a fresh tape (refused within 24 h)
  };
  const bond = async (a: number, b: number) => {
    const inv = await call(a, "POST", "/api/bonds/invite", { clientRef: cei() });
    if (inv.status !== 200) return say(`bond-invite(${a}) ${inv.status}`);
    const r = await call(b, "POST", "/api/bonds/invite/claim", { token: tokenOf(inv.body.url) });
    if (r.status === 200) w.bonds.set(pairKey(a, b), r.body.bond.id);
    say(`bond(${a}, ${b}) ${r.status} ${r.body?.error?.code ?? ""}`);
    await check();
  };

  const curseOp = ["pass", "advance", "lapse", "rewind", "ghost"].includes(op.kind);
  // curse operations go to a player with a tape when there is one; everything else to the drawn player
  const a = (curseOp ? pick(w, op.a, (g) => g.node !== null) : null) ?? pick(w, op.a);
  if (a === null) return;
  const other = (i: number) => pick(w, op.b, (_, idx) => idx !== i);
  const hasNode = P[a]!.node !== null;

  switch (op.kind) {
    case "root":
      return root(a);
    case "pass":
      return hasNode ? pass(a) : root(a);
    case "claim": {
      const owner = pick(w, op.a, (g) => g.tokens.length > 0);
      if (owner === null) return hasNode ? pass(a) : root(a);
      // a claimer without a tape if there is one (a running curse would be refused with already_cursed)
      const b = pick(w, op.b, (g, idx) => idx !== owner && g.node === null) ?? other(owner);
      if (b === null) return;
      const token = P[owner]!.tokens.shift()!;
      const r = await call(b, "POST", "/api/curse/claim", { token, ageOk: true, cityOptIn: op.optIn, clientEventId: cei() });
      if (r.status === 200) P[b]!.node = r.body.node.id;
      else if (r.body?.error?.code === "already_cursed") P[owner]!.tokens.push(token); // the invite stays open
      say(`claim(${b}←${owner}) ${r.status} ${r.body?.error?.code ?? ""}`);
      return check();
    }
    case "advance":
      if (!hasNode) return root(a);
      // mostly the curse's next step, sometimes any event (illegal ones are refused and change nothing)
      return op.x % 3 === 0 ? advance(a, RANDOM_ADVANCE[op.x % RANDOM_ADVANCE.length]!) : progress(a);
    case "lapse": {
      if (!hasNode) return root(a);
      await lapseNow(P[a]!.node!);
      say(`lapse(${a})`);
      return check();
    }
    case "rewind": {
      if (!hasNode) return root(a);
      const r = await call(a, "POST", "/api/curse/rewind", { nodeId: P[a]!.node, clientEventId: cei() });
      say(`rewind(${a}) ${r.status}`);
      return check();
    }
    case "ghost": {
      if (!hasNode) return root(a);
      const { data: n } = await admin().from("nodes").select("state").eq("id", P[a]!.node!).single();
      if (n?.state !== "lifted") return progress(a);
      const b = other(a);
      if (b === null) return;
      const nodeId = P[a]!.node!;
      const gl = await call(a, "POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
      say(`ghost-link(${a}) ${gl.status} ${gl.body?.error?.code ?? ""}`);
      await check();
      if (gl.status !== 200) return;
      const token = tokenOf(gl.body.url);
      const response = GHOST_RESPONSES[op.x % GHOST_RESPONSES.length]!;
      const first = await call(b, "POST", "/api/ghost-link/verify", { token, response: "none", clientEventId: cei() });
      say(`light(${b}→${a}) ${first.status}`);
      await check();
      const before = await replyState(nodeId);
      const v = await call(b, "POST", "/api/ghost-link/verify", { token, response, ageOk: true, startCurse: op.optIn, clientEventId: cei() });
      say(`verify(${b}→${a}, ${response}) ${v.status} ${v.body?.error?.code ?? ""}`);
      if (v.status === 200 && v.body.node?.id) P[b]!.node = v.body.node.id;
      if (v.status === 200 && v.body.bondId) w.bonds.set(pairKey(a, b), v.body.bondId);
      // §7.4: a verified reply moves a self-reported node from replies_self to replies_verified (replies holds).
      const moved = v.status === 200 && (response === "heart" || response === "joined") && before.yes && !before.l2b;
      return check(moved ? { repliesSelf: 1 } : {});
    }
    case "bond": {
      const b = pick(w, op.b, (_, idx) => idx !== a && !w.bonds.has(pairKey(a, idx)));
      return b === null ? undefined : bond(a, b);
    }
    case "end":
    case "block": {
      const key = [...w.bonds.keys()].find((k) => k.split("-").includes(String(a)));
      if (!key) {
        const b = other(a);
        return b === null ? undefined : bond(a, b);
      }
      const b = Number(key.split("-").find((x) => x !== String(a)));
      const bondId = w.bonds.get(key)!;
      const active = await bondActive(bondId);
      const r =
        op.kind === "end"
          ? await call(a, "POST", "/api/bonds/end", { bondId })
          : await call(a, "POST", "/api/blocks", { handle: P[b]!.handle, action: "block" });
      w.bonds.delete(key);
      say(`${op.kind}(${a}, ${b}) ${r.status} ${r.body?.error?.code ?? ""}`);
      // §7.4: `bonds` counts active bonds, so ending one (directly or by a block) lowers it by exactly that bond.
      return check(r.status === 200 && active ? { bonds: 1 } : {});
    }
    case "game": {
      const b = other(a);
      if (b === null) return;
      const room = await call(a, "POST", "/api/rooms", { kind: "coffin_drop", clientRef: cei() });
      if (room.status !== 200) return say(`game(${a}) ${room.status}`);
      const join = await call(b, "POST", "/api/rooms/join", { token: room.body.token });
      await check();
      if (join.status !== 200) return say(`game(${a}, ${b}) join ${join.status} ${join.body?.error?.code ?? ""}`);
      let view = (await call(a, "GET", `/api/rooms/${room.body.roomId}`)).body;
      // The first mover stacks column 0 four times while the other fills column 1: a vertical win in 7 moves.
      const first = view.turnSeat === 1 ? b : a;
      const second = first === a ? b : a;
      for (let m = 0; m < 7 && view.status !== "finished"; m++) {
        const r = await call(m % 2 === 0 ? first : second, "POST", `/api/rooms/${room.body.roomId}/move`, {
          version: view.version,
          move: { type: "drop", column: m % 2 === 0 ? 0 : 1 },
        });
        if (r.status !== 200) break;
        view = r.body;
        await check();
      }
      return say(`game(${a}, ${b}) ${view.status}`);
    }
    case "delete": {
      const me = P[a]!.p.id;
      const { count: activeBonds } = await admin()
        .from("bonds")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .or(`player_lo.eq.${me},player_hi.eq.${me}`);
      const { data: mine } = await admin().from("room_members").select("room_id").eq("player_id", me);
      const { count: finished } = await admin()
        .from("rooms")
        .select("id", { count: "exact", head: true })
        .eq("status", "finished")
        .in("id", (mine ?? []).map((m) => m.room_id));
      const r = await call(a, "DELETE", "/api/profile", { confirm: "DELETE" });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      P[a]!.alive = false;
      P[a]!.tokens = [];
      for (const k of [...w.bonds.keys()]) if (k.split("-").includes(String(a))) w.bonds.delete(k);
      say(`delete(${a}) bonds=${activeBonds} games=${finished}`);
      // Only what the deleted rows counted may fall: their active bonds, their finished games, their opt-in city.
      return check({ bonds: activeBonds ?? 0, gamesFinished: finished ?? 0, cities: 1 }, true);
    }
  }
}

describe("public counters never decrease (P-STATS-c)", () => {
  it("over random histories of real API operations, with deletions excepted and logged", async () => {
    const excepted: string[] = [];
    let requests = 0;
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 10, maxLength: 16 }), async (ops) => {
        const w = await newWorld();
        const ip = testIp();
        let prev = await counters(ip);
        let logged = await hauntDeletedEvents();
        const check: Check = async (allow = {}, deleted = false) => {
          requests++;
          const now = await counters(ip);
          for (const k of COUNTERS) {
            if (now[k] >= prev[k]) continue;
            const why = `${k} fell by ${prev[k] - now[k]} after ${w.log.at(-1)} (history: ${w.log.join("; ")})`;
            expect(prev[k] - now[k], why).toBeLessThanOrEqual(allow[k] ?? 0);
            excepted.push(why);
          }
          if (deleted) {
            // Delete my Haunt is logged; the curse counters hold because the nodes pass to the tombstone player.
            const after = await hauntDeletedEvents();
            expect(after, "haunt_deleted logged").toBeGreaterThanOrEqual(logged + 1);
            logged = after;
          }
          prev = now;
        };
        for (const op of ops) await step(w, op, check);
      }),
      // Each run makes four players and ~10–40 real HTTP requests: a handful of runs per tier, no shrinking (each
      // replay is a fresh world; the failure message carries the whole history).
      { numRuns: process.env.FC_TIER === "deep" ? 40 : 8, endOnFailure: true },
    );
    expect(requests, "the histories made real requests").toBeGreaterThan(40);
    if (excepted.length) console.info(`[P-STATS-c] decreases §7.4 or a deletion allowed:\n  ${excepted.join("\n  ")}`);
  }, 120_000);

  it("every sanctioned decrease, step by step: end, block, self-report taken back, verified reply, Delete my Haunt", async () => {
    const ip = testIp();
    const [a, b, c, d] = await Promise.all(Array.from({ length: 4 }, () => newPlayer({ ip: testIp() })));
    const [ha, hb, hc] = [await withHaunt(a!), await withHaunt(b!), await withHaunt(c!)];
    await withHaunt(d!);
    const bond = async (x: Player, y: Player) => {
      const inv = await x.call("POST", "/api/bonds/invite", { clientRef: cei() });
      return (await y.call("POST", "/api/bonds/invite/claim", { token: tokenOf(inv.body.url) })).body.bond.id as string;
    };
    const lifted = async (p: Player) => {
      const node = (await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body.node.id as string;
      await p.call("POST", "/api/curse/pass", { nodeId: node, clientEventId: cei() });
      for (const event of ["warm", "summon", "reached_out"]) await p.call("POST", "/api/curse/advance", { nodeId: node, event, clientEventId: cei() });
      return node;
    };
    /**
     * The change of the named counters across `fn`; every other counter must not fall. (Other counters may rise if
     * another suite writes to the same database meanwhile, so only the counters a step is about are compared.)
     */
    const delta = async (keys: Counter[], fn: () => Promise<unknown>) => {
      const before = await counters(ip);
      await fn();
      const after = await counters(ip);
      for (const k of COUNTERS) if (!keys.includes(k)) expect(after[k], `${k} fell`).toBeGreaterThanOrEqual(before[k]);
      return Object.fromEntries(keys.map((k) => [k, after[k] - before[k]]));
    };

    // bonds: +1 on forming, −1 on ending, −1 on a block (each by exactly the bond in question)
    const ab = await bond(a!, b!);
    expect(await delta(["bonds"], () => a!.call("POST", "/api/bonds/end", { bondId: ab }))).toEqual({ bonds: -1 });
    await bond(a!, c!);
    expect(await delta(["bonds"], () => a!.call("POST", "/api/blocks", { handle: hc, action: "block" }))).toEqual({ bonds: -1 });

    // a self-report taken back: replies_self and replies fall by that node
    const n1 = await lifted(a!);
    const replyKeys: Counter[] = ["repliesSelf", "repliesVerified", "replies"];
    expect(await delta(replyKeys, () => a!.call("POST", "/api/curse/advance", { nodeId: n1, event: "ghost_replied", value: "yes", clientEventId: cei() })))
      .toEqual({ repliesSelf: 1, repliesVerified: 0, replies: 1 });
    expect(await delta(replyKeys, () => a!.call("POST", "/api/curse/advance", { nodeId: n1, event: "ghost_replied", value: "no", clientEventId: cei() })))
      .toEqual({ repliesSelf: -1, repliesVerified: 0, replies: -1 });

    // a verified reply on a self-reported node: replies_self → replies_verified, replies holds
    const n2 = await lifted(b!);
    await b!.call("POST", "/api/curse/advance", { nodeId: n2, event: "ghost_replied", value: "yes", clientEventId: cei() });
    const token = tokenOf((await b!.call("POST", "/api/ghost-link", { nodeId: n2, clientEventId: cei() })).body.url);
    await d!.call("POST", "/api/ghost-link/verify", { token, response: "none", clientEventId: cei() });
    expect(await delta(replyKeys, () => d!.call("POST", "/api/ghost-link/verify", { token, response: "heart", clientEventId: cei() })))
      .toEqual({ repliesSelf: -1, repliesVerified: 1, replies: 0 });

    // Delete my Haunt: only bonds fall (b's bond with d), it is logged, and b's curse stays counted (tombstone)
    await bond(b!, d!);
    const logged = await hauntDeletedEvents();
    expect(await delta(["bonds"], () => b!.call("DELETE", "/api/profile", { confirm: "DELETE" }))).toEqual({ bonds: -1 });
    expect(await hauntDeletedEvents()).toBeGreaterThanOrEqual(logged + 1);
    const { data: tomb } = await admin().from("nodes").select("player_id").eq("id", n2).single();
    expect(tomb!.player_id).not.toBe(b!.id);
    expect([ha, hb]).toHaveLength(2);
  }, 60_000);
});
