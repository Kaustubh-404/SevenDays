// Canvas 2D renderer for The Spread (§7.3, §7.6). One <canvas>, devicePixelRatio ≤ 2, viewport culling,
// level-of-detail below zoom 0.5 (1 px dots, no edges) and one batched path per glyph type and edge colour.
//
// Glyphs (§7.3, brief §5 H7): the reel is a cold void; reaching out turns a dot from static into light.
//   received / warmed / summoned / rewound → grey static dot, flickering at 1 Hz (steady in calm mode / low tier)
//   lifted, rp = 0 → a flame: the pre-rendered lantern glow sprite (light, not a drawn object) + a flame-core dot
//   rp ≥ 1 → the phosphor glow sprite (replies only) · v = 1 (or a verified reply) → ✓ tick
//   lapsed → soft grey ember · broken → not drawn (layout re-attaches the subtree with a dashed edge)
//   demo → hollow dotted circle (tinted by state), on the separate demo reel
// Edges: "magnetic tape" ribbons from brown (inner rings) to amber (outer rings); ghost edges dotted phosphor.
import { canvasFont } from "@/lib/fx/canvas-font";
import type { SNode } from "./model";
import { EDGE_GHOST, EDGE_REATTACH, type SpreadLayout } from "./layout";
import { BURN_MS, NODE_CALM_MS, SPARK_MS, handAt } from "@/lib/fx/timelines/h7";

export const G_PENDING = 0;
export const G_FLAME = 1;
export const G_GLOW = 2;
export const G_EMBER = 3;
export const G_DEMO = 4;

const LAPSE_S = 7 * 86400;

/** Token colours (tokens.css). Canvas can't read CSS variables cheaply per frame, so they are mirrored here. */
export const COLORS = {
  void: "#06080d",
  bone: "#ede6d6",
  static: "#8f8b99",
  lantern: "#ffb347",
  phosphor: "#7cffb2",
  tracking: "#5ac8fa",
  candleLit: "#ffe7b0",
  candleGhost: "#7a7588",
  embers: "#e8743b",
};

// ── the glow sprite (UI-H7-06): a radial light drawn once on an offscreen canvas, blitted per node ──────────────
const SPRITE_PX = 64;
const sprites = new Map<string, CanvasImageSource>();

/** The stops of a glow sprite (pure): core → mid → transparent, as [offset, rgba]. */
export function glowStops(core: readonly number[], mid: readonly number[]): [number, string][] {
  const c = (rgb: readonly number[], a: number) => `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]} / ${a})`;
  return [
    [0, c(core, 0.95)],
    [0.18, c(core, 0.55)],
    [0.45, c(mid, 0.2)],
    [1, c(mid, 0)],
  ];
}

function glowSprite(kind: "lantern" | "phosphor"): CanvasImageSource | null {
  const hit = sprites.get(kind);
  if (hit) return hit;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = SPRITE_PX;
  c.height = SPRITE_PX;
  const g = c.getContext("2d");
  if (!g) return null;
  const r = SPRITE_PX / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  const stops =
    kind === "lantern"
      ? glowStops([255, 231, 176], [255, 179, 71])
      : glowStops([190, 255, 216], [124, 255, 178]);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  sprites.set(kind, c);
  return c;
}

/** Brown (lantern mixed into the void) → amber, in 6 steps. */
const RIBBON: string[] = (() => {
  const from = [84, 61, 32];
  const to = [255, 179, 71];
  return Array.from({ length: 6 }, (_, i) => {
    const f = i / 5;
    const c = from.map((v, j) => Math.round(v + (to[j]! - v) * f));
    return `rgb(${c[0]} ${c[1]} ${c[2]} / 0.85)`;
  });
})();

export type Scene = {
  layout: SpreadLayout;
  node: SNode[];
  /** Per placed index. */
  t: Float64Array;
  lt: Float64Array;
  d: Int32Array;
  glyph: Uint8Array;
  check: Uint8Array;
  /** Demo tint: 0 grey, 1 amber, 2 phosphor. */
  tone: Uint8Array;
  edgeBucket: Uint8Array;
  /** Per placed index: the index of its incoming edge, or -1 (roots). */
  edgeOf: Int32Array;
  hasPending: boolean;
};

