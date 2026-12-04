// Validates: FR-CURSE-020, P-CORE-h
import { describe, expect, it } from "vitest";
import { applyOnce, dedupeKey } from "./idempotency";
import type { AppliedResults } from "./idempotency";
import { nodeReducer } from "./node";
import type { NodeRecord } from "./node";
import type { Effect } from "@sd/contracts";
import { S, W, drive, freshRoot } from "./testkit/fixtures";

describe("applyOnce", () => {
  it("an offline retry of 'I sent it' lifts once and replays without effects", () => {
    const { node, now } = drive(freshRoot(), ["pass", W, S]);
    const applied: AppliedResults<NodeRecord, Effect> = new Map();
    const key = dedupeKey(node.playerId, "c0ffee00-0000-4000-8000-000000000001");
    let calls = 0;
    const lift = (n: NodeRecord) => () => {
      calls++;
      return nodeReducer(n, { type: "reached_out" }, { now });
    };
    const first = applyOnce(applied, key, lift(node));
    expect(first.ok && first.replayed).toBe(false);
    const lifted = first.ok ? first.state : node;
    const retry = applyOnce(applied, key, lift(lifted));
    expect(retry).toMatchObject({ ok: true, replayed: true, effects: [] });
    expect(retry.ok && retry.state).toEqual(lifted);
    expect(calls).toBe(1);
  });

  it("does not store failures", () => {
    const applied: AppliedResults<NodeRecord, Effect> = new Map();
    const r = applyOnce(applied, "k", () =>
      nodeReducer(freshRoot(), { type: "summon" }, { now: new Date("2026-12-04T00:00:00Z") }),
    );
    expect(r).toMatchObject({ ok: false, code: "illegal_transition", replayed: false });
    expect(applied.size).toBe(0);
  });
});
