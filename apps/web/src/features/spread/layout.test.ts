// Validates: FR-SPREAD-002 | Property: P-STATS-b
// The radial layout lays out 5,000 nodes inside a CI-safe time budget, places every unbroken node once, keeps demo
// nodes inside the demo reel only (and real nodes out of it), coils long single-child runs and re-attaches the
// subtrees of broken nodes.
import { describe, expect, it } from "vitest";
import {
  COIL_MIN_RUN,
  EDGE_GHOST,
  EDGE_REATTACH,
  RING,
  layoutSpread,
  type LayoutInput,
} from "./layout";

/** Small deterministic PRNG (mulberry32) so the forest is the same on every run. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Forest = {
  nodes: LayoutInput[];
  chainKeys: string[];
  brokenKey: string;
  brokenKids: string[];
};

/** 5,000 nodes: 40 seeds, a random forest, a 40-node single-child chain, a broken node and a 150-node demo reel. */
function syntheticForest(total = 5000): Forest {
  const r = rng(42);
  const nodes: LayoutInput[] = [];
  const states = ["r", "w", "m", "l", "l", "l", "x", "rw"] as const;
  const add = (
    pk: string | null,
    d: number,
    demo: 0 | 1,
    s: LayoutInput["s"] = states[Math.floor(r() * states.length)]!,
  ) => {
    const key = `${demo ? "D" : "N"}${nodes.length.toString(36).padStart(8, "0")}`;
    nodes.push({
      key,
      pk,
      d,
      t: 1_800_000_000 + nodes.length * 60,
      s,
      e: pk === null ? "o" : r() < 0.15 ? "g" : demo ? "d" : "p",
      demo,
    });
    return key;
  };
  // Demo reel: one root, depth ≤ 3.
  const demoRoot = add(null, 0, 1, "l");
  const demoKeys = [demoRoot];
  for (let i = 0; i < 149; i++) {
    const p = demoKeys[Math.floor(r() * demoKeys.length)]!;
    const pd = nodes.find((n) => n.key === p)!.d;
    if (pd >= 3) {
      demoKeys.push(add(demoRoot, 1, 1));
      continue;
    }
    demoKeys.push(add(p, pd + 1, 1));
  }
  // Real forest.
  const real: { key: string; d: number }[] = [];
  for (let i = 0; i < 40; i++) real.push({ key: add(null, 0, 0), d: 0 });
  // A long single-child chain hanging off seed 0.
  const chainKeys: string[] = [];
  let prev = real[0]!;
  for (let i = 0; i < 40; i++) {
    const k = add(prev.key, prev.d + 1, 0, "l");
    chainKeys.push(k);
    prev = { key: k, d: prev.d + 1 };
  }
  // A broken node with three children.
  const brokenParent = real[1]!;
  const brokenKey = add(brokenParent.key, 1, 0, "b");
  const brokenKids = [
    add(brokenKey, 2, 0, "l"),
    add(brokenKey, 2, 0, "r"),
    add(brokenKey, 2, 0, "x"),
  ];
  for (const k of brokenKids) real.push({ key: k, d: 2 });
  while (nodes.length < total) {
    const p = real[Math.floor(Math.pow(r(), 0.7) * real.length)]!;
    real.push({ key: add(p.key, p.d + 1, 0), d: p.d + 1 });
  }
  return { nodes, chainKeys, brokenKey, brokenKids };
}