/**
 * The glyph of a node, optionally as of replay time `at`: a reply (rp ≥ 1) glows; a lapsed tape is an ember; a lift
 * without a reply is a flame; everything else is static. A reply or lift only shows once `lt` has passed.
 */
function glyphOf(n: SNode, at: number | null): { g: number; tone: number } {
  const reached = at === null || (n.lt !== null ? n.lt <= at : n.t <= at);
  const lifted = n.lt !== null && (at === null || n.lt <= at);
  const replied = n.rp >= 1 && reached;
  const lapsed = n.s === "x" && (at === null || at >= n.t + LAPSE_S);
  const tone = replied ? 2 : lifted ? 1 : 0;
  if (n.demo === 1) return { g: G_DEMO, tone };
  if (replied) return { g: G_GLOW, tone };
  if (lapsed) return { g: G_EMBER, tone };
  if (lifted) return { g: G_FLAME, tone };
  return { g: G_PENDING, tone };
}

export function buildScene(layout: SpreadLayout, byKey: Map<string, SNode>): Scene {
  const n = layout.keys.length;
  const node: SNode[] = new Array<SNode>(n);
  const t = new Float64Array(n);
  const lt = new Float64Array(n);
  const d = new Int32Array(n);
  const glyph = new Uint8Array(n);
  const check = new Uint8Array(n);
  const tone = new Uint8Array(n);
  let hasPending = false;
  for (let i = 0; i < n; i++) {
    const s = byKey.get(layout.keys[i]!)!;
    node[i] = s;
    t[i] = s.t;
    lt[i] = s.lt ?? Number.NaN;
    d[i] = s.d;
    const gt = glyphOf(s, null);
    glyph[i] = gt.g;
    tone[i] = gt.tone;
    check[i] = s.v === 1 || s.rp === 2 ? 1 : 0;
    if (gt.g === G_PENDING) hasPending = true;
  }
  const m = layout.edgeTo.length;
  const edgeBucket = new Uint8Array(m);
  const maxR = Math.max(1, layout.maxRad);
  for (let j = 0; j < m; j++) {
    const to = layout.edgeTo[j]!;
    edgeBucket[j] = Math.min(5, Math.floor((layout.rad[to]! / maxR) * 6));
  }
  const edgeOf = new Int32Array(n).fill(-1);
  for (let j = 0; j < m; j++) edgeOf[layout.edgeTo[j]!] = j;
  return { layout, node, t, lt, d, glyph, check, tone, edgeBucket, edgeOf, hasPending };
}

export type View = { k: number; tx: number; ty: number; w: number; h: number; dpr: number };

export type DrawOpts = {
  nowMs: number;
  calm: boolean;
  /** Rewind replay time (unix seconds): later nodes are hidden. null = live. */
  at: number | null;
  /** 1 = part of the highlighted lineage. */
  highlight: Uint8Array | null;
  selected: number;
  pulse: number;
  /** placed index → animation start (ms, performance.now()). */
  born: Map<number, number>;
  /** The demo reel's label (CP-SPREAD-demo). */
  demoLabel: string;
  /** Draw the demo label on the canvas (default true; /spread puts a SCREENER COPY sticker in the DOM instead). */
  drawDemoLabel?: boolean | undefined;
  /** No idle flicker or pulse (low tier): redraw on change only. */
  steady?: boolean | undefined;
  /** H7 opening: the deepest chain (seed → tip) lights hand to hand from `start` (performance.now()). */
  intro?: { start: number; chain: readonly number[] } | null | undefined;
};

const NODE_FULL_MS = SPARK_MS + BURN_MS;
/** How long a born node animates (full or Calm). */
export const bornMs = (calm: boolean) => (calm ? NODE_CALM_MS : NODE_FULL_MS);

