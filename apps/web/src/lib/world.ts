// The two worlds on one dial (docs/design/ui-brief.md §1). Pure: no DOM, no React.
//
//   --temp 0    cold curse world (CRT blue, static, VCR)
//   --temp 1    warm kindness world (a power-cut night lit by candles)
//   twilight    0.15 → 0.5 across /curse steps 1–4, as the player names the ghost and writes kindness
//
// Static is "curse left": it thins with every curse step and with every character typed in the ghost name, and it
// never appears in the warm world (and never on /r).

export type WorldName = "cold" | "twilight" | "warm";
export interface World {
  temp: number;
  world: WorldName;
}

/** /curse steps, in the order the player meets them. "lift" animates 0.5 → 1 (H2). */
export type CurseStep = "pass" | "ghost" | "draft" | "send" | "lift" | "passes" | "status";

const CURSE_TEMP: Record<CurseStep, number> = {
  pass: 0.15,
  ghost: 0.25,
  draft: 0.4,
  send: 0.5,
  lift: 1,
  passes: 1,
  status: 0,
};

const WARM = [/^\/r(\/|$)/, /^\/haunt/, /^\/wall/, /^\/arcade/, /^\/g(\/|$)/, /^\/summons/, /^\/s(\/|$)/, /^\/u(\/|$)/, /^\/h(\/|$)/, /^\/about/, /^\/settings/];

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function worldOf(temp: number): WorldName {
  const t = clamp01(temp);
  if (t === 0) return "cold";
  if (t >= 1) return "warm";
  return "twilight";
}

/**
 * The world for a route (and, on /curse, a step). `/t`, `/demo`'s cold open, `/spread`, `/lab`, `/offline` and the
 * home screen are cold; the Haunt and the ghost landing are warm.
 */
export function worldFor(path: string, step?: CurseStep): World {
  const p = path.split(/[?#]/)[0] || "/";
  let temp = 0;
  if (WARM.some((r) => r.test(p))) temp = 1;
  else if (/^\/curse/.test(p) && step) temp = CURSE_TEMP[step];
  const t = clamp01(temp);
  return { temp: t, world: worldOf(t) };
}

/** Steps through the curse flow in order; used to thin the static (0 = first step). */
const STEP_INDEX: Record<CurseStep, number> = { status: 0, pass: 1, ghost: 2, draft: 3, send: 4, lift: 5, passes: 6 };

/**
 * How much static is left, 0–1. Full on the tape (`status` and no step), thinner with each kindness step, −3% per
 * character typed into the ghost name (capped), 0 from the lift on, 0 in Calm, and 0 anywhere warm.
 */
export function staticLevel(step: CurseStep | undefined, typedChars = 0, calm = false): number {
  if (calm) return 0;
  const i = step ? STEP_INDEX[step] : 0;
  if (i >= STEP_INDEX.lift) return 0;
  const byStep = [1, 0.8, 0.6, 0.4, 0.25][i] ?? 0;
  const chars = Math.max(0, Math.floor(Number.isFinite(typedChars) ? typedChars : 0));
  // The ghost name keeps thinning the static on every later step, so the level never rises again.
  const typed = i >= STEP_INDEX.ghost ? Math.min(chars, 10) * 0.03 : 0;
  return clamp01(byStep - typed);
}

/** The Sixtyfour SCAN axis (0–55) for a given static level. */
export function curseLeft(level: number): number {
  return Math.round(clamp01(level) * 55);
}
