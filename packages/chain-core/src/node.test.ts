// Validates: FR-CURSE-002, FR-CURSE-008, FR-CURSE-009, FR-CURSE-011, FR-CURSE-012, FR-CURSE-014, FR-CURSE-015, FR-CURSE-016, FR-CURSE-017, FR-CURSE-018, FR-CURSE-019, P-CORE-i
import { describe, expect, it } from "vitest";
import { CURSE_MS, DAY_MS } from "@sd/contracts";
import type { NodeState } from "@sd/contracts";
import { createNode, nodeReducer } from "./node";
import type { NodeEvent, NodeRecord } from "./node";
import { B, D, R, RW, S, T0, W, at, drive, freshRoot, mustOk } from "./testkit/fixtures";

const EVENTS: NodeEvent[] = [
  { type: "warm" },
  { type: "summon" },
  { type: "reached_out" },
  { type: "ghost_replied", value: "yes" },
  { type: "deadline" },
  { type: "rewind", hasOtherActive: false },
  { type: "break" },
];

// Expected target state per (state, event) for the canonical nodes below; null = illegal (T14).
const MATRIX: Record<NodeState, (NodeState | null)[]> = {
  //          warm        summon      reached_out ghost_rep  deadline   rewind     break
  received: ["warmed", null, null, null, "lapsed", null, "broken"],
  warmed: [null, "summoned", null, null, "lapsed", null, "broken"],
  summoned: [null, null, "lifted", null, "lapsed", null, "broken"],
  lifted: [null, null, null, "lifted", null, null, null],
  lapsed: [null, null, null, null, null, "rewound", null],
  rewound: [null, "rewound", null, null, "lapsed", null, "broken"],
  broken: [null, null, null, null, null, null, null],
};

function canonical(): Record<NodeState, NodeRecord> {
  const root = freshRoot();
  return {
    received: drive(root, ["pass"]).node, // pass 1 made, so `warm` is allowed
    warmed: drive(root, ["pass", W]).node,
    summoned: drive(root, ["pass", W, S]).node,
    lifted: drive(root, ["pass", W, S, R]).node,
    lapsed: drive(root, ["pass", W, D]).node,
    rewound: drive(root, ["pass", W, D, RW]).node, // warmed_at kept, summoned_at null
    broken: drive(root, [B]).node,
  };
}

describe("nodeReducer: every (state, event) pair", () => {
  const nodes = canonical();
  for (const [state, row] of Object.entries(MATRIX) as [NodeState, (NodeState | null)[]][]) {
    EVENTS.forEach((event, i) => {
      const expected = row[i];
      it(`${state} + ${event.type} → ${expected ?? "illegal_transition"}`, () => {
        const node = nodes[state];
        const now =
          event.type === "ghost_replied" && node.liftedAt
            ? new Date(node.liftedAt.getTime() + DAY_MS)
            : new Date(node.deadlineAt.getTime() + 60_000);
        const before = structuredClone(node);
        const r = nodeReducer(Object.freeze(node), event, { now });
        expect(node).toEqual(before);
        if (expected === null) expect(r).toEqual({ ok: false, code: "illegal_transition" });
        else {
          expect(r.ok).toBe(true);
          if (r.ok) expect(r.state.state).toBe(expected);
        }
      });
    });
  }
});

