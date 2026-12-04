// Validates: FR-G-COFFIN-002, FR-G-COFFIN-003, FR-A11Y-003 | UIP-05 (ui-overhaul design.md; brief §5 H6)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { at, stepsOf, validateTimeline } from "../timeline";
import {
  DROP_FALL_MS,
  DROP_SETTLE_MS,
  H6,
  H6_DROP,
  WIN_STAGGER_MS,
  gravityEasing,
  linearStops,
} from "./h6";

describe("UIP-05 H6 matches the brief and respects the flash budget", () => {
  it("both tables are valid in both variants", () => {
    for (const hero of [H6, H6_DROP]) {
      expect(validateTimeline(hero.full)).toEqual([]);
      expect(validateTimeline(hero.calm, { calm: true })).toEqual([]);
    }
  });

  it("the drop: 350 ms fall, one 80 ms settle, the knock and haptic 8 at impact; Calm is a 120 ms fade", () => {
    const f = H6_DROP.full;
    expect(DROP_FALL_MS).toBe(350);
    expect(DROP_SETTLE_MS).toBe(80);
    expect(f.total).toBe(430);
    expect(at(f, "knock")).toBe(350);
    expect(stepsOf(f, "haptic")).toEqual([expect.objectContaining({ at: 350, pattern: 8 })]);
    expect(stepsOf(f, "sound").map((s) => s.cue)).toEqual(["coffinDrop"]);
    expect(H6_DROP.calm.total).toBe(120);
  });

  it("the win: dim 0–200, four lids from 200 with a 120 ms stagger ending by 800, thread and board 800–1300, then the candle", () => {
    const f = H6.full;
    const dim = f.steps.find((s) => s.target === "dim");
    expect(dim).toMatchObject({ at: 0, ms: 200 });
    const lids = f.steps.filter((s) => s.target.startsWith("lid-"));
    expect(lids.map((s) => s.at)).toEqual([200, 320, 440, 560]);
    expect(WIN_STAGGER_MS).toBe(120);
    for (const s of lids) expect(s.at + s.ms).toBeLessThanOrEqual(800);
    expect(at(f, "thread")).toBe(800);
    const board = f.steps.find((s) => s.target === "board");
    expect(board && board.at + board.ms).toBe(1300);
    expect(at(f, "candle")).toBe(1300);
    expect(stepsOf(f, "flash")).toEqual([]);
    expect(H6.calm.total).toBe(120);
  });

  it("gravityEasing is a valid linear(): starts at 0, ends at 1, never decreases", () => {
    fc.assert(
      fc.property(fc.integer({ min: -5, max: 64 }), (n) => {
        const stops = linearStops(gravityEasing(n));
        expect(stops.length).toBeGreaterThanOrEqual(3);
        expect(stops[0]).toBe(0);
        expect(stops[stops.length - 1]).toBe(1);
        for (let i = 1; i < stops.length; i++)
          expect(stops[i]!).toBeGreaterThanOrEqual(stops[i - 1]!);
        // free fall accelerates: the second half covers more distance than the first
        const mid = stops[Math.floor((stops.length - 1) / 2)]!;
        expect(mid).toBeLessThan(0.5);
      }),
    );
  });
});