/** Glow sprite size in world units: 18 world px, never under 14 screen px (light stays visible zoomed out). */
const glowSize = (k: number, base = 18) => Math.max(base, 14 / k);

function blit(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource | null,
  x: number,
  y: number,
  s: number,
) {
  if (img) ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
}

function circle(p: CanvasRenderingContext2D, x: number, y: number, r: number) {
  p.moveTo(x + r, y);
  p.arc(x, y, r, 0, Math.PI * 2);
}

export function drawSpread(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  view: View,
  o: DrawOpts,
): void {
  const { k, tx, ty, w, h, dpr } = view;
  const L = scene.layout;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);

  const margin = 16 / k;
  const x0 = -tx / k - margin;
  const y0 = -ty / k - margin;
  const x1 = (w - tx) / k + margin;
  const y1 = (h - ty) / k + margin;
  const X = L.x;
  const Y = L.y;
  const n = L.keys.length;
  const at = o.at;
  const hidden = (i: number) => at !== null && scene.t[i]! > at;
  const inView = (i: number) => X[i]! >= x0 && X[i]! <= x1 && Y[i]! >= y0 && Y[i]! <= y1;
  const lod = k < 0.5;
  const px = 1 / k;

  // ── edges ────────────────────────────────────────────────────────────────────────────────────────────────
  if (!lod) {
    const E = L.edgeTo.length;
    const tape: number[][] = [[], [], [], [], [], []];
    const ghost: number[] = [];
    const reattach: number[] = [];
    const demoE: number[] = [];
    const demoGhost: number[] = [];
    for (let j = 0; j < E; j++) {
      const a = L.edgeFrom[j]!;
      const b = L.edgeTo[j]!;
      if (hidden(b)) continue;
      const minX = Math.min(X[a]!, X[b]!);
      const maxX = Math.max(X[a]!, X[b]!);
      const minY = Math.min(Y[a]!, Y[b]!);
      const maxY = Math.max(Y[a]!, Y[b]!);
      if (maxX < x0 || minX > x1 || maxY < y0 || minY > y1) continue;
      const kind = L.edgeKind[j]!;
      if (L.part[b] === 1) (kind === EDGE_GHOST ? demoGhost : demoE).push(j);
      else if (kind === EDGE_GHOST) ghost.push(j);
      else if (kind === EDGE_REATTACH) reattach.push(j);
      else tape[scene.edgeBucket[j]!]!.push(j);
    }
    const trace = (list: readonly number[]) => {
      ctx.beginPath();
      for (const j of list) edgePath(ctx, L, j);
    };
    ctx.lineCap = "round";
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1.8, px);
    tape.forEach((list, bucket) => {
      if (list.length === 0) return;
      ctx.strokeStyle = RIBBON[bucket]!;
      trace(list);
      ctx.stroke();
    });
    if (ghost.length > 0) {
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = Math.max(1.6, px);
      ctx.strokeStyle = "rgb(124 255 178 / 0.9)";
      trace(ghost);
      ctx.stroke();
    }
    if (reattach.length > 0) {
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = Math.max(1, px);
      ctx.strokeStyle = "rgb(143 139 153 / 0.45)";
      trace(reattach);
      ctx.stroke();
    }
    if (demoE.length > 0) {
      ctx.setLineDash([1.5, 3]);
      ctx.lineWidth = Math.max(1, px);
      ctx.strokeStyle = "rgb(237 230 214 / 0.45)";
      trace(demoE);
      ctx.stroke();
    }
    if (demoGhost.length > 0) {
      ctx.setLineDash([1.5, 3]);
      ctx.lineWidth = Math.max(1.4, px);
      ctx.strokeStyle = "rgb(124 255 178 / 0.75)";
      trace(demoGhost);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Seed rings (real roots: where a tape was first wound) and the demo reel's hub.
    ctx.beginPath();
    for (const s of L.seeds) if (!hidden(s) && inView(s)) circle(ctx, X[s]!, Y[s]!, 7);
    ctx.lineWidth = Math.max(1.2, px);
    ctx.strokeStyle = "rgb(143 139 153 / 0.75)";
    ctx.stroke();
    if (L.demo) {
      // The reel's rim: a faint dotted circle that keeps the demo reel visibly apart.
      ctx.beginPath();
      circle(ctx, L.demo.cx, L.demo.cy, L.demo.r);
      ctx.setLineDash([3, 6]);
      ctx.lineWidth = Math.max(1, px);
      ctx.strokeStyle = "rgb(184 175 158 / 0.3)";
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (L.demoRoots.length > 0) {
      ctx.beginPath();
      for (const s of L.demoRoots) if (inView(s)) circle(ctx, X[s]!, Y[s]!, 9);
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = Math.max(1, px);
      ctx.strokeStyle = "rgb(237 230 214 / 0.6)";
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // ── H7 opening: the deepest chain lights hand to hand ──────────────────────────────────────────────────
  const intro = o.intro && o.intro.chain.length > 0 ? o.intro : null;
  const unlit = new Set<number>();
  const justLit = new Map<number, number>();
  if (intro) {
    const el = o.nowMs - intro.start;
    const hands = intro.chain.length;
    intro.chain.forEach((i, h) => {
      const t = o.calm ? 0 : handAt(h, hands);
      if (el < t) unlit.add(i);
      else if (el - t < BURN_MS) justLit.set(i, (el - t) / BURN_MS);
    });
    // The lit part of the chain's tape, in lantern light.
    ctx.beginPath();
    for (let h = 1; h < hands; h++) {
      const i = intro.chain[h]!;
      if (unlit.has(i) || hidden(i)) break;
      const j = scene.edgeOf[i]!;
      if (j >= 0) edgePath(ctx, L, j);
    }
    ctx.lineWidth = Math.max(2.4, 2 * px);
    ctx.strokeStyle = "rgb(255 179 71 / 0.9)";
    ctx.stroke();
  }

  // ── nodes, batched by glyph ─────────────────────────────────────────────────────────────────────────────
  const time = o.nowMs / 1000;
  const still = o.calm || o.steady === true;
  const flicker = (g: number) =>
    still ? 0.75 : 0.5 + 0.4 * (0.5 + 0.5 * Math.sin(2 * Math.PI * time + g * 2.1));
  const pending: number[][] = [[], [], []];
  const flames: number[] = [];
  const glows: number[] = [];
  const embers: number[] = [];
  const demos: number[][] = [[], [], []];
  const ticks: number[] = [];
  const bornIdx = o.born;
  for (let i = 0; i < n; i++) {
    if (hidden(i) || !inView(i) || bornIdx.has(i)) continue;
    let g = scene.glyph[i]!;
    let tone = scene.tone[i]!;
    if (at !== null) {
      const gt = glyphAt(scene, i, at);
      g = gt.g;
      tone = gt.tone;
    }
    if (unlit.has(i) && g !== G_DEMO) g = G_PENDING;
    if (g === G_PENDING) pending[i % 3]!.push(i);
    else if (g === G_FLAME) flames.push(i);
    else if (g === G_GLOW) glows.push(i);
    else if (g === G_EMBER) embers.push(i);
    else demos[tone]!.push(i);
    if (scene.check[i] === 1 && g !== G_DEMO && (at === null || g !== G_PENDING)) ticks.push(i);
  }

  const lantern = glowSprite("lantern");
  const phosphor = glowSprite("phosphor");
  const gs = glowSize(k);
  // Light first (additive), then the hard dots on top.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const i of flames)
    blit(ctx, lantern, X[i]!, Y[i]!, justLit.has(i) ? gs * (1 + 0.6 * (1 - justLit.get(i)!)) : gs);
  for (const i of glows) blit(ctx, phosphor, X[i]!, Y[i]!, gs * 0.85);
  ctx.restore();

  if (lod) {
    const s = 1.2 * px;
    const dots = (list: readonly number[], style: string) => {
      if (list.length === 0) return;
      ctx.fillStyle = style;
      ctx.beginPath();
      for (const i of list) ctx.rect(X[i]! - s / 2, Y[i]! - s / 2, s, s);
      ctx.fill();
    };
    pending.forEach((list, g) => dots(list, `rgb(143 139 153 / ${flicker(g).toFixed(2)})`));
    dots(flames, COLORS.candleLit);
    dots(glows, COLORS.phosphor);
    dots(embers, COLORS.candleGhost);
    dots(demos[0]!, "rgb(237 230 214 / 0.55)");
    dots(demos[1]!, "rgb(255 179 71 / 0.7)");
    dots(demos[2]!, "rgb(124 255 178 / 0.7)");
  } else {
    pending.forEach((list, g) => {
      if (list.length === 0) return;
      ctx.beginPath();
      for (const i of list) circle(ctx, X[i]!, Y[i]!, 2.4);
      ctx.fillStyle = `rgb(143 139 153 / ${flicker(g).toFixed(2)})`;
      ctx.fill();
    });
    if (glows.length > 0) {
      ctx.beginPath();
      for (const i of glows) circle(ctx, X[i]!, Y[i]!, 2.4);
      ctx.fillStyle = COLORS.phosphor;
      ctx.fill();
    }
    if (flames.length > 0) {
      ctx.beginPath();
      for (const i of flames) circle(ctx, X[i]!, Y[i]!, 2.2);
      ctx.fillStyle = COLORS.candleLit;
      ctx.fill();
    }
    if (embers.length > 0) {
      ctx.beginPath();
      for (const i of embers) circle(ctx, X[i]!, Y[i]!, 2.6);
      ctx.fillStyle = "rgb(122 117 136 / 0.85)";
      ctx.fill();
      ctx.beginPath();
      for (const i of embers) circle(ctx, X[i]!, Y[i]!, 1);
      ctx.fillStyle = "rgb(232 116 59 / 0.55)";
      ctx.fill();
    }
    const demoStroke = ["rgb(237 230 214 / 0.8)", COLORS.lantern, COLORS.phosphor];
    ctx.setLineDash([1.2, 1.4]);
    ctx.lineWidth = Math.max(1, px);
    demos.forEach((list, tone) => {
      if (list.length === 0) return;
      ctx.beginPath();
      for (const i of list) circle(ctx, X[i]!, Y[i]!, 3.4);
      ctx.strokeStyle = demoStroke[tone]!;
      ctx.stroke();
    });
    ctx.setLineDash([]);
    if (ticks.length > 0) {
      ctx.beginPath();
      for (const i of ticks) {
        ctx.moveTo(X[i]! + 3.5, Y[i]! - 0.5);
        ctx.lineTo(X[i]! + 5, Y[i]! + 1.2);
        ctx.lineTo(X[i]! + 8, Y[i]! - 3);
      }
      ctx.lineWidth = Math.max(1.3, px);
      ctx.strokeStyle = COLORS.phosphor;
      ctx.stroke();
    }
  }

  // ── lineage highlight (Find my candle) ──────────────────────────────────────────────────────────────────
  const hl = o.highlight;
  if (hl) {
    ctx.beginPath();
    for (let j = 0; j < L.edgeTo.length; j++) {
      const a = L.edgeFrom[j]!;
      const b = L.edgeTo[j]!;
      if (hl[a] === 1 && hl[b] === 1 && !hidden(b)) edgePath(ctx, L, j);
    }
    ctx.lineWidth = Math.max(2.8, 2 * px);
    ctx.strokeStyle = COLORS.lantern;
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < n; i++)
      if (hl[i] === 1 && !hidden(i) && inView(i)) circle(ctx, X[i]!, Y[i]!, 5);
    ctx.lineWidth = Math.max(1.4, px);
    ctx.strokeStyle = COLORS.candleLit;
    ctx.stroke();
  }

  // ── new nodes (H7): a spark along the tape (500 ms), then a burn from static into a flame (300 ms).
  //    Calm: a 150 ms swap, no spark. ─────────────────────────────────────────────────────────────────────
  for (const [i, start] of bornIdx) {
    if (hidden(i)) continue;
    const el = Math.max(0, o.nowMs - start);
    if (o.calm) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, el / NODE_CALM_MS);
      drawOne(ctx, scene, i, at, px, k);
      ctx.restore();
      continue;
    }
    const j = scene.edgeOf[i]!;
    if (el < SPARK_MS) {
      // The new node waits as a cold static dot while the spark runs down the tape towards it.
      ctx.beginPath();
      circle(ctx, X[i]!, Y[i]!, 2.4);
      ctx.fillStyle = COLORS.static;
      ctx.fill();
      const p = j >= 0 ? edgePoint(L, j, el / SPARK_MS) : { x: X[i]!, y: Y[i]! };
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      blit(ctx, lantern, p.x, p.y, glowSize(k, 10));
      ctx.restore();
      continue;
    }
    const e = Math.min(1, (el - SPARK_MS) / BURN_MS);
    ctx.save();
    ctx.globalAlpha = 1 - e;
    ctx.beginPath();
    circle(ctx, X[i]!, Y[i]!, 2.4);
    ctx.fillStyle = COLORS.static;
    ctx.fill();
    ctx.globalAlpha = e;
    drawOne(ctx, scene, i, at, px, k);
    ctx.restore();
  }

  // ── selection and "your candle": a lantern glow (the label + leader line are DOM, in SpreadView) ─────────
  if (o.selected >= 0 && o.selected < n && !hidden(o.selected)) {
    ctx.beginPath();
    circle(ctx, X[o.selected]!, Y[o.selected]!, 9);
    ctx.lineWidth = Math.max(1.6, 1.5 * px);
    ctx.strokeStyle = COLORS.bone;
    ctx.stroke();
  }
  if (o.pulse >= 0 && o.pulse < n && !hidden(o.pulse)) {
    const p = o.pulse;
    const breathe = still ? 1 : 0.9 + 0.1 * Math.sin((2 * Math.PI * o.nowMs) / 2000);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    blit(ctx, lantern, X[p]!, Y[p]!, Math.max(56, 40 / k) * breathe);
    ctx.restore();
    ctx.beginPath();
    circle(ctx, X[p]!, Y[p]!, 3);
    ctx.fillStyle = COLORS.candleLit;
    ctx.fill();
  }

  // ── the DEMO label, in screen space above the reel ──────────────────────────────────────────────────────
  if (L.demo && o.drawDemoLabel !== false) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = tx + L.demo.cx * k;
    const sy = ty + (L.demo.cy - L.demo.r) * k - 6;
    if (sx > -60 && sx < w + 60 && sy > -10 && sy < h + 30) {
      // a SCREENER COPY stamp in red stamp ink on a paper chip (brief §5 H7, spec decision #63)
      ctx.font = canvasFont("--font-anek", 13, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      const tw = ctx.measureText(o.demoLabel).width;
      const ly = Math.max(22, sy);
      ctx.fillStyle = "#ede3cf";
      ctx.fillRect(sx - tw / 2 - 6, ly - 17, tw + 12, 20);
      ctx.fillStyle = "#b4282c";
      ctx.fillText(o.demoLabel, sx, ly - 1);
    }
  }
}

