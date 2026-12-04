// Validates: FR-CANDLE-007, FR-WALL-007
import { describe, expect, it } from "vitest";
import { puppetLook } from "./ShadowPuppet";

describe("puppetLook", () => {
  it("is sharp and present at a full flame", () => {
    expect(puppetLook(100)).toEqual({ blur: 2, opacity: 0.6 });
  });

  it("is soft and faint at no flame", () => {
    expect(puppetLook(0)).toEqual({ blur: 6, opacity: 0.15 });
  });

  it("is linear in between", () => {
    expect(puppetLook(50)).toEqual({ blur: 4, opacity: 0.375 });
  });

  it("clamps out-of-range and non-finite flames", () => {
    expect(puppetLook(250)).toEqual(puppetLook(100));
    expect(puppetLook(-10)).toEqual(puppetLook(0));
    expect(puppetLook(Number.NaN)).toEqual(puppetLook(0));
  });

  it("sharpens and brightens as the flame grows", () => {
    let prev = puppetLook(0);
    for (let f = 1; f <= 100; f++) {
      const cur = puppetLook(f);
      expect(cur.blur).toBeLessThanOrEqual(prev.blur);
      expect(cur.opacity).toBeGreaterThanOrEqual(prev.opacity);
      expect(cur.blur).toBeGreaterThanOrEqual(2);
      expect(cur.blur).toBeLessThanOrEqual(6);
      prev = cur;
    }
  });
});
