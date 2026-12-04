// Validates: FR-CURSE-020, P-CORE-h
// Duplicated events: re-sending a clientEventId that was already applied changes nothing.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DAY_MS } from "@sd/contracts";
import type { Effect } from "@sd/contracts";
import { applyOnce } from "./idempotency";
import type { AppliedResults } from "./idempotency";
import { nodeReducer } from "./node";
import type { NodeEvent, NodeRecord } from "./node";
import { recordPass } from "./invite-rules";
import { T0, freshRoot } from "./testkit/fixtures";

type Op = { id: string; op: "pass" | NodeEvent; dtMs: number };

const opArb: fc.Arbitrary<"pass" | NodeEvent> = fc.oneof(
  { arbitrary: fc.constant("pass" as const), weight: 2 },
  { arbitrary: fc.constant({ type: "warm" } as const), weight: 2 },
  { arbitrary: fc.constant({ type: "summon" } as const), weight: 2 },
  { arbitrary: fc.constant({ type: "reached_out" } as const), weight: 2 },
  fc.constantFrom<NodeEvent>(
    { type: "ghost_replied", value: "yes" },
    { type: "ghost_replied", value: "no" },
    { type: "deadline" },
    { type: "rewind", hasOtherActive: false },
    { type: "break" },
  ),
);

function run(ops: readonly Op[]): { node: NodeRecord; effects: Effect[]; appliedIds: Set<string> } {
  const applied: AppliedResults<NodeRecord, Effect> = new Map();
  let node = freshRoot();
  let nowMs = T0.getTime();
  const effects: Effect[] = [];
  const appliedIds = new Set<string>();
  for (const o of ops) {
    nowMs += o.dtMs;
    const now = new Date(nowMs);
    const current = node;
    const r = applyOnce(applied, o.id, () =>
      o.op === "pass" ? recordPass(current) : nodeReducer(current, o.op, { now }),
    );
    if (r.ok && !r.replayed) {
      node = r.state;
      effects.push(...r.effects);
      appliedIds.add(o.id);
    }
  }
  return { node, effects, appliedIds };
}

describe("clientEventId dedupe (P-CORE-h)", () => {
  it("inserting retries of applied events anywhere later yields the same state and effects", () => {
    const base = fc
      .array(
        fc.record({
          op: opArb,
          dtMs: fc.oneof(
            fc.integer({ min: 0, max: 600_000 }),
            fc.integer({ min: 0, max: 8 * DAY_MS }),
          ),
        }),
        { maxLength: 30 },
      )
      .map((xs) =>
        xs.map((x, i) => ({ ...x, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` })),
      );
    fc.assert(
      fc.property(base, fc.array(fc.tuple(fc.nat(), fc.nat()), { maxLength: 20 }), (ops, dupes) => {
        const once = run(ops);
        if (ops.length === 0) return;
        // Insert retries (same id, same event, zero extra time) after their originals.
        const withDupes: Op[] = [...ops];
        for (const [src, offset] of dupes) {
          const original = ops[src % ops.length]!;
          if (!once.appliedIds.has(original.id)) continue;
          const at = withDupes.indexOf(original);
          const insertAt = at + 1 + (offset % (withDupes.length - at));
          withDupes.splice(insertAt, 0, { ...original, dtMs: 0 });
        }
        const twice = run(withDupes);
        expect(twice.node).toEqual(once.node);
        expect(twice.effects).toEqual(once.effects);
        expect(twice.appliedIds).toEqual(once.appliedIds);
      }),
    );
  });
});