function glyphAt(scene: Scene, i: number, at: number): { g: number; tone: number } {
  return glyphOf(scene.node[i]!, at);
}

function drawOne(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  i: number,
  at: number | null,
  px: number,
  k: number,
) {
  const X = scene.layout.x[i]!;
  const Y = scene.layout.y[i]!;
  const { g, tone } =
    at === null ? { g: scene.glyph[i]!, tone: scene.tone[i]! } : glyphAt(scene, i, at);
  if (g === G_FLAME || g === G_GLOW) {
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    blit(ctx, glowSprite(g === G_FLAME ? "lantern" : "phosphor"), X, Y, glowSize(k));
    ctx.globalCompositeOperation = prev;
  }
  ctx.beginPath();
  if (g === G_FLAME) {
    circle(ctx, X, Y, 2.2);
    ctx.fillStyle = COLORS.candleLit;
    ctx.fill();
  } else if (g === G_GLOW) {
    circle(ctx, X, Y, 2.4);
    ctx.fillStyle = COLORS.phosphor;
    ctx.fill();
  } else if (g === G_EMBER) {
    circle(ctx, X, Y, 2.6);
    ctx.fillStyle = COLORS.candleGhost;
    ctx.fill();
  } else if (g === G_DEMO) {
    circle(ctx, X, Y, 3.4);
    ctx.setLineDash([1.2, 1.4]);
    ctx.lineWidth = Math.max(1, px);
    ctx.strokeStyle = tone === 2 ? COLORS.phosphor : tone === 1 ? COLORS.lantern : COLORS.bone;
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    circle(ctx, X, Y, 2.4);
    ctx.fillStyle = COLORS.static;
    ctx.fill();
  }
}

