// Validates: FR-TAPE-005, FR-TAPE-012, FR-A11Y-004 | UIP-03 (ui-overhaul design.md)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decideTier, demote, lower, type Tier, type TierHints } from "./tier";

const hints: fc.Arbitrary<TierHints> = fc.record({
  calm: fc.boolean(),
  saveData: fc.option(fc.boolean(), { nil: undefined }),
  effectiveType: fc.option(fc.constantFrom("slow-2g", "2g", "3g", "4g"), { nil: undefined }),
  deviceMemory: fc.option(fc.constantFrom(0.5, 1, 2, 3, 4, 8, 16), { nil: undefined }),
  cores: fc.option(fc.integer({ min: 1, max: 16 }), { nil: undefined }),
  ios: fc.boolean(),
  coarse: fc.boolean(),
  webgl2: fc.boolean(),
  p50: fc.double({ min: 4, max: 80, noNaN: true }),
  p90: fc.double({ min: 4, max: 120, noNaN: true }),
  battery: fc.option(fc.record({ charging: fc.boolean(), level: fc.double({ min: 0, max: 1, noNaN: true }) }), { nil: undefined }),
});
const RANK: Record<Tier, number> = { high: 0, mid: 1, low: 2, calm: 3 };

describe("UIP-03 tier resolution is safe and never promotes", () => {
  it("calm wins, Save-Data is low, no high without WebGL2", () => {
    fc.assert(
      fc.property(hints, (h) => {
        const t = decideTier(h);
        if (h.calm) expect(t).toBe("calm");
        else {
          expect(t).not.toBe("calm");
          if (h.saveData) expect(t).toBe("low");
          if (!h.webgl2) expect(t).not.toBe("high");
        }
      }),
    );
  });
  it("the governor's demotions are non-increasing, and lower() never raises", () => {
    fc.assert(
      fc.property(fc.constantFrom<Tier>("high", "mid", "low", "calm"), fc.nat(6), (start, steps) => {
        let t = start;
        for (let i = 0; i < steps; i++) {
          const next = demote(t);
          expect(RANK[next]).toBeGreaterThanOrEqual(RANK[t]);
          t = next;
        }
      }),
    );
    fc.assert(
      fc.property(fc.constantFrom<Tier>("high", "mid", "low", "calm"), fc.constantFrom<Tier>("high", "mid", "low", "calm"), (a, b) => {
        expect(RANK[lower(a, b)]).toBe(Math.max(RANK[a], RANK[b]));
      }),
    );
  });
});
