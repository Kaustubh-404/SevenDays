// H5: a Polaroid develops (docs/design/ui-brief.md §5 H5; spec decision #60). Pure tables, played by
// PolaroidComposer with useTimeline(). t = 0 is the moment the processed photo is ready after a pick.
//
// Full: a 60 ms white flash at 10% (shutter + haptic 10), the print ejects (0–400 ms), it develops from the blue-grey
// field (--develop-field, #9AA3A8) with sepia(.6) saturate(.4) contrast(.8) easing to none (400–3400 ms), then the
// handwritten caption, then the date imprint. A tap or a wiggle halves the remaining develop time (the composer
// speeds up the running animation; the table stays the reference). Calm: a 200 ms fade, nothing scales or moves.
//
// Hang (a separate gesture, after Post): the print rises to the string and the clothespin clips it at ±3°, with the
// clip sound and haptic 20. Calm: the print is simply on the string.
import type { HeroTimeline } from "../timeline";

export const H5_DEVELOP_MS = 3000;
export const H5_FLASH_OPACITY = 0.1;
/** The develop filter at t = 400 ms; it eases to `none` by 3400 ms. */
export const H5_DEVELOP_FROM = "sepia(.6) saturate(.4) contrast(.8)";

export const H5: HeroTimeline = {
  full: {
    id: "H5",
    total: 3900,
    steps: [
      { at: 0, ms: 60, target: "flash", kind: "flash", does: "60 ms white flash at 10%" },
      { at: 0, ms: 0, target: "shutter", kind: "sound", cue: "polaroidShutter", does: "shutter sound" },
      { at: 0, ms: 0, target: "shutter-haptic", kind: "haptic", pattern: 10, does: "haptic 10" },
      { at: 0, ms: 400, target: "eject", kind: "move", transform: "translate", does: "the print ejects, translateY 100% → 0" },
      {
        at: 400,
        ms: H5_DEVELOP_MS,
        target: "develop",
        kind: "move",
        transform: "none",
        does: "photo fades in over the blue-grey field; sepia(.6) saturate(.4) contrast(.8) eases to none",
      },
      { at: 400, ms: 0, target: "hint", kind: "state", does: 'hint: "shake it (we won\'t tell)"' },
      { at: 3400, ms: 250, target: "caption", kind: "move", transform: "none", does: "the caption writes in, in handwriting" },
      { at: 3650, ms: 250, target: "date", kind: "move", transform: "none", does: "the date imprint appears" },
    ],
  },
  calm: {
    id: "H5",
    total: 200,
    steps: [
      { at: 0, ms: 0, target: "shutter", kind: "sound", cue: "polaroidShutter", does: "shutter sound" },
      { at: 0, ms: 200, target: "develop", kind: "move", transform: "none", does: "the developed print fades in (200 ms)" },
      { at: 0, ms: 0, target: "caption", kind: "state", does: "caption shown" },
      { at: 0, ms: 0, target: "date", kind: "state", does: "date imprint shown" },
    ],
  },
};

export const H5_HANG: HeroTimeline = {
  full: {
    id: "H5",
    total: 400,
    steps: [
      { at: 0, ms: 250, target: "rise", kind: "move", transform: "translate", does: "the print rises to the string" },
      { at: 250, ms: 0, target: "clip", kind: "sound", cue: "clip", does: "clothespin clip sound" },
      { at: 250, ms: 0, target: "clip-haptic", kind: "haptic", pattern: 20, does: "haptic 20" },
      { at: 250, ms: 150, target: "peg", kind: "move", transform: "none", does: "the clothespin clips it at ±3°" },
    ],
  },
  calm: {
    id: "H5",
    total: 0,
    steps: [
      { at: 0, ms: 0, target: "clip", kind: "sound", cue: "clip", does: "clothespin clip sound" },
      { at: 0, ms: 0, target: "peg", kind: "state", does: "the print is on the string" },
    ],
  },
};

/** Remaining develop time after a speed-up (tap or wiggle halves what's left). Pure; never negative. */
export function halveRemaining(elapsedMs: number, totalMs = H5_DEVELOP_MS): number {
  const e = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const t = Number.isFinite(totalMs) ? Math.max(0, totalMs) : 0;
  return Math.max(0, t - e) / 2;
}
