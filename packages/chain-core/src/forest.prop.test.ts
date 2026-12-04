// Validates: FR-CURSE-002, FR-CURSE-004, FR-CURSE-005, FR-CURSE-006, FR-CURSE-007, FR-CURSE-008, FR-CURSE-010, FR-CURSE-018, FR-GHOST-005, P-CORE-a, P-CORE-b, P-CORE-c, P-CORE-d
// Multi-player histories over the real rules: roots, passes, claims (including by ancestors and by
// the creator), lifecycle events, ghost joins, sweeps and breaks. The forest invariants must hold
// after every step.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DAY_MS, PASS_INVITE_TTL_MS, isActiveState } from "@sd/contracts";
import type { InviteStatus } from "@sd/contracts";
import { createNode, nodeReducer } from "./node";
import type { NodeEvent, NodeRecord } from "./node";
import {
  canCreateGhostLink,
  checkClaim,
  checkGhostJoin,
  checkRoot,
  recordPass,
} from "./invite-rules";
import { checkForest } from "./invariants";
import { T0 } from "./testkit/fixtures";

type Invite = {
  fromNodeId: string;
  status: InviteStatus;
  claims: number;
  expiresAt: Date;
  creatorPlayerId: string;
};

class World {
  nodes = new Map<string, NodeRecord>();
  invites: Invite[] = [];
  lastRoot = new Map<string, Date>();
  nowMs = T0.getTime();
  seq = 0;
  constructor(readonly players: number) {}

  get now(): Date {
    return new Date(this.nowMs);
  }
  player(i: number): string {
    return `p${i % this.players}`;
  }
  nodeAt(i: number): NodeRecord | undefined {
    const all = [...this.nodes.values()];
    return all.length === 0 ? undefined : all[i % all.length];
  }
  activeOf(player: string): NodeRecord[] {
    return [...this.nodes.values()].filter((n) => n.playerId === player && isActiveState(n.state));
  }
  pathPlayers(node: NodeRecord): string[] {
    return node.path.map((id) => this.nodes.get(id)?.playerId ?? "?");
  }
  put(node: NodeRecord) {
    this.nodes.set(node.id, node);
  }
  nextId(): string {
    return `n${this.seq++}`;
  }
}

type Action =
  | { t: "root"; p: number }
  | { t: "pass"; n: number }
  | { t: "claim"; i: number; p: number; ancestor: number | null }
  | { t: "event"; n: number; ev: NodeEvent["type"]; v: "yes" | "not_yet" | "no" }
  | { t: "ghost"; n: number; p: number; ancestor: number | null }
  | { t: "tick"; ms: number }
  | { t: "sweep" };

const actionArb: fc.Arbitrary<Action> = fc.oneof(
  { arbitrary: fc.record({ t: fc.constant("root" as const), p: fc.nat() }), weight: 2 },
  { arbitrary: fc.record({ t: fc.constant("pass" as const), n: fc.nat() }), weight: 3 },
  {
    arbitrary: fc.record({
      t: fc.constant("claim" as const),
      i: fc.nat(),
      p: fc.nat(),
      ancestor: fc.option(fc.nat(), { freq: 3 }),
    }),
    weight: 4,
  },
  {
    arbitrary: fc.record({
      t: fc.constant("event" as const),
      n: fc.nat(),
      ev: fc.constantFrom(
        "warm",
        "summon",
        "reached_out",
        "ghost_replied",
        "deadline",
        "rewind",
        "break",
      ),
      v: fc.constantFrom("yes", "not_yet", "no"),
    }),
    weight: 5,
  },
  {
    arbitrary: fc.record({
      t: fc.constant("ghost" as const),
      n: fc.nat(),
      p: fc.nat(),
      ancestor: fc.option(fc.nat(), { freq: 3 }),
    }),
    weight: 1,
  },
  {
    arbitrary: fc.record({
      t: fc.constant("tick" as const),
      ms: fc.integer({ min: 0, max: 3 * DAY_MS }),
    }),
    weight: 2,
  },
  { arbitrary: fc.constant({ t: "sweep" as const }), weight: 1 },
);

