// Validates: FR-GHOST-003, FR-GHOST-004 | UIP-05 (ui-overhaul design.md; UI-H3-01…05)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { at, stepsOf, validateTimeline } from "../timeline";
import { H3, H3_HEART, H3_HEART_SCALE, H3_POOL_VW, H3_SPARKS, H3_STAGGER_MS, withoutGestureCues } from "./h3";

describe("UIP-05 H3 matches the brief and respects the flash budget", () => {
  it("full and Calm variants are valid", () => {
    expect(validateTimeline(H3.full)).toEqual([]);
    expect(validateTimeline(H3.calm, { calm: true })).toEqual([]);
    expect(validateTimeline(H3_HEART.full)).toEqual([]);
    expect(validateTimeline(H3_HEART.calm, { calm: true })).toEqual([]);
  });

  it("totals and beats match the brief to the millisecond", () => {
    expect(H3.full.total).toBe(2000);
    expect(H3.calm.total).toBe(200);
    expect(at(H3.full, "match")).toBe(0);
    expect(H3.full.steps.find((s) => s.target === "match")!.ms).toBe(150);
    expect(at(H3.full, "flame")).toBe(150);
    expect(at(H3.full, "pool")).toBe(150);
    const pool = H3.full.steps.find((s) => s.target === "pool")!;
    expect(pool.at + pool.ms).toBe(900);
    const choices = H3.full.steps.find((s) => s.target === "choices")!;
    expect([choices.at, choices.at + choices.ms]).toEqual([900, 2000]);
    expect(H3_POOL_VW).toEqual({ unlit: 8, lit: 35 });
    expect(H3_STAGGER_MS).toBe(80);
    expect(stepsOf(H3.full, "sound").map((s) => s.cue)).toEqual(["matchStrike"]);
    expect(stepsOf(H3.full, "haptic").map((s) => s.pattern)).toEqual([15]);
    expect(H3.calm.steps.find((s) => s.target === "lit")!.ms).toBe(200);
  });

  it("It made my day: 1 → 1.15 → 1 over 300 ms, six sparks, haptic 10,40,10", () => {
    expect(H3_HEART.full.total).toBe(300);
    expect([...H3_HEART_SCALE]).toEqual([1, 1.15, 1]);
    expect(H3_SPARKS).toBe(6);
    expect(stepsOf(H3_HEART.full, "haptic").map((s) => s.pattern)).toEqual([[10, 40, 10]]);
  });

  it("the gesture cues are stripped exactly once and nothing else changes", () => {
    fc.assert(
      fc.property(fc.constantFrom(H3, H3_HEART), fc.boolean(), (hero, calm) => {
        const t = calm ? hero.calm : hero.full;
        const out = calm ? withoutGestureCues(hero).calm : withoutGestureCues(hero).full;
        expect(out.total).toBe(t.total);
        expect(out.steps.some((s) => s.at === 0 && (s.kind === "sound" || s.kind === "haptic"))).toBe(false);
        expect(out.steps.length).toBe(t.steps.filter((s) => !(s.at === 0 && (s.kind === "sound" || s.kind === "haptic"))).length);
        expect(validateTimeline(out, { calm })).toEqual([]);
      }),
    );
  });
});
