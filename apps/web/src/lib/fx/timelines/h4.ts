// H4: a candle relights (docs/design/ui-brief.md §5 H4; requirements UI-H4-01, UI-H4-02). A /haunt row, after a
// relight, a game, a Polaroid or a Summon with that friend raised the bond's flame. t = 0 is the moment the client
// learns the flame rose (the relight response, or the first load after the event).
import type { HeroTimeline, Timeline } from "../timeline";

/** The shadow puppet before and after (brief: "blur 6 → 2 px, opacity 0.15 → 0.6"). */
export const H4_PUPPET = { from: { blur: 6, opacity: 0.15 }, to: { blur: 2, opacity: 0.6 } } as const;
/** How far the shadow rises up the wall while it sharpens, px. */
export const H4_PUPPET_RISE_PX = 10;

const full: Timeline = {
  id: "H4",
  total: 1300,
  steps: [
    { at: 0, ms: 300, target: "match", kind: "flash", does: "a match flares at the wick" },
    { at: 0, ms: 0, target: "matchSound", kind: "sound", cue: "matchStrike", does: "match strike" },
    { at: 300, ms: 600, target: "flame", kind: "move", transform: "scale", does: "the flame grows to its new height; the pool grows" },
    { at: 300, ms: 600, target: "puppet", kind: "move", transform: "translate", does: "the shadow puppet rises up the wall and sharpens (blur 6 → 2 px, opacity 0.15 → 0.6)" },
    { at: 900, ms: 400, target: "label", kind: "state", does: "the 'lit again' hand label replaces 'embers'" },
    { at: 1300, ms: 0, target: "toast", kind: "state", does: "toast: \"{name}'s candle will remember that.\"" },
  ],
};

const calm: Timeline = {
  id: "H4",
  total: 0,
  steps: [
    { at: 0, ms: 0, target: "flame", kind: "state", does: "instant swap to the new flame, pool and shadow" },
    { at: 0, ms: 0, target: "label", kind: "state", does: "'lit again' label" },
    { at: 0, ms: 0, target: "toast", kind: "state", does: "toast" },
  ],
};

export const H4: HeroTimeline = { full, calm };

/**
 * Which bonds' flames rose since this phone last saw them (pure). A flame only decays on its own, so any rise of more
 * than `epsilon` means an event (a relight, a game, a Polaroid, a Summon) lifted it. Unknown bonds never count.
 */
export function risenFlames(
  before: ReadonlyMap<string, number>,
  after: readonly { id: string; flame: number }[],
  epsilon = 1,
): Map<string, { from: number; to: number }> {
  const out = new Map<string, { from: number; to: number }>();
  for (const b of after) {
    const prev = before.get(b.id);
    if (prev === undefined || !Number.isFinite(prev) || !Number.isFinite(b.flame)) continue;
    if (b.flame - prev > epsilon) out.set(b.id, { from: prev, to: b.flame });
  }
  return out;
}
