// Validates: FR-A11Y-002, FR-A11Y-005 | UIP-10 (ui-overhaul design.md)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { stepIndex } from "./SlideSwitch";

const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "Tab", "a"];

describe("UIP-10 SlideSwitch always holds a valid option", () => {
  it("any key sequence keeps the index in range; arrows move exactly one position, wrapping", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 3 }), fc.array(fc.constantFrom(...KEYS), { maxLength: 40 }), (n, keys) => {
        let i = 0;
        for (const k of keys) {
          const next = stepIndex(i, n, k);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThan(n);
          if (k === "ArrowRight" || k === "ArrowDown") expect(next).toBe((i + 1) % n);
          if (k === "ArrowLeft" || k === "ArrowUp") expect(next).toBe((i - 1 + n) % n);
          if (k === "Home") expect(next).toBe(0);
          if (k === "End") expect(next).toBe(n - 1);
          if (k === "Tab" || k === "a") expect(next).toBe(i);
          i = next;
        }
      }),
    );
  });
});