describe("nodeReducer: guards and effects", () => {
  it("T4 needs pass 1 first (FR-CURSE-009)", () => {
    const r = nodeReducer(freshRoot(), { type: "warm" }, { now: at(60_000) });
    expect(r).toEqual({ ok: false, code: "illegal_transition" });
  });

  it("T5 warms a rewound tape once, staying rewound", () => {
    const { node, now } = drive(freshRoot(), ["pass", D, RW]);
    expect(node.warmedAt).toBeNull();
    const warmed = mustOk(nodeReducer(node, { type: "warm" }, { now }));
    expect(warmed.state).toBe("rewound");
    expect(warmed.warmedAt).toEqual(now);
    expect(nodeReducer(warmed, { type: "warm" }, { now })).toEqual({
      ok: false,
      code: "illegal_transition",
    });
  });

  it("T7 needs warmed_at in rewound; T9 needs warmed_at and summoned_at", () => {
    const cold = drive(freshRoot(), [D, RW]);
    expect(nodeReducer(cold.node, { type: "summon" }, { now: cold.now }).ok).toBe(false);
    const warm = drive(freshRoot(), ["pass", W, D, RW]);
    expect(nodeReducer(warm.node, { type: "reached_out" }, { now: warm.now }).ok).toBe(false);
    const summoned = mustOk(nodeReducer(warm.node, { type: "summon" }, { now: warm.now }));
    expect(summoned.state).toBe("rewound");
    const lifted = mustOk(nodeReducer(summoned, { type: "reached_out" }, { now: warm.now }));
    expect(lifted.state).toBe("lifted");
    expect(lifted.liftedAt).toEqual(warm.now);
    expect(lifted.reachedOutAt).toEqual(warm.now);
  });

  it("T8 records reached_out_at = lifted_at = now and emits reached_out", () => {
    const { node, now } = drive(freshRoot(), ["pass", W, S]);
    const r = nodeReducer(node, { type: "reached_out" }, { now });
    expect(r.ok && r.state).toMatchObject({ state: "lifted", liftedAt: now, reachedOutAt: now });
    expect(r.ok && r.effects).toEqual([{ kind: "analytics", type: "reached_out" }]);
  });

  it("T10 accepts yes/not_yet/no for 30 days after the lift, then refuses", () => {
    const { node } = drive(freshRoot(), ["pass", W, S, R]);
    const lift = node.liftedAt!.getTime();
    for (const value of ["yes", "not_yet", "no"] as const) {
      const r = nodeReducer(
        node,
        { type: "ghost_replied", value },
        { now: new Date(lift + 30 * DAY_MS) },
      );
      expect(r.ok && r.state.ghostReplied).toBe(value);
    }
    const late = nodeReducer(
      node,
      { type: "ghost_replied", value: "yes" },
      { now: new Date(lift + 30 * DAY_MS + 1) },
    );
    expect(late).toEqual({ ok: false, code: "illegal_transition" });
  });

  it("T11 refuses before the deadline and lapses at it (FR-CURSE-015)", () => {
    const node = freshRoot();
    expect(nodeReducer(node, D, { now: new Date(node.deadlineAt.getTime() - 1) }).ok).toBe(false);
    const lapsed = mustOk(nodeReducer(node, D, { now: node.deadlineAt }));
    expect(lapsed).toMatchObject({ state: "lapsed", lapsedAt: node.deadlineAt });
  });

  it("T12 rewinds once, keeps progress, and sets deadline = now + 7 d (FR-CURSE-016, FR-CURSE-017)", () => {
    const { node, now } = drive(freshRoot(), ["pass", W, S, D]);
    expect(nodeReducer(node, { type: "rewind", hasOtherActive: true }, { now }).ok).toBe(false);
    const later = new Date(now.getTime() + 2 * DAY_MS);
    const rewound = mustOk(nodeReducer(node, RW, { now: later }));
    expect(rewound).toMatchObject({
      state: "rewound",
      rewindsUsed: 1,
      warmedAt: node.warmedAt,
      summonedAt: node.summonedAt,
      deadlineAt: new Date(later.getTime() + CURSE_MS),
    });
    const lapsedAgain = mustOk(nodeReducer(rewound, D, { now: rewound.deadlineAt }));
    expect(nodeReducer(lapsedAgain, RW, { now: rewound.deadlineAt })).toEqual({
      ok: false,
      code: "illegal_transition",
    });
  });

  it("T13 breaks any active state and revokes links; never notifies anyone (FR-CURSE-018/019)", () => {
    for (const steps of [[], ["pass", W], ["pass", W, S], ["pass", D, RW]] as const) {
      const { node, now } = drive(freshRoot(), steps);
      const r = nodeReducer(node, B, { now });
      expect(r.ok && r.state.state).toBe("broken");
      expect(r.ok && r.effects).toEqual([
        { kind: "analytics", type: "broken" },
        { kind: "revoke_links", nodeId: node.id },
      ]);
    }
    const lapsed = drive(freshRoot(), [D]);
    const r = nodeReducer(lapsed.node, D, { now: new Date(lapsed.now.getTime() + DAY_MS) });
    expect(r.ok).toBe(false);
  });

  it("refuses a different actor", () => {
    const r = nodeReducer(freshRoot(), B, { now: T0, actor: "p-someone-else" });
    expect(r).toEqual({ ok: false, code: "forbidden" });
  });
});

describe("createNode (T1/T2/T3 and the ghost edge)", () => {
  it("root: depth 0, path [id], rootId = id, deadline = now + 7 d (FR-CURSE-008)", () => {
    const r = createNode({
      kind: "root",
      id: "a",
      playerId: "p",
      parent: null,
      now: T0,
      orphanRestart: true,
    });
    expect(r.ok && r.state).toMatchObject({
      edge: "root",
      depth: 0,
      path: ["a"],
      rootId: "a",
      parentId: null,
      state: "received",
      deadlineAt: new Date(T0.getTime() + CURSE_MS),
      isDemo: false,
    });
    expect(r.ok && r.effects).toEqual([{ kind: "analytics", type: "orphan_restart" }]);
  });

  it("claim: depth = parent + 1, path = parent path + id (FR-CURSE-002)", () => {
    const parent = freshRoot("a", "p1");
    const child = mustOk(
      createNode({ kind: "claim", id: "b", playerId: "p2", parent, now: at(1) }),
    );
    const grandchild = mustOk(
      createNode({ kind: "claim", id: "c", playerId: "p3", parent: child, now: at(2) }),
    );
    expect(grandchild).toMatchObject({
      edge: "pass",
      depth: 2,
      path: ["a", "b", "c"],
      rootId: "a",
      parentId: "b",
    });
  });

  it("ghost edge hangs under the sender's node; demo is closed under descent", () => {
    const parent = freshRoot("a", "p1");
    expect(
      mustOk(createNode({ kind: "ghost", id: "g", playerId: "p2", parent, now: T0 })),
    ).toMatchObject({
      edge: "ghost",
      depth: 1,
    });
    const reel = mustOk(
      createNode({ kind: "demo", id: "reel", playerId: "team", parent: null, now: T0 }),
    );
    expect(reel).toMatchObject({ edge: "demo", isDemo: true, depth: 0 });
    const visitor = mustOk(
      createNode({ kind: "demo", id: "v", playerId: "pv", parent: reel, now: T0 }),
    );
    const passOn = mustOk(
      createNode({ kind: "claim", id: "w", playerId: "pw", parent: visitor, now: T0 }),
    );
    expect(passOn.isDemo).toBe(true);
  });

  it("refuses malformed shapes", () => {
    expect(createNode({ kind: "claim", id: "b", playerId: "p", parent: null, now: T0 }).ok).toBe(
      false,
    );
    const parent = freshRoot("a");
    expect(createNode({ kind: "root", id: "b", playerId: "p", parent, now: T0 }).ok).toBe(false);
    expect(createNode({ kind: "claim", id: "a", playerId: "p", parent, now: T0 }).ok).toBe(false);
  });
});
