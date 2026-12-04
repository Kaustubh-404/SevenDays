// The Spread layout (§7.3, FR-SPREAD-002, FR-SPREAD-007). Pure: nodes in, world coordinates out (zoom 1 = 1 px).
//
// - d3-hierarchy radial tree: the forest is stratified by parent under a virtual root and laid out with
//   `tree().size([2π, R])`; the angle comes from the tree, the radius from the generation (28 px per ring).
// - Seeds (real roots) sit on an inner ring as small reels; a partition with a single root puts it in the centre.
// - Runs of ≥ 6 consecutive single-child nodes coil on an Archimedean spiral segment (a little reel), so deep
//   chains wind up like tape instead of running off screen; the run's descendants continue past the coil.
// - Broken nodes are not placed; their subtree re-attaches to the nearest unbroken ancestor (a dashed edge).
// - Demo nodes (`demo = 1`) are laid out as a separate reel, apart at the bottom-left, and never share an edge with
//   the real tree (P-STATS-b).
import { stratify, tree } from "d3-hierarchy";
import type { EdgeCode, StateCode } from "./model";

export const RING = 28;
export const COIL_MIN_RUN = 6;
/** Arc length between coiled nodes and distance between spiral turns (px at zoom 1). */
export const COIL_STEP = 9;
export const COIL_PITCH = 8;
const DEMO_GAP = 96;
const MIN_INNER = 48;

export const EDGE_TAPE = 0;
export const EDGE_GHOST = 1;
export const EDGE_REATTACH = 2;

export type LayoutInput = {
  key: string;
  pk: string | null;
  d: number;
  t: number;
  s: StateCode;
  e: EdgeCode;
  demo: 0 | 1;
};

export type Disc = { cx: number; cy: number; r: number; count: number };

export type SpreadLayout = {
  /** Placed nodes (broken nodes are never placed): main tree first, then the demo reel. */
  keys: string[];
  index: Map<string, number>;
  x: Float64Array;
  y: Float64Array;
  /** Polar coordinates about the node's own partition centre (radial link curves). */
  ang: Float64Array;
  rad: Float64Array;
  /** 0 = main tree, 1 = demo reel. */
  part: Uint8Array;
  /** 1 for nodes placed on a coil. */
  coiled: Uint8Array;
  edgeFrom: Int32Array;
  edgeTo: Int32Array;
  edgeKind: Uint8Array;
  /** 1 = draw as a straight segment (inside a coil). */
  edgeStraight: Uint8Array;
  main: Disc;
  demo: Disc | null;
  /** Indices of the real roots (seed reels) and of the demo reel's roots. */
  seeds: number[];
  demoRoots: number[];
  /** Largest generation radius in the main tree (for the brown → amber ribbon gradient). */
  maxRad: number;
};

type PartNode = LayoutInput;
type Placed = { key: string; x: number; y: number; coiled: boolean };
type Edge = { from: string; to: string; kind: number; straight: boolean };
type PartResult = { placed: Placed[]; edges: Edge[]; roots: string[]; radius: number };

type Unit = { key: string; parent: string | null; members: string[]; t: number; coilR: number };
const VROOT = "\u0000root";

