// Hero-moment timelines (docs/design/ui-brief.md §5; design.md "Hero moments"). Each hero (H1–H7) is a pure table in
// lib/fx/timelines/h<N>.ts with a full and a Calm variant; components play it with useTimeline() and never hard-code
// hero timings. Property UIP-05 checks every table with validateTimeline().

export type StepKind =
  | "move" // transform/opacity/clip-path on a target
  | "flash" // anything that changes luminance sharply (counted by the flash budget)
  | "sound"
  | "haptic"
  | "state"; // a React state change (a label swaps, a stamp lands)

export interface Step {
  /** ms from the tap (t = 0) */
  at: number;
  /** duration in ms (0 for instant events) */
  ms: number;
  /** what it acts on, e.g. "tv", "label", "stamp" */
  target: string;
  kind: StepKind;
  /** a short description that matches the brief's table */
  does: string;
  /** sound cue (lib/sound) for kind "sound" */
  cue?: string;
  /** vibrate pattern for kind "haptic" */
  pattern?: number | number[];
  /** for "move": does it scale or translate? (Calm variants may not) */
  transform?: "scale" | "translate" | "none";
}

export interface Timeline {
  id: "H1" | "H2" | "H3" | "H4" | "H5" | "H6" | "H7";
  /** stated total in ms (the brief's number) */
  total: number;
  steps: readonly Step[];
}

export interface HeroTimeline {
  full: Timeline;
  calm: Timeline;
}

/** Problems with a timeline (empty = valid). Pure; used by UIP-05. */
export function validateTimeline(t: Timeline, opts: { calm?: boolean } = {}): string[] {
  const out: string[] = [];
  let prev = -Infinity;
  for (const s of t.steps) {
    if (s.at < prev) out.push(`${t.id}: steps not sorted at ${s.target}@${s.at}`);
    prev = s.at;
    if (s.at < 0 || s.ms < 0) out.push(`${t.id}: negative time at ${s.target}`);
    if (s.at + s.ms > t.total) out.push(`${t.id}: ${s.target} ends at ${s.at + s.ms} > total ${t.total}`);
    if (opts.calm && s.kind === "move" && (s.transform === "scale" || s.transform === "translate"))
      out.push(`${t.id} calm: ${s.target} scales or translates`);
    if (s.kind === "flash" && opts.calm) out.push(`${t.id} calm: flash step ${s.target}`);
  }
  // WCAG 2.3.1: at most 3 flash steps start in any 1 s window.
  const flashes = t.steps.filter((s) => s.kind === "flash").map((s) => s.at);
  for (const a of flashes) if (flashes.filter((b) => b >= a && b < a + 1000).length > 3) out.push(`${t.id}: > 3 flashes in 1 s`);
  return out;
}

/** The steps of one kind, e.g. for scheduling sounds. */
export const stepsOf = (t: Timeline, kind: StepKind) => t.steps.filter((s) => s.kind === kind);

/** The start time of a named target's first step (throws on a typo, so components can't drift from the table). */
export function at(t: Timeline, target: string): number {
  const s = t.steps.find((x) => x.target === target);
  if (!s) throw new Error(`${t.id}: no step for ${target}`);
  return s.at;
}

export function isCalm(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("calm");
}
