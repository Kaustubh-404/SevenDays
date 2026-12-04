// Validates: FR-CURSE-009, FR-CURSE-010, FR-CURSE-011, FR-CURSE-012, FR-CURSE-015, FR-CURSE-016, FR-CURSE-017, FR-CURSE-018, FR-CURSE-021, FR-TAPE-008, P-CORE-c, P-CORE-e, P-CORE-f, P-CORE-g, P-CORE-i
// Model-based tests of the curse lifecycle (§6.3) with an injected clock.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CURSE_MS, DAY_MS, GHOST_REPLY_WINDOW_MS } from "@sd/contracts";
import type { NodeState } from "@sd/contracts";
import { nodeReducer } from "./node";
import type { GhostReplyValue, NodeEvent, NodeRecord } from "./node";
import { recordPass } from "./invite-rules";
import { checkForest } from "./invariants";
import { remainingMs, serverOffsetFromDateHeader, stepCountdown } from "./countdown";
import type { CountdownMemo } from "./countdown";
import { T0, freshRoot } from "./testkit/fixtures";

// ------------------------------------------------------------------------------------------------
// The model: the §6.3 table written as data, independent of the reducer's code.

type Model = {
  state: NodeState;
  passes: number;
  warmed: boolean;
  summoned: boolean;
  lifts: number;
  rewinds: 0 | 1;
  deadlineMs: number;
  liftedAtMs: number | null;
  nowMs: number;
  memo: CountdownMemo | null;
};
type Real = { node: NodeRecord };

const ACTIVE: readonly NodeState[] = ["received", "warmed", "summoned", "rewound"];

/** Target state per the table, or null when T14 applies. */
function expectedTo(m: Omit<Model, "memo">, ev: NodeEvent): NodeState | null {
  switch (ev.type) {
    case "warm":
      if (m.state === "received" && m.passes >= 1) return "warmed";
      if (m.state === "rewound" && !m.warmed && m.passes >= 1) return "rewound";
      return null;
    case "summon":
      if (m.state === "warmed") return "summoned";
      if (m.state === "rewound" && m.warmed) return "rewound";
      return null;
    case "reached_out":
      if (m.state === "summoned") return "lifted";
      if (m.state === "rewound" && m.warmed && m.summoned) return "lifted";
      return null;
    case "ghost_replied":
      return m.state === "lifted" &&
        m.liftedAtMs !== null &&
        m.nowMs - m.liftedAtMs <= GHOST_REPLY_WINDOW_MS
        ? "lifted"
        : null;
    case "deadline":
      return ACTIVE.includes(m.state) && m.nowMs >= m.deadlineMs ? "lapsed" : null;
    case "rewind":
      return m.state === "lapsed" && m.rewinds === 0 && !ev.hasOtherActive ? "rewound" : null;
    case "break":
      return ACTIVE.includes(m.state) ? "broken" : null;
  }
}

function modelOf(node: NodeRecord, nowMs: number): Omit<Model, "memo"> {
  return {
    state: node.state,
    passes: node.passesUsed,
    warmed: node.warmedAt !== null,
    summoned: node.summonedAt !== null,
    lifts: node.liftedAt === null ? 0 : 1,
    rewinds: node.rewindsUsed,
    deadlineMs: node.deadlineAt.getTime(),
    liftedAtMs: node.liftedAt?.getTime() ?? null,
    nowMs,
  };
}

/** Invariants that must hold after every command. */
function checkInvariants(m: Model, before: NodeRecord, after: NodeRecord, rewound: boolean) {
  expect(checkForest([after])).toEqual([]);
  expect(after.passesUsed).toBeGreaterThanOrEqual(0);
  expect(after.passesUsed).toBeLessThanOrEqual(3); // P-CORE-c
  expect(m.lifts).toBeLessThanOrEqual(1); // P-CORE-e: never lifted twice
  expect([0, 1]).toContain(after.rewindsUsed); // P-CORE-f
  if (!rewound) expect(after.deadlineAt.getTime()).toBe(before.deadlineAt.getTime()); // P-CORE-g
  // Progress timestamps are set once and kept (a rewind keeps them too).
  for (const k of ["warmedAt", "summonedAt", "reachedOutAt", "liftedAt", "brokenAt"] as const) {
    if (before[k] !== null) expect(after[k]).not.toBeNull();
  }
  for (const k of ["warmedAt", "reachedOutAt", "liftedAt", "brokenAt"] as const) {
    if (before[k] !== null) expect(after[k]).toEqual(before[k]);
  }
}