function step(w: World, a: Action): void {
  switch (a.t) {
    case "root": {
      const p = w.player(a.p);
      const code = checkRoot({
        hasActive: w.activeOf(p).length > 0,
        lastRootAt: w.lastRoot.get(p) ?? null,
        now: w.now,
      });
      if (code !== null) return;
      const r = createNode({ kind: "root", id: w.nextId(), playerId: p, parent: null, now: w.now });
      expect(r.ok).toBe(true);
      if (r.ok) {
        w.put(r.state);
        w.lastRoot.set(p, w.now);
      }
      return;
    }
    case "pass": {
      const node = w.nodeAt(a.n);
      if (node === undefined) return;
      const r = recordPass(node);
      if (!r.ok) return;
      w.put(r.state);
      w.invites.push({
        fromNodeId: node.id,
        status: "open",
        claims: 0,
        expiresAt: new Date(w.nowMs + PASS_INVITE_TTL_MS),
        creatorPlayerId: node.playerId,
      });
      return;
    }
    case "claim": {
      if (w.invites.length === 0) return;
      const inv = w.invites[a.i % w.invites.length]!;
      const parent = w.nodes.get(inv.fromNodeId)!;
      const ancestors = w.pathPlayers(parent);
      // Sometimes the claimer is deliberately someone on the inviting node's path (incl. the creator).
      const claimer =
        a.ancestor === null ? w.player(a.p) : ancestors[a.ancestor % ancestors.length]!;
      const code = checkClaim({
        invite: {
          kind: "pass",
          status: inv.status,
          claims: inv.claims,
          maxClaims: 1,
          expiresAt: inv.expiresAt,
          creatorPlayerId: inv.creatorPlayerId,
        },
        claimerId: claimer,
        claimerHasActive: w.activeOf(claimer).length > 0,
        ancestorPlayerIds: ancestors,
        now: w.now,
      });
      if (ancestors.includes(claimer)) {
        // P-CORE-b: an ancestor can never become a descendant.
        expect(code).not.toBeNull();
        if (
          inv.status === "open" &&
          w.nowMs < inv.expiresAt.getTime() &&
          w.activeOf(claimer).length === 0
        ) {
          expect(code).toBe(claimer === inv.creatorPlayerId ? "self_claim" : "illegal_transition");
        }
      }
      if (code !== null) return;
      const r = createNode({
        kind: "claim",
        id: w.nextId(),
        playerId: claimer,
        parent,
        now: w.now,
      });
      expect(r.ok).toBe(true);
      if (r.ok) {
        w.put(r.state);
        inv.claims = 1;
        inv.status = "claimed";
      }
      return;
    }
    case "event": {
      const node = w.nodeAt(a.n);
      if (node === undefined) return;
      const ev: NodeEvent =
        a.ev === "ghost_replied"
          ? { type: "ghost_replied", value: a.v }
          : a.ev === "rewind"
            ? {
                type: "rewind",
                hasOtherActive: w.activeOf(node.playerId).some((n) => n.id !== node.id),
              }
            : { type: a.ev };
      const r = nodeReducer(node, ev, { now: w.now });
      if (!r.ok) {
        expect(r.code).toBe("illegal_transition");
        return;
      }
      w.put(r.state);
      for (const e of r.effects) {
        if (e.kind === "revoke_links") {
          for (const inv of w.invites)
            if (inv.fromNodeId === e.nodeId && inv.status === "open") inv.status = "revoked";
        }
        expect(e.kind).not.toBe("whisper"); // FR-CURSE-019
      }
      return;
    }
    case "ghost": {
      const sender = w.nodeAt(a.n);
      if (sender === undefined || canCreateGhostLink(sender, 0, 0) !== null) return;
      const ancestors = w.pathPlayers(sender);
      const joiner =
        a.ancestor === null ? w.player(a.p) : ancestors[a.ancestor % ancestors.length]!;
      const code = checkGhostJoin({
        linkExpiresAt: new Date(w.nowMs + 30 * DAY_MS),
        senderPlayerId: sender.playerId,
        joinerId: joiner,
        joinerHasActive: w.activeOf(joiner).length > 0,
        ancestorPlayerIds: ancestors,
        now: w.now,
      });
      if (ancestors.includes(joiner)) expect(code).not.toBeNull();
      if (code !== null) return;
      const r = createNode({
        kind: "ghost",
        id: w.nextId(),
        playerId: joiner,
        parent: sender,
        now: w.now,
      });
      expect(r.ok).toBe(true);
      if (r.ok) w.put(r.state);
      return;
    }
    case "tick":
      w.nowMs += a.ms;
      return;
    case "sweep": {
      for (const n of w.nodes.values()) {
        if (isActiveState(n.state) && w.nowMs >= n.deadlineAt.getTime()) {
          const r = nodeReducer(n, { type: "deadline" }, { now: w.now });
          expect(r.ok).toBe(true);
          if (r.ok) w.put(r.state);
        }
      }
      for (const inv of w.invites)
        if (inv.status === "open" && w.nowMs >= inv.expiresAt.getTime()) inv.status = "expired";
      return;
    }
  }
}

describe("the forest (multi-player histories)", () => {
  it("P-CORE-a/b/c/d hold after every step for 1–200 players", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        fc.array(actionArb, { maxLength: 120 }),
        (players, actions) => {
          const w = new World(players);
          for (const a of actions) {
            step(w, a);
            expect(checkForest([...w.nodes.values()])).toEqual([]);
          }
        },
      ),
    );
  });

  it("checkForest reports broken invariants", () => {
    const root = createNode({ kind: "root", id: "a", playerId: "p1", parent: null, now: T0 });
    if (!root.ok) throw new Error("setup");
    const bad: NodeRecord = {
      ...root.state,
      id: "b",
      parentId: "a",
      depth: 3,
      path: ["a", "b"],
      passesUsed: 2,
    };
    const twin: NodeRecord = { ...root.state, id: "c" };
    const props = checkForest([root.state, bad, twin]).map((v) => v.property);
    expect(props).toEqual(expect.arrayContaining(["P-CORE-a", "P-CORE-b", "P-CORE-c", "P-CORE-d"]));
  });
});
