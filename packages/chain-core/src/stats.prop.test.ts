// Validates: FR-SPREAD-004, FR-SPREAD-007, FR-DEMO-002, P-STATS-a, P-STATS-b
// Pure-level halves of P-STATS-a/b: the projection equals the §7.4 definitions on random histories,
// demo and bot rows never contribute, and they reach the Spread only flagged for the demo reel.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BOND_STATUSES,
  GHOST_REPLIES,
  GHOST_RESPONSES,
  INVITE_KINDS,
  INVITE_STATUSES,
  NODE_EDGES,
  ROOM_STATUSES,
} from "@sd/contracts";
import { statsProjection } from "./stats";
import type { StatsInput, StatsNodeRow } from "./stats";
import { createNode } from "./node";
import type { NodeRecord } from "./node";
import { spreadRowFromNode, toSpreadNode } from "./spread";
import { T0 } from "./testkit/fixtures";

const D = new Date("2026-12-04T00:00:00Z");
const opt = <T>(a: fc.Arbitrary<T>) => fc.option(a, { nil: null });

const rawArb = fc.record({
  players: fc.array(
    fc.record({
      isBot: fc.boolean(),
      isDemo: fc.boolean(),
      city: opt(fc.constantFrom("Pune", "Austin", "Delhi")),
      cityOptIn: fc.boolean(),
    }),
    { minLength: 1, maxLength: 14 },
  ),
  nodes: fc.array(
    fc.record({
      p: fc.nat(),
      edge: fc.constantFrom(...NODE_EDGES),
      depth: fc.nat({ max: 9 }),
      isDemo: fc.boolean(),
      reached: fc.boolean(),
      lifted: fc.boolean(),
      ghostReplied: fc.constantFrom(...GHOST_REPLIES),
    }),
    { maxLength: 30 },
  ),
  invites: fc.array(
    fc.record({
      kind: fc.constantFrom(...INVITE_KINDS),
      status: fc.constantFrom(...INVITE_STATUSES),
      from: opt(fc.nat()),
      claimed: opt(fc.nat()),
    }),
    { maxLength: 30 },
  ),
  ghostLinks: fc.array(
    fc.record({
      n: fc.nat(),
      verified: fc.boolean(),
      response: fc.constantFrom(...GHOST_RESPONSES),
    }),
    { maxLength: 30 },
  ),
  bonds: fc.array(
    fc.record({
      status: fc.constantFrom(...BOND_STATUSES),
      lo: fc.nat(),
      hi: fc.nat(),
      isDemo: fc.boolean(),
    }),
    { maxLength: 15 },
  ),
  rooms: fc.array(
    fc.record({
      status: fc.constantFrom(...ROOM_STATUSES),
      isDemo: fc.boolean(),
      seats: fc.array(fc.nat(), { maxLength: 2 }),
    }),
    { maxLength: 15 },
  ),
});
type Raw = typeof rawArb extends fc.Arbitrary<infer T> ? T : never;

function build(raw: Raw, prefix = ""): StatsInput {
  const pid = (i: number) => `${prefix}p${i % raw.players.length}`;
  const nid = (i: number) => `${prefix}n${i % Math.max(1, raw.nodes.length)}`;
  const hasNodes = raw.nodes.length > 0;
  return {
    players: raw.players.map((p, i) => ({ id: `${prefix}p${i}`, ...p })),
    nodes: raw.nodes.map((n, i) => ({
      id: `${prefix}n${i}`,
      playerId: pid(n.p),
      edge: n.edge,
      depth: n.depth,
      isDemo: n.isDemo,
      reachedOutAt: n.reached ? D : null,
      liftedAt: n.lifted ? D : null,
      ghostReplied: n.ghostReplied,
    })),
    invites: raw.invites.map((v) => ({
      kind: v.kind,
      status: v.status,
      fromNodeId: v.from === null || !hasNodes ? null : nid(v.from),
      claimedNodeId: v.claimed === null || !hasNodes ? null : nid(v.claimed),
    })),
    ghostLinks: hasNodes
      ? raw.ghostLinks.map((g) => ({
          nodeId: nid(g.n),
          verifiedAt: g.verified ? D : null,
          response: g.response,
        }))
      : [],
    bonds: raw.bonds.map((b) => ({
      status: b.status,
      playerLo: pid(b.lo),
      playerHi: pid(b.hi),
      isDemo: b.isDemo,
    })),
    rooms: raw.rooms.map((r) => ({
      status: r.status,
      isDemo: r.isDemo,
      playerIds: r.seats.map(pid),
    })),
  };
}

