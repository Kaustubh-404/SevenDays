// Validates: FR-TAPE-002, FR-TAPE-006 | UIP-05
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FlashLimiter } from "../../../components/tape/flash-limiter";
import { validateTimeline } from "../timeline";
import { H1, H1_ACCEPT, H1_CAPTION_AT, H1_CAPTION_MS, H1_SLIP_AT } from "./h1";

describe("UIP-05 H1 matches the brief", () => {
  it("both variants validate", () => {
    expect(validateTimeline(H1.full)).toEqual([]);
    expect(validateTimeline(H1.calm, { calm: true })).toEqual([]);
  });
  it("the brief's times", () => {
    const at = (t: string) => H1.full.steps.find((s) => s.target === t)!;
    expect(at("cassette")).toMatchObject({ at: 0, ms: 180 });
    expect(at("clunk")).toMatchObject({ at: 180, cue: "cassetteClunk" });
    expect(at("seat-haptic").pattern).toBe(25);
    expect(at("static")).toMatchObject({ at: 180, ms: 300 });
    expect(at("tracking")).toMatchObject({ at: 700, ms: 600 });
    expect(at("odometer")).toMatchObject({ at: 1300, ms: 600 });
    expect(at("tick-haptic").pattern).toEqual([5, 40, 5, 40, 5]);
    expect([...H1_CAPTION_AT]).toEqual([1900, 3600, 5300, 7000]);
    expect(H1_CAPTION_AT[3] + H1_CAPTION_MS).toBe(H1_SLIP_AT);
    expect(H1.full.total).toBe(8700);
    expect(H1_ACCEPT).toEqual({ from: 1.08, ms: 120, pattern: 40 });
    expect(H1.calm.steps.some((s) => s.target === "captions")).toBe(true);
  });
  it("its flash steps pass FlashLimiter from any start offset", () => {
    const flashes = H1.full.steps.filter((s) => s.kind === "flash").map((s) => s.at);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000 }), (t0) => {
        const lim = new FlashLimiter();
        expect(flashes.every((a) => lim.tryAdmit(t0 + a))).toBe(true);
      }),
    );
  });
});
