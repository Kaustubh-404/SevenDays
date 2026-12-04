// H2: the lights go out, the curse lifts (docs/design/ui-brief.md §5 H2). /curse step 5 and /demo beat 5; 2.4 s
// (spec decision: up from 1.8 s). Times are ms from the "I sent it" confirmation. LiftSequence plays this with
// useTimeline(); every flash-like step is listed as kind "flash" so the property test can hold it to FlashLimiter's
// budget (≤ 3 in any 1 s).
import type { HeroTimeline, Step } from "../timeline";

export const H2_TOTAL = 2400;
export const H2_CALM_MS = 300;

const full: Step[] = [
  { at: 0, ms: 0, target: "sent", kind: "state", does: "SENT stamp on the slip" },
  { at: 0, ms: 0, target: "sent-sound", kind: "sound", cue: "stamp", does: "Thump" },
  { at: 0, ms: 0, target: "sent-haptic", kind: "haptic", pattern: 30, does: "Haptic 30" },
  { at: 0, ms: 500, target: "tv", kind: "move", transform: "scale", does: "CRT power-off: line (175), to centre (125), dot (100), fade (100)" },
  { at: 0, ms: 0, target: "tv-sound", kind: "sound", cue: "powerOff", does: "Reversed CRT-on + falling hiss" },
  { at: 0, ms: 0, target: "tv-haptic", kind: "haptic", pattern: 20, does: "Haptic 20" },
  { at: 0, ms: 500, target: "room", kind: "move", transform: "none", does: "The room behind dims to black" },
  { at: 500, ms: 250, target: "dark", kind: "state", does: "Darkness, a faint afterglow. Silence." },
  { at: 750, ms: 150, target: "match", kind: "flash", does: "A match strikes (screen-blended)" },
  { at: 750, ms: 0, target: "match-sound", kind: "sound", cue: "matchStrike", does: "Match" },
  { at: 750, ms: 0, target: "match-haptic", kind: "haptic", pattern: 15, does: "Haptic 15" },
  { at: 900, ms: 400, target: "candle", kind: "move", transform: "scale", does: "The candle on the tape catches" },
  { at: 900, ms: 400, target: "warm", kind: "move", transform: "none", does: "The warm world opens from the flame (radial mask 0 → 60 vw); --temp → 1" },
  { at: 1300, ms: 250, target: "strike", kind: "move", transform: "none", does: "\"CURSED · 7 DAYS\" gets a hand-drawn strike-through" },
  { at: 1400, ms: 300, target: "write", kind: "move", transform: "none", does: "\"rewound with love ✓\" writes in (clip reveal)" },
  { at: 1700, ms: 200, target: "rewound", kind: "move", transform: "scale", does: "REWOUND stamp (1.15 → 1, one overshoot)" },
  { at: 1700, ms: 0, target: "rewound-sound", kind: "sound", cue: "stamp", does: "Thump" },
  { at: 1700, ms: 0, target: "rewound-haptic", kind: "haptic", pattern: [15, 30, 40], does: "Haptic 15,30,40" },
  { at: 1900, ms: 500, target: "lifted", kind: "move", transform: "translate", does: "The pool settles; three blank tapes slide in; LIFTED." },
  { at: 1900, ms: 0, target: "chime", kind: "sound", cue: "liftChime", does: "Chime" },
];

/** Calm: a 300 ms cross-fade from the cold composition to the warm one; the stamp without scaling; the chime. */
const calm: Step[] = [
  { at: 0, ms: 0, target: "sent", kind: "state", does: "SENT stamp" },
  { at: 0, ms: H2_CALM_MS, target: "crossfade", kind: "move", transform: "none", does: "Cold → warm cross-fade" },
  { at: 0, ms: 0, target: "warm", kind: "state", does: "--temp → 1" },
  { at: 0, ms: 0, target: "rewound", kind: "state", does: "REWOUND stamp, no scaling" },
  { at: 0, ms: 0, target: "lifted", kind: "state", does: "LIFTED. and three blank tapes" },
  { at: 0, ms: 0, target: "chime", kind: "sound", cue: "liftChime", does: "Chime" },
];

export const H2: HeroTimeline = {
  full: { id: "H2", total: H2_TOTAL, steps: full },
  calm: { id: "H2", total: H2_CALM_MS, steps: calm },
};
