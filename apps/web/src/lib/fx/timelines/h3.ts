// H3: someone remembered you (docs/design/ui-brief.md §5 H3; requirements UI-H3-01…05). `/r/[token]`, warm only,
// never static. All times are from the tap on "Light the candle" (t = 0). The match sound and the first haptic are
// fired inside the tap itself (they also unlock audio); `withoutGestureCues` strips them before useTimeline plays the
// rest, so they never play twice.
import type { HeroTimeline, Timeline } from "../timeline";

/** Pool diameter before and after lighting, in vw (brief: "the pool widens from 8% to 35% vw"). */
export const H3_POOL_VW = { unlit: 8, lit: 35 } as const;
/** The wick's breathing glow before the tap (brief: "a 4 s breathing glow on the wick"). */
export const H3_BREATHE_MS = 4000;
/** The three choices fade in one after another (brief: "an 80 ms stagger"). */
export const H3_STAGGER_MS = 80;

const full: Timeline = {
  id: "H3",
  total: 2000,
  steps: [
    { at: 0, ms: 150, target: "match", kind: "flash", does: "a match flares at the wick" },
    { at: 0, ms: 0, target: "matchSound", kind: "sound", cue: "matchStrike", does: "match strike (inside the tap; unlocks audio)" },
    { at: 0, ms: 0, target: "matchHaptic", kind: "haptic", pattern: 15, does: "haptic 15" },
    { at: 150, ms: 750, target: "flame", kind: "move", transform: "scale", does: "the flame grows from the wick" },
    { at: 150, ms: 750, target: "pool", kind: "move", transform: "scale", does: "the pool widens from 8% to 35% vw; paper grain shows as the light grows" },
    { at: 900, ms: 1100, target: "choices", kind: "move", transform: "none", does: "the three choices fade in with an 80 ms stagger" },
  ],
};

const calm: Timeline = {
  id: "H3",
  total: 200,
  steps: [
    { at: 0, ms: 0, target: "matchSound", kind: "sound", cue: "matchStrike", does: "match strike (inside the tap; unlocks audio)" },
    { at: 0, ms: 0, target: "matchHaptic", kind: "haptic", pattern: 15, does: "haptic 15" },
    { at: 0, ms: 200, target: "lit", kind: "move", transform: "none", does: "the lit state fades in over 200 ms" },
  ],
};

export const H3: HeroTimeline = { full, calm };

/** "It made my day": the flame flares 1 → 1.15 → 1 over 300 ms with six sparks (CSS light dots), haptic 10,40,10. */
export const H3_HEART_SCALE = [1, 1.15, 1] as const;
export const H3_SPARKS = 6;

export const H3_HEART: HeroTimeline = {
  full: {
    id: "H3",
    total: 300,
    steps: [
      { at: 0, ms: 0, target: "heartHaptic", kind: "haptic", pattern: [10, 40, 10], does: "haptic 10,40,10" },
      { at: 0, ms: 300, target: "flare", kind: "move", transform: "scale", does: "the flame flares 1 → 1.15 → 1" },
      { at: 0, ms: 300, target: "sparks", kind: "move", transform: "translate", does: "six sparks rise and fade" },
    ],
  },
  calm: {
    id: "H3",
    total: 300,
    steps: [
      { at: 0, ms: 0, target: "heartHaptic", kind: "haptic", pattern: [10, 40, 10], does: "haptic 10,40,10" },
      { at: 0, ms: 300, target: "glow", kind: "move", transform: "none", does: "the light brightens and settles (no scale, no sparks)" },
    ],
  },
};

/** The timeline minus the t = 0 sound and haptic steps that the tap handler already fired. Pure. */
export function withoutGestureCues(hero: HeroTimeline): HeroTimeline {
  const strip = (t: Timeline): Timeline => ({
    ...t,
    steps: t.steps.filter((s) => !(s.at === 0 && (s.kind === "sound" || s.kind === "haptic"))),
  });
  return { full: strip(hero.full), calm: strip(hero.calm) };
}