class EventCmd implements fc.Command<Model, Real> {
  constructor(
    readonly ev: NodeEvent,
    readonly jumpToDeadline = false,
  ) {}
  check(): boolean {
    return true;
  }
  run(m: Model, r: Real): void {
    if (this.jumpToDeadline && m.nowMs < m.deadlineMs) m.nowMs = m.deadlineMs;
    const before = r.node;
    const frozen = Object.freeze({ ...before });
    const snapshot = structuredClone(before);
    const to = expectedTo(m, this.ev);
    const res = nodeReducer(frozen, this.ev, { now: new Date(m.nowMs) });
    expect(frozen).toEqual(snapshot);
    if (to === null) {
      expect(res).toEqual({ ok: false, code: "illegal_transition" }); // P-CORE-i
      checkInvariants(m, before, before, false);
      return;
    }
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const after = res.state;
    expect(after.state).toBe(to);
    // Update the model.
    if (this.ev.type === "warm") m.warmed = true;
    if (this.ev.type === "summon") m.summoned = true;
    if (this.ev.type === "reached_out") {
      // P-CORE-e: only through summoned, or rewound with both timestamps.
      expect(m.state === "summoned" || (m.state === "rewound" && m.warmed && m.summoned)).toBe(
        true,
      );
      m.lifts++;
      m.liftedAtMs = m.nowMs;
    }
    if (this.ev.type === "rewind") {
      expect(m.state).toBe("lapsed"); // P-CORE-f
      expect(m.rewinds).toBe(0);
      m.rewinds = 1;
      m.deadlineMs = m.nowMs + CURSE_MS;
      expect(after.deadlineAt.getTime()).toBe(m.deadlineMs);
    }
    m.state = to;
    r.node = after;
    checkInvariants(m, before, after, this.ev.type === "rewind");
  }
  toString(): string {
    return `${JSON.stringify(this.ev)}${this.jumpToDeadline ? "@deadline" : ""}`;
  }
}

class PassCmd implements fc.Command<Model, Real> {
  check(): boolean {
    return true;
  }
  run(m: Model, r: Real): void {
    const before = r.node;
    const allowed =
      m.passes < 3 &&
      ((m.passes === 0 && (m.state === "received" || m.state === "rewound")) ||
        (m.passes >= 1 && m.state === "lifted"));
    const res = recordPass(before);
    if (!allowed) {
      expect(res).toEqual({ ok: false, code: m.passes >= 3 ? "pass_limit" : "illegal_transition" });
      return;
    }
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // P-CORE-c: pass 1 only before summoned; passes 2–3 only after lifted.
    if (m.passes === 0) expect(m.summoned).toBe(false);
    else expect(m.state).toBe("lifted");
    m.passes++;
    expect(res.state.passesUsed).toBe(m.passes);
    r.node = res.state;
    checkInvariants(m, before, res.state, false);
  }
  toString(): string {
    return "pass";
  }
}

/** Advances server time and renders the countdown on a skewed device (P-CORE-g). */
class TickCmd implements fc.Command<Model, Real> {
  constructor(
    readonly dtMs: number,
    readonly skewMs: number,
  ) {}
  check(): boolean {
    return true;
  }
  run(m: Model, r: Real): void {
    const prevRaw = remainingMs(r.node.deadlineAt, new Date(m.nowMs), 0);
    m.nowMs += this.dtMs;
    const raw = remainingMs(r.node.deadlineAt, new Date(m.nowMs), 0);
    expect(raw).toBeLessThanOrEqual(prevRaw); // server-side remaining never increases
    const device = new Date(m.nowMs + this.skewMs);
    const offset = serverOffsetFromDateHeader(new Date(m.nowMs).toUTCString(), device);
    const next = stepCountdown(m.memo, r.node.deadlineAt, device, offset);
    if (m.memo !== null && m.memo.deadlineMs === next.deadlineMs) {
      expect(next.shownMs).toBeLessThanOrEqual(m.memo.shownMs);
    }
    // The shown value is within the Date header's 1 s resolution of the true remaining time.
    expect(Math.abs(next.shownMs - raw)).toBeLessThanOrEqual(1000);
    m.memo = next;
  }
  toString(): string {
    return `tick(${this.dtMs}, skew ${this.skewMs})`;
  }
}

const replyArb: fc.Arbitrary<GhostReplyValue> = fc.constantFrom("yes", "not_yet", "no");
const commandArbs = [
  fc.constant(new PassCmd()),
  fc.constant(new EventCmd({ type: "warm" })),
  fc.constant(new EventCmd({ type: "summon" })),
  fc.constant(new EventCmd({ type: "reached_out" })),
  replyArb.map((value) => new EventCmd({ type: "ghost_replied", value })),
  fc.boolean().map((jump) => new EventCmd({ type: "deadline" }, jump)),
  fc.boolean().map((other) => new EventCmd({ type: "rewind", hasOtherActive: other })),
  fc.constant(new EventCmd({ type: "break" })),
  fc
    .tuple(
      fc.oneof(fc.integer({ min: 0, max: 3_600_000 }), fc.integer({ min: 0, max: 12 * DAY_MS })),
      fc.integer({ min: -2 * 3_600_000, max: 2 * 3_600_000 }),
    )
    .map(([dt, skew]) => new TickCmd(dt, skew)),
];