describe("layoutSpread", () => {
  const forest = syntheticForest();

  it("lays out 5,000 nodes inside the budget", () => {
    layoutSpread(forest.nodes.slice(0, 200)); // warm-up (JIT), not timed
    const t0 = performance.now();
    const layout = layoutSpread(forest.nodes);
    const ms = performance.now() - t0;
    // §7.6: ≤ 50 ms on a mid-range phone. CI machines vary wildly, so the gate is generous.
    expect(ms).toBeLessThan(1500);
    expect(forest.nodes.length).toBe(5000);
    expect(layout.keys.length).toBe(forest.nodes.filter((n) => n.s !== "b").length);
  });

  it("places every unbroken node exactly once, at finite coordinates; broken nodes are never drawn", () => {
    const layout = layoutSpread(forest.nodes);
    expect(new Set(layout.keys).size).toBe(layout.keys.length);
    for (let i = 0; i < layout.keys.length; i++) {
      expect(Number.isFinite(layout.x[i])).toBe(true);
      expect(Number.isFinite(layout.y[i])).toBe(true);
    }
    expect(layout.index.has(forest.brokenKey)).toBe(false);
  });

  it("puts demo nodes only in the demo reel, apart at the bottom-left, with no edge across (P-STATS-b)", () => {
    const layout = layoutSpread(forest.nodes);
    const demo = layout.demo!;
    expect(demo).not.toBeNull();
    expect(demo.cx).toBeLessThan(0); // left
    expect(demo.cy).toBeGreaterThan(0); // bottom (screen y grows downwards)
    const isDemo = new Map(forest.nodes.map((n) => [n.key, n.demo === 1]));
    let demoCount = 0;
    for (let i = 0; i < layout.keys.length; i++) {
      const key = layout.keys[i]!;
      const dx = layout.x[i]! - demo.cx;
      const dy = layout.y[i]! - demo.cy;
      const inReel = Math.hypot(dx, dy) <= demo.r;
      const inMain = Math.hypot(layout.x[i]!, layout.y[i]!) <= layout.main.r;
      if (isDemo.get(key)) {
        demoCount++;
        expect(layout.part[i]).toBe(1);
        expect(inReel).toBe(true);
        expect(inMain).toBe(false);
      } else {
        expect(layout.part[i]).toBe(0);
        expect(inReel).toBe(false);
        expect(inMain).toBe(true);
      }
    }
    expect(demoCount).toBe(150);
    expect(demo.count).toBe(150);
    for (let j = 0; j < layout.edgeFrom.length; j++) {
      expect(layout.part[layout.edgeFrom[j]!]).toBe(layout.part[layout.edgeTo[j]!]);
    }
    for (const s of layout.seeds) expect(layout.part[s]).toBe(0);
  });

  it("a demo node under a real parent still stays in the demo reel", () => {
    const nodes: LayoutInput[] = [
      { key: "a", pk: null, d: 0, t: 1, s: "l", e: "o", demo: 0 },
      { key: "b", pk: "a", d: 1, t: 2, s: "l", e: "p", demo: 0 },
      { key: "c", pk: "b", d: 2, t: 3, s: "r", e: "d", demo: 1 },
    ];
    const layout = layoutSpread(nodes);
    const i = layout.index.get("c")!;
    expect(layout.part[i]).toBe(1);
    expect(
      Math.hypot(layout.x[i]! - layout.demo!.cx, layout.y[i]! - layout.demo!.cy),
    ).toBeLessThanOrEqual(layout.demo!.r);
    expect([...layout.edgeTo].includes(i)).toBe(false);
  });

  it("re-attaches the subtree of a broken node to its grandparent with a dashed edge", () => {
    const layout = layoutSpread(forest.nodes);
    const grand = forest.nodes.find((n) => n.key === forest.brokenKey)!.pk!;
    for (const kid of forest.brokenKids) {
      const to = layout.index.get(kid)!;
      const j = [...layout.edgeTo].indexOf(to);
      expect(j).toBeGreaterThanOrEqual(0);
      expect(layout.keys[layout.edgeFrom[j]!]).toBe(grand);
      expect(layout.edgeKind[j]).toBe(EDGE_REATTACH);
    }
  });

  it("coils runs of ≥ 6 single-child nodes instead of one ring per generation", () => {
    const layout = layoutSpread(forest.nodes);
    // The chain under seed 0 is 40 long; its first node is a normal ring node, the rest are coiled.
    const coiledInChain = forest.chainKeys.filter(
      (k) => layout.coiled[layout.index.get(k)!] === 1,
    ).length;
    expect(coiledInChain).toBeGreaterThanOrEqual(COIL_MIN_RUN);
    // Coiled, the 40-node chain spans far fewer than 40 rings.
    const radii = forest.chainKeys.map((k) => layout.rad[layout.index.get(k)!]!);
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(RING * 10);
  });

  it("spaces generations 28 px apart on a short chain", () => {
    const nodes: LayoutInput[] = [
      { key: "s1", pk: null, d: 0, t: 1, s: "l", e: "o", demo: 0 },
      { key: "s2", pk: null, d: 0, t: 2, s: "l", e: "o", demo: 0 },
      { key: "a", pk: "s1", d: 1, t: 3, s: "l", e: "p", demo: 0 },
      { key: "b", pk: "a", d: 2, t: 4, s: "l", e: "g", demo: 0 },
      { key: "c", pk: "b", d: 3, t: 5, s: "r", e: "p", demo: 0 },
    ];
    const layout = layoutSpread(nodes);
    const r = (k: string) => layout.rad[layout.index.get(k)!]!;
    expect(r("a") - r("s1")).toBeCloseTo(RING, 5);
    expect(r("b") - r("a")).toBeCloseTo(RING, 5);
    expect(r("c") - r("b")).toBeCloseTo(RING, 5);
    expect(r("s1")).toBeCloseTo(r("s2"), 5); // seeds share the inner ring
    const j = [...layout.edgeTo].indexOf(layout.index.get("b")!);
    expect(layout.edgeKind[j]).toBe(EDGE_GHOST);
  });

  it("handles an empty projection and a demo-only projection", () => {
    const empty = layoutSpread([]);
    expect(empty.keys.length).toBe(0);
    expect(empty.demo).toBeNull();
    const demoOnly = layoutSpread([{ key: "d0", pk: null, d: 0, t: 1, s: "l", e: "o", demo: 1 }]);
    expect(demoOnly.main.count).toBe(0);
    expect(demoOnly.demo?.count).toBe(1);
  });
});
