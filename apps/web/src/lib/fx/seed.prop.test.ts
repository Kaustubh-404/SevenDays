// Validates: FR-WALL-007 | UIP-06 (ui-overhaul design.md)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedBounce, seedRotation } from "./seed";

describe("UIP-06 seeded variation is bounded and stable", () => {
  it("rotation within ±max, bounce within 20–80, same value every call", () => {
    fc.assert(
      fc.property(fc.string(), fc.constantFrom(2, 3), (id, max) => {
        const r = seedRotation(id, max);
        expect(Math.abs(r)).toBeLessThanOrEqual(max);
        expect(seedRotation(id, max)).toBe(r);
        const b = seedBounce(id);
        expect(b).toBeGreaterThanOrEqual(20);
        expect(b).toBeLessThanOrEqual(80);
        expect(seedBounce(id)).toBe(b);
      }),
    );
  });
});
