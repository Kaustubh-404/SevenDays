// Validates: FR-ENGINE-001, FR-G-RW-002
import { describe, expect, it } from "vitest";
import { createRng, hashString } from "./rng";

describe("seeded PRNG", () => {
  it("is deterministic per seed and differs across seeds", () => {
    const a = createRng("room-1");
    const b = createRng("room-1");
    const xs = Array.from({ length: 20 }, () => a.next());
    expect(Array.from({ length: 20 }, () => b.next())).toEqual(xs);
    expect(createRng("room-2").next()).not.toBe(xs[0]);
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
  });
  it("stays in range", () => {
    const r = createRng(123);
    for (let i = 0; i < 2000; i++) {
      const x = r.next();
      expect(x >= 0 && x < 1).toBe(true);
      const n = r.between(400, 1200);
      expect(n >= 400 && n <= 1200 && Number.isInteger(n)).toBe(true);
      expect(r.int(7)).toBeLessThan(7);
    }
    expect(r.shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(() => r.pick([])).toThrow();
    expect(r.weighted(["a", "b"], [0, 1])).toBe("b");
  });
});
