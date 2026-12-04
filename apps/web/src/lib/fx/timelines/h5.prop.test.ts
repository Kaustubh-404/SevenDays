// Validates: FR-WALL-001 | UIP-05
// H5 (brief §5): the develop and hang tables are valid, match the brief to the millisecond, and Calm never moves.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { validateTimeline } from "../timeline";
import { H5, H5_DEVELOP_FROM, H5_FLASH_OPACITY, H5_HANG, halveRemaining } from "./h5";

const step = (t: typeof H5.full, target: string) => t.steps.find((s) => s.target === target)!;

describe("UIP-05: H5 Polaroid develop", () => {
  it("full and Calm tables validate (sorted, inside the total, flash budget, Calm has no transforms or flashes)", () => {
    expect(validateTimeline(H5.full)).toEqual([]);
    expect(validateTimeline(H5.calm, { calm: true })).toEqual([]);
    expect(validateTimeline(H5_HANG.full)).toEqual([]);
    expect(validateTimeline(H5_HANG.calm, { calm: true })).toEqual([]);
  });

  it("matches the brief: 60 ms flash at 10%, eject 0–400, develop 400–3400, then caption, then date; Calm is 200 ms", () => {
    expect(step(H5.full, "flash")).toMatchObject({ at: 0, ms: 60, kind: "flash" });
    expect(H5_FLASH_OPACITY).toBe(0.1);
    expect(step(H5.full, "shutter")).toMatchObject({ cue: "polaroidShutter" });
    expect(step(H5.full, "shutter-haptic")).toMatchObject({ pattern: 10 });
    expect(step(H5.full, "eject")).toMatchObject({ at: 0, ms: 400, transform: "translate" });
    expect(step(H5.full, "develop")).toMatchObject({ at: 400, ms: 3000 });
    expect(H5_DEVELOP_FROM).toBe("sepia(.6) saturate(.4) contrast(.8)");
    const caption = step(H5.full, "caption");
    const date = step(H5.full, "date");
    expect(caption.at).toBe(3400);
    expect(date.at).toBeGreaterThanOrEqual(caption.at + caption.ms);
    expect(H5.full.total).toBe(date.at + date.ms);
    expect(H5.calm.total).toBe(200);
    expect(step(H5.calm, "develop")).toMatchObject({ at: 0, ms: 200 });
    expect(H5.calm.steps.some((s) => s.kind === "flash")).toBe(false);
  });

  it("hang: the clip lands with its sound and haptic 20", () => {
    const clip = step(H5_HANG.full, "clip");
    expect(clip).toMatchObject({ kind: "sound", cue: "clip" });
    expect(step(H5_HANG.full, "clip-haptic")).toMatchObject({ at: clip.at, pattern: 20 });
    expect(step(H5_HANG.calm, "clip")).toMatchObject({ cue: "clip" });
  });

  it("a tap or wiggle halves the remaining develop time, for any elapsed time", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e4, max: 1e4, noNaN: true }), (elapsed) => {
        const rest = halveRemaining(elapsed);
        const before = Math.max(0, 3000 - Math.max(0, elapsed));
        expect(rest).toBeCloseTo(before / 2, 9);
        expect(rest).toBeGreaterThanOrEqual(0);
        expect(rest).toBeLessThanOrEqual(1500);
      }),
    );
  });
});
