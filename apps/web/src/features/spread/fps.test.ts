// Validates: FR-SPREAD-002, FR-SPREAD-003 | UIP-05
// The Spread's frame budget: 30 fps on the low tier with redraw-on-change only; low and calm never idle-animate;
// the deepest chain for the H7 opening.
import { describe, expect, it } from "vitest";
import { idleAnimates, maxFrames, minFrameMs } from "./fps";
import { deepestChain, type SNode } from "./model";

const node = (
  key: string,
  pk: string | null,
  d: number,
  t: number,
  extra: Partial<SNode> = {},
): SNode => ({
  key,
  id: key.padEnd(10, "x"),
  p: pk,
  d,
  s: "l",
  e: pk ? "p" : "o",
  t,
  lt: t,
  rp: 0,
  v: 0,
  demo: 0,
  pk,
  ...extra,
});

describe("frame budget", () => {
  it("caps the low tier at 30 fps and leaves the others at the display rate", () => {
    expect(minFrameMs("low")).toBeCloseTo(33.33, 1);
    expect(maxFrames("low", 1000, 120)).toBeLessThanOrEqual(31);
    expect(maxFrames("high", 1000, 60)).toBeGreaterThanOrEqual(60);
    expect(maxFrames("high", 1000, 120)).toBeGreaterThan(maxFrames("low", 1000, 120));
    expect(minFrameMs("mid")).toBe(0);
  });
  it("only high and mid animate while idle", () => {
    expect(idleAnimates("low")).toBe(false);
    expect(idleAnimates("calm")).toBe(false);
    expect(idleAnimates("mid")).toBe(true);
    expect(idleAnimates("high")).toBe(true);
  });
});

describe("deepestChain", () => {
  it("walks the deepest real tip back to its seed, skipping demo and broken nodes", () => {
    const nodes = [
      node("a", null, 0, 1),
      node("b", "a", 1, 2),
      node("c", "b", 2, 3),
      node("x", "c", 3, 4, { s: "b" }),
      node("dm", null, 9, 0, { demo: 1 }),
      node("z", null, 0, 5),
    ];
    expect(deepestChain(nodes)).toEqual(["a", "b", "c"]);
    expect(deepestChain([])).toEqual([]);
  });
});
