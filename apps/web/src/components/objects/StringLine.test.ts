// Validates: FR-CANDLE-007, FR-WALL-007
import { describe, expect, it } from "vitest";
import { chunkStrings } from "./StringLine";

describe("chunkStrings", () => {
  it("hangs 2 per string on a phone, keeping order", () => {
    expect(chunkStrings(["a", "b", "c", "d", "e"], 2)).toEqual([["a", "b"], ["c", "d"], ["e"]]);
  });

  it("hangs 4 per string on a laptop", () => {
    expect(chunkStrings([1, 2, 3, 4, 5, 6, 7, 8, 9], 4)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9]]);
  });

  it("returns no strings for no prints", () => {
    expect(chunkStrings([], 2)).toEqual([]);
  });

  it("treats a non-positive, fractional or non-finite count as at least 1", () => {
    expect(chunkStrings(["a", "b"], 0)).toEqual([["a"], ["b"]]);
    expect(chunkStrings(["a", "b", "c"], 2.9)).toEqual([["a", "b"], ["c"]]);
    expect(chunkStrings(["a", "b"], Number.NaN)).toEqual([["a"], ["b"]]);
  });

  it("never loses or reorders a print", () => {
    const items = Array.from({ length: 23 }, (_, i) => i);
    for (const n of [1, 2, 3, 4, 7, 50]) {
      const rows = chunkStrings(items, n);
      expect(rows.flat()).toEqual(items);
      expect(rows.every((r) => r.length >= 1 && r.length <= n)).toBe(true);
    }
  });
});