describe("curse lifecycle (model-based)", () => {
  it("P-CORE-c/e/f/g/i: the reducer matches the §6.3 table for any command sequence", () => {
    fc.assert(
      fc.property(fc.commands(commandArbs, { maxCommands: 60 }), (cmds) => {
        const node = freshRoot("n-1", "p-1", T0);
        const setup = () => ({
          model: { ...modelOf(node, T0.getTime()), memo: null } satisfies Model,
          real: { node },
        });
        fc.modelRun(setup, cmds);
      }),
    );
  });
});

// ------------------------------------------------------------------------------------------------
// P-CORE-i over reachable nodes: every (state, event) pair, with random guard inputs.

type WalkStep = { op: "pass" | NodeEvent; dtMs: number };
const eventArb: fc.Arbitrary<NodeEvent> = fc.oneof(
  fc.constant({ type: "warm" } as const),
  fc.constant({ type: "summon" } as const),
  fc.constant({ type: "reached_out" } as const),
  replyArb.map((value) => ({ type: "ghost_replied", value }) as const),
  fc.constant({ type: "deadline" } as const),
  fc.boolean().map((hasOtherActive) => ({ type: "rewind", hasOtherActive }) as const),
  fc.constant({ type: "break" } as const),
);
// Biased towards progress so walks reach every state, with small and large clock steps.
const walkArb = fc.array(
  fc.record({
    op: fc.oneof(
      { arbitrary: fc.constant("pass" as const), weight: 2 },
      { arbitrary: fc.constant({ type: "warm" } as const), weight: 2 },
      { arbitrary: fc.constant({ type: "summon" } as const), weight: 2 },
      { arbitrary: fc.constant({ type: "reached_out" } as const), weight: 2 },
      { arbitrary: fc.constant({ type: "deadline" } as const), weight: 2 },
      { arbitrary: fc.constant({ type: "rewind", hasOtherActive: false } as const), weight: 2 },
      { arbitrary: eventArb, weight: 3 },
    ),
    dtMs: fc.oneof(fc.integer({ min: 0, max: 3_600_000 }), fc.integer({ min: 0, max: 9 * DAY_MS })),
  }),
  { maxLength: 25 },
);

describe("illegal pairs (P-CORE-i)", () => {
  it("every illegal (state, event) returns illegal_transition and leaves the node unchanged", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(
        walkArb,
        fc.array(eventArb, { minLength: 7, maxLength: 7 }),
        fc.nat({ max: 40 * DAY_MS }),
        (walk, probes, probeDt) => {
          let node = freshRoot();
          let nowMs = T0.getTime();
          const visited: [NodeRecord, number][] = [[node, nowMs]];
          for (const step of walk as WalkStep[]) {
            nowMs += step.dtMs;
            const r =
              step.op === "pass"
                ? recordPass(node)
                : nodeReducer(node, step.op, { now: new Date(nowMs) });
            if (r.ok) node = r.state;
            visited.push([node, nowMs]);
          }
          for (const [n, t] of visited) {
            for (const ev of probes) {
              const now = t + probeDt;
              const snapshot = structuredClone(n);
              const res = nodeReducer(Object.freeze({ ...n }), ev, { now: new Date(now) });
              const to = expectedTo(modelOf(n, now), ev);
              seen.add(`${n.state}:${ev.type}`);
              if (to === null) expect(res).toEqual({ ok: false, code: "illegal_transition" });
              else expect(res.ok && res.state.state).toBe(to);
              expect(n).toEqual(snapshot);
            }
          }
        },
      ),
      {
        // One pinned walk per hard-to-reach state, so the coverage check below never depends on luck
        // (200 random walks sometimes never reach `lifted`).
        examples: [
          [
            [
              { op: "pass", dtMs: 60_000 },
              { op: { type: "warm" }, dtMs: 60_000 },
              { op: { type: "summon" }, dtMs: 60_000 },
              { op: { type: "reached_out" }, dtMs: 60_000 },
            ],
            [
              { type: "warm" },
              { type: "summon" },
              { type: "reached_out" },
              { type: "deadline" },
              { type: "rewind", hasOtherActive: false },
              { type: "break" },
              { type: "ghost_replied", value: "yes" },
            ],
            0,
          ],
        ],
      },
    );
    // The walks reach every state; the unit matrix pins each pair explicitly.
    const states = new Set([...seen].map((k) => k.split(":")[0]));
    expect([...states].sort()).toEqual([
      "broken",
      "lapsed",
      "lifted",
      "received",
      "rewound",
      "summoned",
      "warmed",
    ]);
  });
});
