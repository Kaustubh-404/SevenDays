// H7: the Spread grows and rewinds (docs/design/ui-brief.md §5 H7; requirements UI-H7-01…06). Pure tables, played by
// features/spread/SpreadCanvas.tsx (the opening and a new node) and features/spread/RewindControl.tsx (REWIND ◀◀);
// property UIP-05 checks them (h7.prop.test.ts).
//
// The opening:  the camera starts zoomed in on the deepest real chain (t = 0); 300–2100 ms its flames light hand to
//               hand from the seed outward (the stagger is HANDS_MS / hands), with the "12 hands" label from 300 ms;
//               2400–3300 ms the view pulls back to the whole reel. Calm: no flight; the whole reel, the label and
//               the lit chain appear at once (a 200 ms fade).
// A new node:   a spark travels along the wound tape from the parent (0–500 ms), then the node burns from a cold
//               static dot into a flame (500–800 ms); the odometers roll as the flame catches (500–950 ms,
//               Odometer's 450 ms roll). Calm: the list view updates and the dot is swapped for its glyph (150 ms
//               fade, no movement).
// REWIND ◀◀:    while held, nodes go out newest-first at a steady rate; a full rewind takes at most REW_MAX_MS
//               (16 s); on release (or when every node is out) the spread replays forwards at 4× that speed, so a
//               tap (a full cycle) finishes within 20 s (FR-SPREAD-005). Calm: a stepped slider; each step swaps
//               the list and counters in place (no motion).
import type { HeroTimeline } from "../timeline";

/** The spark along the tape, then the burn from static into a flame. */
export const SPARK_MS = 500;
export const BURN_MS = 300;
export const NODE_CALM_MS = 150;
/** The odometer roll that starts when the flame catches (components/objects/Odometer ODOMETER_ROLL_MS). */
export const NODE_ROLL_MS = 450;

/** The opening. */
export const OPEN_HOLD_MS = 300;
export const HANDS_MS = 1800;
export const PULLBACK_AT_MS = 2400;
export const PULLBACK_MS = 900;
export const OPEN_CALM_MS = 200;

/** REWIND ◀◀: ms per node going out, the longest full rewind, and the replay speed-up. */
export const REW_PER_NODE_MS = 40;
export const REW_MIN_MS = 1600;
export const REW_MAX_MS = 16_000;
export const REPLAY_SPEED = 4;
/** The Calm slider's number of steps (step 0 = the first seed, the last step = now). */
export const CALM_STEPS = 10;

/** A full rewind of `n` real nodes (ms): 40 ms per node, between 1.6 s and 16 s. Pure. */
export function rewindMs(n: number): number {
  const count = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return Math.max(REW_MIN_MS, Math.min(REW_MAX_MS, count * REW_PER_NODE_MS));
}

/** The replay after rewinding for `rewoundMs`: four times faster. Pure. */
export const replayAfter = (rewoundMs: number): number => Math.max(0, rewoundMs) / REPLAY_SPEED;

/** When the hand at `index` (0 = the seed) of a chain of `hands` lights, from t = 0. Pure. */
export function handAt(index: number, hands: number): number {
  const n = Math.max(1, Math.floor(hands));
  const i = Math.max(0, Math.min(n - 1, Math.floor(index)));
  return OPEN_HOLD_MS + (n === 1 ? 0 : Math.round((i * HANDS_MS) / (n - 1)));
}

export const H7_OPEN: HeroTimeline = {
  full: {
    id: "H7",
    total: PULLBACK_AT_MS + PULLBACK_MS,
    steps: [
      {
        at: 0,
        ms: 0,
        target: "zoom-in",
        kind: "state",
        does: "the camera starts zoomed in on the deepest real chain",
      },
      {
        at: OPEN_HOLD_MS,
        ms: 0,
        target: "hands-label",
        kind: "state",
        does: 'the "12 hands" label (the real depth) appears',
      },
      {
        at: OPEN_HOLD_MS,
        ms: HANDS_MS,
        target: "hands",
        kind: "move",
        does: "the chain's flames light hand to hand",
        transform: "none",
      },
      {
        at: PULLBACK_AT_MS,
        ms: PULLBACK_MS,
        target: "pullback",
        kind: "move",
        does: "the view pulls back to the whole reel",
        transform: "scale",
      },
    ],
  },
  calm: {
    id: "H7",
    total: OPEN_CALM_MS,
    steps: [
      { at: 0, ms: 0, target: "pullback", kind: "state", does: "the whole reel, no flight" },
      {
        at: 0,
        ms: OPEN_CALM_MS,
        target: "hands",
        kind: "move",
        does: "the chain and its label fade in",
        transform: "none",
      },
      { at: 0, ms: 0, target: "hands-label", kind: "state", does: "the hands label is shown" },
    ],
  },
};

export const H7_NODE: HeroTimeline = {
  full: {
    id: "H7",
    total: SPARK_MS + NODE_ROLL_MS,
    steps: [
      {
        at: 0,
        ms: SPARK_MS,
        target: "spark",
        kind: "move",
        does: "a spark travels along the wound tape to the new node",
        transform: "translate",
      },
      {
        at: 0,
        ms: 0,
        target: "tick",
        kind: "sound",
        cue: "spreadTick",
        does: "the spread tick, pitched by depth",
      },
      {
        at: SPARK_MS,
        ms: BURN_MS,
        target: "burn",
        kind: "move",
        does: "the node burns from a cold static dot into a flame",
        transform: "none",
      },
      {
        at: SPARK_MS,
        ms: NODE_ROLL_MS,
        target: "odometers",
        kind: "move",
        does: "the odometers roll",
        transform: "translate",
      },
    ],
  },
  calm: {
    id: "H7",
    total: NODE_CALM_MS,
    steps: [
      { at: 0, ms: 0, target: "list", kind: "state", does: "the list view and counters update" },
      {
        at: 0,
        ms: NODE_CALM_MS,
        target: "burn",
        kind: "move",
        does: "the dot is swapped for its glyph",
        transform: "none",
      },
    ],
  },
};

/** The longest REWIND cycle: a full 16 s rewind, then the 4 s replay. */
export const H7_REWIND: HeroTimeline = {
  full: {
    id: "H7",
    total: REW_MAX_MS + replayAfter(REW_MAX_MS),
    steps: [
      { at: 0, ms: 0, target: "rew-cue", kind: "sound", cue: "rewind", does: "the rewind cue" },
      {
        at: 0,
        ms: REW_MAX_MS,
        target: "rew",
        kind: "move",
        does: "the reel turns backwards; nodes go out newest-first",
        transform: "none",
      },
      {
        at: REW_MAX_MS,
        ms: replayAfter(REW_MAX_MS),
        target: "play",
        kind: "move",
        does: "the spread replays forwards at 4×",
        transform: "none",
      },
    ],
  },
  calm: {
    id: "H7",
    total: 0,
    steps: [
      {
        at: 0,
        ms: 0,
        target: "step",
        kind: "state",
        does: "a stepped slider; each step swaps the list and counters",
      },
    ],
  },
};