/** The bezier control points of an edge (shared by edgePath and edgePoint). */
function edgeCurve(L: SpreadLayout, j: number) {
  const a = L.edgeFrom[j]!;
  const b = L.edgeTo[j]!;
  const c = L.part[b] === 1 && L.demo ? L.demo : L.main;
  const ra = L.rad[a]!;
  const rb = L.rad[b]!;
  const angA = ra < 1 ? L.ang[b]! : L.ang[a]!;
  const angB = L.ang[b]!;
  const rm = (ra + rb) / 2;
  return {
    x0: L.x[a]!,
    y0: L.y[a]!,
    x1: c.cx + rm * Math.cos(angA),
    y1: c.cy + rm * Math.sin(angA),
    x2: c.cx + rm * Math.cos(angB),
    y2: c.cy + rm * Math.sin(angB),
    x3: L.x[b]!,
    y3: L.y[b]!,
    straight: L.edgeStraight[j] === 1,
  };
}

/** A point `f` (0–1) along edge `j`, from the parent to the child: where the H7 spark is. Pure. */
export function edgePoint(L: SpreadLayout, j: number, f: number): { x: number; y: number } {
  const c = edgeCurve(L, j);
  const t = Math.max(0, Math.min(1, Number.isFinite(f) ? f : 0));
  if (c.straight) return { x: c.x0 + (c.x3 - c.x0) * t, y: c.y0 + (c.y3 - c.y0) * t };
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * c.x0 + b1 * c.x1 + b2 * c.x2 + b3 * c.x3,
    y: b0 * c.y0 + b1 * c.y1 + b2 * c.y2 + b3 * c.y3,
  };
}

/** Radial link (d3.linkRadial-like) about the partition centre, or a straight segment inside a coil. */
function edgePath(ctx: CanvasRenderingContext2D, L: SpreadLayout, j: number) {
  const c = edgeCurve(L, j);
  ctx.moveTo(c.x0, c.y0);
  if (c.straight) {
    ctx.lineTo(c.x3, c.y3);
    return;
  }
  ctx.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x3, c.y3);
}

/** Nearest visible node within `radiusPx` screen pixels of (sx, sy), or -1. */
export function hitTest(
  scene: Scene,
  view: View,
  sx: number,
  sy: number,
  at: number | null,
  radiusPx = 12,
): number {
  const wx = (sx - view.tx) / view.k;
  const wy = (sy - view.ty) / view.k;
  const lim = radiusPx / view.k;
  let best = -1;
  let bestD = lim * lim;
  const L = scene.layout;
  for (let i = 0; i < L.keys.length; i++) {
    if (at !== null && scene.t[i]! > at) continue;
    const dx = L.x[i]! - wx;
    const dy = L.y[i]! - wy;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD) {
      bestD = d2;
      best = i;
    }
  }
  return best;
}
