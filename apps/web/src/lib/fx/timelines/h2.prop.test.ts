// Validates: FR-CURSE-012, FR-CURSE-013, FR-TAPE-006 | UIP-05
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FlashLimiter } from "../../../components/tape/flash-limiter";
import { POWER_OFF_MS } from "../../../components/objects/TV";
import { validateTimeline } from "../timeline";
import { H2, H2_CALM_MS, H2_TOTAL } from "./h2";

describe("UIP-05 H2 matches the brief", () => {
  it("both variants validate", () => {
    expect(validateTimeline(H2.full)).toEqual([]);
    expect(validateTimeline(H2.calm, { calm: true })).toEqual([]);
  });
  it("the brief's times: 2.4 s, Calm 300 ms", () => {
    expect(H2_TOTAL).toBe(2400);
    expect(H2.full.total).toBe(2400);
    expect(H2.calm.total).toBe(H2_CALM_MS);
    expect(H2_CALM_MS).toBe(300);
    const at = (t: string) => H2.full.steps.find((s) => s.target === t)!;
    expect(at("sent")).toMatchObject({ at: 0 });
    expect(at("tv")).toMatchObject({ at: 0, ms: POWER_OFF_MS });
    expect(at("dark")).toMatchObject({ at: 500, ms: 250 });
    expect(at("match")).toMatchObject({ at: 750, ms: 150 });
    expect(at("candle")).toMatchObject({ at: 900, ms: 400 });
    expect(at("warm")).toMatchObject({ at: 900, ms: 400 });
    expect(at("strike")).toMatchObject({ at: 1300, ms: 250 });
    expect(at("write").at + at("write").ms).toBeLessThanOrEqual(1700);
    expect(at("rewound")).toMatchObject({ at: 1700, ms: 200 });
    expect(at("rewound-haptic").pattern).toEqual([15, 30, 40]);
    expect(at("lifted")).toMatchObject({ at: 1900, ms: 500 });
    expect(at("chime").cue).toBe("liftChime");
    // Silence: no sound starts while the room is dark.
    expect(H2.full.steps.filter((s) => s.kind === "sound" && s.at > 0 && s.at < 750)).toEqual([]);
    // Calm: the chime still plays.
    expect(H2.calm.steps.some((s) => s.kind === "sound" && s.cue === "liftChime")).toBe(true);
  });
  it("its flash steps pass FlashLimiter from any start offset", () => {
    const flashes = H2.full.steps.filter((s) => s.kind === "flash").map((s) => s.at);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000 }), (t0) => {
        const lim = new FlashLimiter();
        expect(flashes.every((a) => lim.tryAdmit(t0 + a))).toBe(true);
      }),
    );
  });
});