/** Lays out one partition around (0, 0). */
function layoutPartition(nodes: readonly PartNode[]): PartResult {
  const all = new Map<string, PartNode>();
  for (const n of nodes) all.set(n.key, n);
  const visible = nodes.filter((n) => n.s !== "b");
  if (visible.length === 0) return { placed: [], edges: [], roots: [], radius: 0 };

  // 1. Effective parents: skip broken ancestors (re-attach), drop parents outside this partition.
  const eff = new Map<string, string | null>();
  const reattached = new Set<string>();
  for (const v of visible) {
    let p = v.pk;
    let skipped = false;
    let guard = 0;
    while (p !== null && guard++ <= all.size) {
      const pn = all.get(p);
      if (!pn) {
        p = null;
        break;
      }
      if (pn.s === "b") {
        skipped = true;
        p = pn.pk;
        continue;
      }
      break;
    }
    if (p === v.key || guard > all.size) p = null;
    eff.set(v.key, p);
    if (p !== null && skipped) reattached.add(v.key);
  }

  // 2. Children, oldest first.
  const byT = (a: string, b: string) => {
    const ta = all.get(a)!.t;
    const tb = all.get(b)!.t;
    return ta - tb || (a < b ? -1 : a > b ? 1 : 0);
  };
  const kids = new Map<string, string[]>();
  const roots: string[] = [];
  for (const v of visible) {
    const p = eff.get(v.key) ?? null;
    if (p === null) roots.push(v.key);
    else {
      const list = kids.get(p);
      if (list) list.push(v.key);
      else kids.set(p, [v.key]);
    }
  }
  for (const list of kids.values()) list.sort(byT);
  roots.sort(byT);

  // 3. Break any parent cycle (possible only with ambiguous short ids): unreachable nodes become roots.
  const reached = new Set<string>();
  const mark = (start: string) => {
    const stack = [start];
    while (stack.length > 0) {
      const k = stack.pop()!;
      if (reached.has(k)) continue;
      reached.add(k);
      for (const c of kids.get(k) ?? []) stack.push(c);
    }
  };
  for (const r of roots) mark(r);
  if (reached.size < visible.length) {
    for (const v of [...visible].sort((a, b) => byT(a.key, b.key))) {
      if (reached.has(v.key)) continue;
      const p = eff.get(v.key) ?? null;
      if (p !== null) {
        const sib = kids.get(p);
        if (sib) sib.splice(sib.indexOf(v.key), 1);
      }
      eff.set(v.key, null);
      reattached.delete(v.key);
      roots.push(v.key);
      mark(v.key);
    }
  }

  // 4. Units: single nodes, or coils of a single-child run (anchor stays a normal unit).
  const units: Unit[] = [];
  const stack: { start: string; parent: string | null }[] = roots.map((r) => ({
    start: r,
    parent: null,
  }));
  while (stack.length > 0) {
    const { start, parent } = stack.pop()!;
    units.push({ key: start, parent, members: [start], t: all.get(start)!.t, coilR: 0 });
    // The single-child run starting at `start`.
    const chain: string[] = [];
    let cur = start;
    for (;;) {
      const ks = kids.get(cur);
      if (!ks || ks.length !== 1) break;
      chain.push(cur);
      cur = ks[0]!;
    }
    if (chain.length >= COIL_MIN_RUN) {
      const members = [...chain.slice(1), cur];
      const coilR = coilRadius(members.length);
      units.push({ key: cur, parent: start, members, t: all.get(members[0]!)!.t, coilR });
      for (const c of [...(kids.get(cur) ?? [])].reverse()) stack.push({ start: c, parent: cur });
    } else {
      for (const c of [...(kids.get(start) ?? [])].reverse())
        stack.push({ start: c, parent: start });
    }
  }

  // 5. d3: stratify the units under a virtual root, radial tree for the angles.
  type Datum = { key: string; parent: string | null; unit: Unit | null };
  const data: Datum[] = [{ key: VROOT, parent: null, unit: null }];
  for (const u of units) data.push({ key: u.key, parent: u.parent ?? VROOT, unit: u });
  const h = stratify<Datum>()
    .id((d) => d.key)
    .parentId((d) => d.parent)(data);
  h.sort(
    (a, b) => (a.data.unit?.t ?? 0) - (b.data.unit?.t ?? 0) || (a.data.key < b.data.key ? -1 : 1),
  );
  const weight = (n: { data: Datum }) => 1 + (n.data.unit?.coilR ?? 0) / 6;
  let maxD = 0;
  for (const v of visible) if (v.d > maxD) maxD = v.d;
  const pointRoot = tree<Datum>()
    .size([2 * Math.PI, Math.max(RING, (maxD + 1) * RING)])
    .separation(
      (a, b) =>
        ((a.parent === b.parent ? 1 : 2) * (weight(a) + weight(b))) / 2 / Math.max(1, a.depth),
    )(h);
  let leaves = 0;
  pointRoot.each((n) => {
    if (!n.children) leaves++;
  });
  const seam = leaves / (leaves + 1);

  // 6. Radii and positions.
  const inner = roots.length <= 1 ? 0 : Math.max(MIN_INNER, (roots.length * 12) / (2 * Math.PI));
  const unitEnd = new Map<string, { r: number; d: number }>();
  const placed: Placed[] = [];
  const edges: Edge[] = [];
  pointRoot.eachBefore((n) => {
    const u = n.data.unit;
    if (!u) return;
    const theta = n.x * seam - Math.PI / 2;
    const first = all.get(u.members[0]!)!;
    const parentEnd = u.parent ? unitEnd.get(u.parent) : undefined;
    let rStart: number;
    if (!parentEnd) {
      rStart = inner + RING * Math.max(0, first.d - (roots.length <= 1 ? first.d : 0));
    } else {
      rStart = parentEnd.r + RING * Math.max(1, first.d - parentEnd.d);
    }
    if (u.coilR === 0) {
      placed.push({
        key: u.key,
        x: rStart * Math.cos(theta),
        y: rStart * Math.sin(theta),
        coiled: false,
      });
      unitEnd.set(u.key, { r: rStart, d: first.d });
    } else {
      const pts = coilPoints(u.members.length, rStart, theta, u.coilR);
      u.members.forEach((m, i) => {
        const p = pts[i]!;
        placed.push({ key: m, x: p[0], y: p[1], coiled: true });
      });
      const last = all.get(u.members[u.members.length - 1]!)!;
      unitEnd.set(u.key, { r: rStart + 2 * u.coilR, d: last.d });
    }
    for (let i = 0; i < u.members.length; i++) {
      const m = u.members[i]!;
      const p = eff.get(m) ?? null;
      if (p === null) continue;
      const node = all.get(m)!;
      const kind = reattached.has(m) ? EDGE_REATTACH : node.e === "g" ? EDGE_GHOST : EDGE_TAPE;
      edges.push({ from: p, to: m, kind, straight: u.coilR > 0 });
    }
  });

  let radius = 0;
  for (const p of placed) {
    const r = Math.hypot(p.x, p.y);
    if (r > radius) radius = r;
  }
  return { placed, edges, roots, radius };
}

