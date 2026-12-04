// Validates: FR-SPREAD-003, FR-SPREAD-005 | UIP-05 (ui-overhaul design.md; brief §5 H7)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { at, stepsOf, validateTimeline } from "../timeline";
import {
  BURN_MS,
  H7_NODE,
  H7_OPEN,
  H7_REWIND,
  PULLBACK_AT_MS,
  REPLAY_SPEED,
  REW_MAX_MS,
  SPARK_MS,
  handAt,
  replayAfter,
  rewindMs,
} from "./h7";

describe("UIP-05 H7 matches the brief and respects the flash budget", () => {
  it("every table is valid in both variants and has no flash steps", () => {
    for (const hero of [H7_OPEN, H7_NODE, H7_REWIND]) {
      expect(validateTimeline(hero.full)).toEqual([]);
      expect(validateTimeline(hero.calm, { calm: true })).toEqual([]);
      expect(stepsOf(hero.full, "flash")).toEqual([]);
    }
  });

  it("a new node: a 500 ms spark along the tape, then a 300 ms burn; the odometers roll as it catches", () => {
    expect(SPARK_MS).toBe(500);
    expect(BURN_MS).toBe(300);
    const f = H7_NODE.full;
    expect(f.steps.find((s) => s.target === "spark")).toMatchObject({ at: 0, ms: 500 });
    expect(f.steps.find((s) => s.target === "burn")).toMatchObject({ at: 500, ms: 300 });
    expect(at(f, "odometers")).toBe(500);
  });

  it("the opening zooms in first, lights hand to hand, then pulls back", () => {
    const f = H7_OPEN.full;
    expect(at(f, "zoom-in")).toBe(0);
    expect(at(f, "hands")).toBeLessThan(at(f, "pullback"));
    expect(at(f, "pullback")).toBe(PULLBACK_AT_MS);
    // Calm: no flight, no scale.
    expect(H7_OPEN.calm.steps.every((s) => s.kind !== "move" || s.transform === "none")).toBe(true);
  });

  it("for any chain, hands light in order from the seed and all before the pull-back", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), (hands) => {
        let prev = -1;
        for (let i = 0; i < hands; i++) {
          const t = handAt(i, hands);
          expect(t).toBeGreaterThanOrEqual(prev);
          expect(t).toBeLessThan(PULLBACK_AT_MS);
          prev = t;
        }
        expect(handAt(0, hands)).toBe(at(H7_OPEN.full, "hands"));
      }),
    );
  });

  it("for any number of nodes, a tap (full rewind + 4× replay) finishes within 20 s", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10, max: 1_000_000 }),
        fc.integer({ min: 0, max: 30_000 }),
        (n, held) => {
          const full = rewindMs(n);
          expect(full).toBeLessThanOrEqual(REW_MAX_MS);
          expect(full + replayAfter(full)).toBeLessThanOrEqual(20_000);
          // Releasing early never replays longer than the rewind took / 4.
          const rewound = Math.min(held, full);
          expect(replayAfter(rewound)).toBeCloseTo(rewound / REPLAY_SPEED);
        },
      ),
    );
    expect(H7_REWIND.full.total).toBeLessThanOrEqual(20_000);
  });
});
