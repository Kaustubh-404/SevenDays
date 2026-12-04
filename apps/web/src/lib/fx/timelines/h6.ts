// H6: a Coffin Drop win (docs/design/ui-brief.md §5 H6; requirements UI-H6-01…04). Pure tables, played by
// features/arcade/boards/CoffinDropBoard.tsx with useTimeline(); property UIP-05 checks them (h6.prop.test.ts).
//
// Each drop:  the piece falls 350 ms on a `linear()` gravity curve, settles with one 80 ms bounce, and the knock
//             (`coffinDrop`) and haptic 8 fire at impact (t = 350). Calm: a 120 ms fade, cue at 0.
// The win:    0–200 ms the non-winning pieces dim to 35%; 200–800 ms the four winners open in sequence (120 ms
//             stagger), each releasing a small light that rises 24 px (the creak cue at the first lid);
//             800–1300 ms a thread of light joins them and the "FOUR IN A ROW!" board drops in on kraft; then
//             (1300–1900 ms) the bond candle in the header grows. Calm: everything fades in over 120 ms.
import type { HeroTimeline, Step } from "../timeline";

/** The fall, the settle, and the dim level for non-winning pieces. */
export const DROP_FALL_MS = 350;
export const DROP_SETTLE_MS = 80;
export const DROP_CALM_MS = 120;
export const DROP_HAPTIC = 8;
export const WIN_DIM_OPACITY = 0.35;
export const WIN_STAGGER_MS = 120;
export const WIN_LIGHT_RISE_PX = 24;

/**
 * A CSS `linear()` easing that samples free fall (progress = t²) at `n` even steps. Pure; the property test checks
 * that the stops start at 0, end at 1 and only ever increase.
 */
export function gravityEasing(n = 12): string {
  const steps = Math.max(2, Math.floor(n));
  const stops: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    stops.push(String(Math.round(t * t * 10000) / 10000));
  }
  return `linear(${stops.join(", ")})`;
}

/** The stops of a `linear()` string, for tests. */
export function linearStops(easing: string): number[] {
  const m = /^linear\((.*)\)$/.exec(easing.trim());
  return m?.[1] ? m[1].split(",").map((s) => Number(s.trim().split(/\s+/)[0])) : [];
}

const lid = (i: number): Step[] => {
  const at = 200 + i * WIN_STAGGER_MS;
  return [
    { at, ms: 240, target: `lid-${i}`, kind: "move", does: `winner ${i + 1} opens`, transform: "translate" },
    {
      at,
      ms: 240,
      target: `light-${i}`,
      kind: "move",
      does: `a small light rises ${WIN_LIGHT_RISE_PX} px from winner ${i + 1}`,
      transform: "translate",
    },
  ];
};

/** One drop (t = 0 at the move landing in the projection). */
export const H6_DROP: HeroTimeline = {
  full: {
    id: "H6",
    total: DROP_FALL_MS + DROP_SETTLE_MS,
    steps: [
      { at: 0, ms: DROP_FALL_MS, target: "fall", kind: "move", does: "the piece falls on a linear() gravity curve", transform: "translate" },
      { at: DROP_FALL_MS, ms: 0, target: "knock", kind: "sound", cue: "coffinDrop", does: "the knock at impact" },
      { at: DROP_FALL_MS, ms: 0, target: "impact", kind: "haptic", pattern: DROP_HAPTIC, does: "haptic 8 at impact" },
      { at: DROP_FALL_MS, ms: DROP_SETTLE_MS, target: "settle", kind: "move", does: "one 80 ms settle bounce", transform: "translate" },
    ],
  },
  calm: {
    id: "H6",
    total: DROP_CALM_MS,
    steps: [
      { at: 0, ms: DROP_CALM_MS, target: "fall", kind: "move", does: "the piece fades in", transform: "none" },
      { at: 0, ms: 0, target: "knock", kind: "sound", cue: "coffinDrop", does: "the knock" },
    ],
  },
};

/** The win (t = 0 when the winning line appears). */
export const H6: HeroTimeline = {
  full: {
    id: "H6",
    total: 1900,
    steps: [
      { at: 0, ms: 200, target: "dim", kind: "move", does: "non-winning pieces dim to 35%", transform: "none" },
      ...lid(0).slice(0, 1),
      { at: 200, ms: 0, target: "creak", kind: "sound", cue: "creak", does: "the first lid creaks" },
      ...lid(0).slice(1),
      ...lid(1),
      ...lid(2),
      ...lid(3),
      { at: 800, ms: 200, target: "thread", kind: "move", does: "a thread of light joins the four lights", transform: "none" },
      { at: 900, ms: 400, target: "board", kind: "move", does: "the FOUR IN A ROW! board drops in on kraft", transform: "translate" },
      { at: 1300, ms: 600, target: "candle", kind: "state", does: "the bond candle in the header grows" },
    ],
  },
  calm: {
    id: "H6",
    total: 120,
    steps: [
      { at: 0, ms: 120, target: "dim", kind: "move", does: "non-winning pieces dim to 35%", transform: "none" },
      { at: 0, ms: 120, target: "thread", kind: "move", does: "the thread of light fades in", transform: "none" },
      { at: 0, ms: 120, target: "board", kind: "move", does: "the board fades in", transform: "none" },
      { at: 0, ms: 0, target: "candle", kind: "state", does: "the header candle shows its new height" },
    ],
  },
};
