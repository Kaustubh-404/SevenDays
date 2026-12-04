// Test-only helpers (not exported from the package index). Fictional ids and times only.
import { DAY_MS } from "@sd/contracts";
import { createNode, nodeReducer } from "../node";
import type { NodeEvent, NodeRecord } from "../node";
import { recordPass } from "../invite-rules";

/** Day 2, 10:00 IST. */
export const T0 = new Date("2026-12-03T04:30:00Z");
export const at = (ms: number): Date => new Date(T0.getTime() + ms);

export function mustOk<S>(r: { ok: true; state: S } | { ok: false; code: string }): S {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.state;
}

export function freshRoot(id = "n-root", playerId = "p-1", now = T0): NodeRecord {
  return mustOk(createNode({ kind: "root", id, playerId, parent: null, now }));
}

export type Step = "pass" | NodeEvent;

/** Applies steps through the real rules, 1 hour apart; throws if a step is refused. */
export function drive(
  node: NodeRecord,
  steps: readonly Step[],
  start = T0,
): { node: NodeRecord; now: Date } {
  let now = start;
  let cur = node;
  for (const step of steps) {
    now = new Date(now.getTime() + 3600_000);
    if (step === "pass") cur = mustOk(recordPass(cur));
    else {
      if (step.type === "deadline" && now.getTime() < cur.deadlineAt.getTime())
        now = cur.deadlineAt;
      cur = mustOk(nodeReducer(cur, step, { now }));
    }
  }
  return { node: cur, now };
}

export const W = { type: "warm" } as const;
export const S = { type: "summon" } as const;
export const R = { type: "reached_out" } as const;
export const D = { type: "deadline" } as const;
export const B = { type: "break" } as const;
export const RW = { type: "rewind", hasOtherActive: false } as const;

/** One canonical node per state (reached through the real reducer). */
export function canonicalNodes(): Record<NodeRecord["state"], NodeRecord> {
  const root = freshRoot();
  return {
    received: root,
    warmed: drive(root, ["pass", W]).node,
    summoned: drive(root, ["pass", W, S]).node,
    lifted: drive(root, ["pass", W, S, R]).node,
    lapsed: drive(root, ["pass", D]).node,
    rewound: drive(root, ["pass", W, D, RW]).node,
    broken: drive(root, [B]).node,
  };
}

export const DAYS = (n: number): number => n * DAY_MS;