/** §7.4, written as one predicate per counter over the raw rows. */
function oracle(h: StatsInput) {
  const player = (id: string) => h.players.find((p) => p.id === id);
  const node = (id: string) => h.nodes.find((n) => n.id === id);
  const realNode = (n: StatsNodeRow | undefined) =>
    n !== undefined && !n.isDemo && player(n.playerId)?.isBot !== true;
  const realPlayer = (id: string) => {
    const p = player(id);
    return p !== undefined && !p.isBot && !p.isDemo;
  };
  const real = h.nodes.filter(realNode);
  const linksOf = (id: string) => h.ghostLinks.filter((g) => g.nodeId === id);
  const isL2b = (id: string) =>
    linksOf(id).some((g) => g.response === "heart" || g.response === "joined");
  const repliesVerified = real.filter((n) => isL2b(n.id)).length;
  const repliesSelf = real.filter((n) => n.ghostReplied === "yes" && !isL2b(n.id)).length;
  const cityPlayers = (c: string) =>
    h.players.filter((p) => p.city === c && p.cityOptIn && realPlayer(p.id)).length;
  return {
    cursed: real.length,
    passed: h.invites.filter(
      (i) =>
        i.kind === "pass" &&
        i.status === "claimed" &&
        i.fromNodeId !== null &&
        realNode(node(i.fromNodeId)) &&
        (i.claimedNodeId === null ||
          node(i.claimedNodeId) === undefined ||
          realNode(node(i.claimedNodeId))),
    ).length,
    reachedOut: real.filter((n) => n.reachedOutAt !== null).length,
    verified: real.filter((n) => linksOf(n.id).some((g) => g.verifiedAt !== null)).length,
    repliesSelf,
    repliesVerified,
    replies: repliesSelf + repliesVerified,
    ghostsJoined: real.filter((n) => n.edge === "ghost").length,
    lifted: real.filter((n) => n.liftedAt !== null).length,
    maxDepth: real.reduce((m, n) => Math.max(m, n.depth), 0),
    bonds: h.bonds.filter(
      (b) => b.status === "active" && !b.isDemo && realPlayer(b.playerLo) && realPlayer(b.playerHi),
    ).length,
    gamesFinished: h.rooms.filter(
      (r) =>
        r.status === "finished" &&
        !r.isDemo &&
        new Set(r.playerIds).size === 2 &&
        r.playerIds.every(realPlayer),
    ).length,
    cities: ["Pune", "Austin", "Delhi"].filter((c) => cityPlayers(c) >= 3).length,
  };
}

/** Rows that must never count: demo nodes, bot-owned nodes and everything hanging off them. */
function junk(raw: Raw): StatsInput {
  const h = build(raw, "x-");
  const players = h.players.map((p, i) => ({ ...p, isBot: i % 2 === 0, isDemo: i % 2 === 1 }));
  const nodes = h.nodes.map((n) => {
    const owner = players.find((p) => p.id === n.playerId)!;
    return { ...n, isDemo: n.isDemo || !owner.isBot };
  });
  return {
    players,
    nodes,
    invites: h.invites,
    ghostLinks: h.ghostLinks,
    bonds: h.bonds.map((b) => ({ ...b, isDemo: true })),
    rooms: h.rooms.map((r) => ({ ...r, isDemo: true })),
  };
}

describe("statsProjection (P-STATS-a)", () => {
  it("every counter equals its §7.4 definition on random histories", () => {
    fc.assert(
      fc.property(rawArb, (raw) => {
        const h = build(raw);
        const s = statsProjection(h);
        expect(s).toEqual(oracle(h));
        expect(s.replies).toBeLessThanOrEqual(s.cursed); // each node counted once
        expect(s.lifted).toBeLessThanOrEqual(s.cursed);
      }),
    );
  });

  it("demo and bot rows never contribute", () => {
    fc.assert(
      fc.property(rawArb, rawArb, (raw, extra) => {
        const h = build(raw);
        const j = junk(extra);
        const mixed: StatsInput = {
          players: [...h.players, ...j.players],
          nodes: [...h.nodes, ...j.nodes],
          invites: [...h.invites, ...j.invites],
          ghostLinks: [...h.ghostLinks, ...j.ghostLinks],
          bonds: [...h.bonds, ...j.bonds],
          rooms: [...h.rooms, ...j.rooms],
        };
        expect(statsProjection(mixed)).toEqual(statsProjection(h));
      }),
    );
  });
});

describe("Spread demo reel (P-STATS-b)", () => {
  it("demo is closed under descent and only demo/bot nodes are flagged for the reel", () => {
    const actionArb = fc.record({
      parent: fc.option(fc.nat(), { freq: 4 }),
      demoRoot: fc.boolean(),
      bot: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(actionArb, { minLength: 1, maxLength: 60 }), (actions) => {
        const nodes: NodeRecord[] = [];
        const bots = new Set<string>();
        actions.forEach((a, i) => {
          const parent =
            a.parent === null || nodes.length === 0 ? null : nodes[a.parent % nodes.length]!;
          const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
          const playerId = `p${i}`;
          if (a.bot) bots.add(playerId);
          const kind = parent === null ? (a.demoRoot ? "demo" : "root") : "claim";
          const r = createNode({ kind, id, playerId, parent, now: T0 });
          if (r.ok) nodes.push(r.state);
        });
        const byId = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
          const root = byId.get(n.rootId)!;
          expect(n.isDemo).toBe(root.isDemo); // never leaks into or out of the reel
          const sn = toSpreadNode(spreadRowFromNode(n, [], { ownerIsBot: bots.has(n.playerId) }));
          expect(sn.demo).toBe(n.isDemo || bots.has(n.playerId) ? 1 : 0);
          expect(Object.keys(sn).sort()).toEqual([
            "d",
            "demo",
            "e",
            "id",
            "lt",
            "p",
            "rp",
            "s",
            "t",
            "v",
          ]);
        }
        const players = nodes.map((n) => ({
          id: n.playerId,
          isBot: bots.has(n.playerId),
          isDemo: false,
          city: null,
          cityOptIn: false,
        }));
        const stats = statsProjection({
          nodes,
          invites: [],
          ghostLinks: [],
          bonds: [],
          rooms: [],
          players,
        });
        expect(stats.cursed).toBe(nodes.filter((n) => !n.isDemo && !bots.has(n.playerId)).length);
      }),
    );
  });
});
