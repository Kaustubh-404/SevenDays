// Validates: FR-CANDLE-008, FR-A11Y-003 | UIP-04 (ui-overhaul design.md)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { candleState } from "@sd/haunt-core";
import { candleLook, candleName } from "./Candle";

describe("UIP-04 the candle shows its band, and its number only to screen readers", () => {
  it("height = flame/100, the band is candleState(flame), the name carries the band word and the value", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 100, noNaN: true }), fc.constantFrom("Kavya", "Meera 🌸", undefined), (flame, name) => {
        const band = candleState(flame);
        const look = candleLook(flame, band);
        expect(look.height).toBeCloseTo(flame / 100, 10);
        expect(look.light).toBeGreaterThan(0);
        expect(look.light).toBeLessThanOrEqual(1);
        const sentence = candleName(band, flame, name);
        expect(sentence).toContain(String(Math.floor(flame)));
        expect(sentence.toLowerCase()).toContain(band);
        if (name) expect(sentence).toContain(name);
      }),
    );
  });
  it("ghosting has a cold wick and barely any light; lit is steady", () => {
    expect(candleLook(10, "ghosting").wick).toBe("cold");
    expect(candleLook(90, "lit").motion).toBe("steady");
    expect(candleLook(60, "flickering").motion).toBe("flicker");
    expect(candleLook(30, "embers").motion).toBe("breathe");
  });
});