/** Radius of the coil for `k` nodes: arc length (k − 1)·step on r = bφ with turns `pitch` apart. */
export function coilRadius(k: number): number {
  const b = COIL_PITCH / (2 * Math.PI);
  const arc = Math.max(1, k - 1) * COIL_STEP;
  return b * Math.sqrt((2 * arc) / b);
}

/**
 * Points of a coil: the first sits at polar (rStart, θ) (where it would be on its ring), then the tape winds inward
 * on an Archimedean spiral to the hub at polar (rStart + coilR, θ); the last node sits on the hub.
 */
function coilPoints(k: number, rStart: number, theta: number, coilR: number): [number, number][] {
  const b = COIL_PITCH / (2 * Math.PI);
  const phiMax = coilR / b;
  const hubR = rStart + coilR;
  const hx = hubR * Math.cos(theta);
  const hy = hubR * Math.sin(theta);
  const psi0 = theta + Math.PI;
  const out: [number, number][] = [];
  for (let i = 0; i < k; i++) {
    const s = i * COIL_STEP;
    const phi = Math.sqrt(Math.max(0, phiMax * phiMax - (2 * s) / b));
    const rho = b * phi;
    const psi = psi0 + (phiMax - phi);
    out.push([hx + rho * Math.cos(psi), hy + rho * Math.sin(psi)]);
  }
  return out;
}

/** Lays out the whole Spread: the real forest around (0, 0) and the demo reel apart at the bottom-left. */
export function layoutSpread(nodes: readonly LayoutInput[]): SpreadLayout {
  const mainNodes: LayoutInput[] = [];
  const demoNodes: LayoutInput[] = [];
  for (const n of nodes) (n.demo === 1 ? demoNodes : mainNodes).push(n);
  const main = layoutPartition(mainNodes);
  const demo = layoutPartition(demoNodes);

  const mainR = Math.max(60, main.radius + 16);
  const demoR = Math.max(28, demo.radius + 16);
  const dist = mainR + demoR + DEMO_GAP;
  const dcx = -dist * Math.SQRT1_2;
  const dcy = dist * Math.SQRT1_2;

  const n = main.placed.length + demo.placed.length;
  const keys: string[] = new Array<string>(n);
  const index = new Map<string, number>();
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const ang = new Float64Array(n);
  const rad = new Float64Array(n);
  const part = new Uint8Array(n);
  const coiled = new Uint8Array(n);
  let i = 0;
  let maxRad = 0;
  for (const [res, cx, cy, pi] of [
    [main, 0, 0, 0],
    [demo, dcx, dcy, 1],
  ] as const) {
    for (const p of res.placed) {
      keys[i] = p.key;
      index.set(p.key, i);
      x[i] = cx + p.x;
      y[i] = cy + p.y;
      ang[i] = Math.atan2(p.y, p.x);
      rad[i] = Math.hypot(p.x, p.y);
      part[i] = pi;
      coiled[i] = p.coiled ? 1 : 0;
      if (pi === 0 && rad[i]! > maxRad) maxRad = rad[i]!;
      i++;
    }
  }

  const allEdges = [...main.edges, ...demo.edges].filter(
    (e) => index.has(e.from) && index.has(e.to),
  );
  const m = allEdges.length;
  const edgeFrom = new Int32Array(m);
  const edgeTo = new Int32Array(m);
  const edgeKind = new Uint8Array(m);
  const edgeStraight = new Uint8Array(m);
  allEdges.forEach((e, j) => {
    edgeFrom[j] = index.get(e.from)!;
    edgeTo[j] = index.get(e.to)!;
    edgeKind[j] = e.kind;
    edgeStraight[j] = e.straight ? 1 : 0;
  });

  return {
    keys,
    index,
    x,
    y,
    ang,
    rad,
    part,
    coiled,
    edgeFrom,
    edgeTo,
    edgeKind,
    edgeStraight,
    main: { cx: 0, cy: 0, r: mainR, count: main.placed.length },
    demo: demo.placed.length > 0 ? { cx: dcx, cy: dcy, r: demoR, count: demo.placed.length } : null,
    seeds: main.roots.map((k) => index.get(k)).filter((v): v is number => v !== undefined),
    demoRoots: demo.roots.map((k) => index.get(k)).filter((v): v is number => v !== undefined),
    maxRad,
  };
}
