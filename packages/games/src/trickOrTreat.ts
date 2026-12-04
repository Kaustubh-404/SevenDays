// Trick or Treat (§9.6): quick, sealed_rounds, server-authoritative. 5 rounds of Treat (cooperate) / Trick (defect).
import { err, ok } from "@sd/contracts";
import type { Move, ReducerResult } from "@sd/contracts";
import { setAt } from "./types";
import type { GameCtx, GameProjection, Pair, Seat } from "./types";

export const TOT_KIND = "trick_or_treat" as const;
export const TOT_ROUNDS = 5;
export const TRUST_START = 50;
export const TRUST_MIN = 0;
export const TRUST_MAX = 100;

export type Choice = "treat" | "trick";
export const CHOICES: readonly Choice[] = ["treat", "trick"];

/** Payoff [seat0, seat1] (§9.6 table; P-GAME-tot-a). */
export function payoff(c0: Choice, c1: Choice): Pair<number> {
  if (c0 === "treat" && c1 === "treat") return [3, 3];
  if (c0 === "treat" && c1 === "trick") return [0, 5];
  if (c0 === "trick" && c1 === "treat") return [5, 0];
  return [1, 1];
}

/** Trust change for a revealed round: both Treat +20, both Trick −10, mixed −25 (P-GAME-tot-b). */
export function trustDelta(c0: Choice, c1: Choice): number {
  if (c0 === "treat" && c1 === "treat") return 20;
  if (c0 === "trick" && c1 === "trick") return -10;
  return -25;
}

export const clampTrust = (n: number): number => Math.min(TRUST_MAX, Math.max(TRUST_MIN, n));

export type Verdict = "partners" | "mostly" | "frenemies" | "never";
/** Verdict from the final trust meter: ≥ 80, 50–79, 20–49, < 20. */
export function verdictFor(trust: number): Verdict {
  if (trust >= 80) return "partners";
  if (trust >= 50) return "mostly";
  if (trust >= 20) return "frenemies";
  return "never";
}
/** Deck ids of the verdict lines (tot.json, group "verdict"). */
export const VERDICT_DECK_ID: Record<Verdict, string> = {
  partners: "tot.verdict.01",
  mostly: "tot.verdict.02",
  frenemies: "tot.verdict.03",
  never: "tot.verdict.04",
};
export const VERDICT_EMOJI: Record<Verdict, string> = { partners: "🍬", mostly: "🕯", frenemies: "🎃", never: "👻" };

export type RoundOutcome = "mutual_treat" | "mutual_trick" | "betrayal";
export const outcomeOf = (c0: Choice, c1: Choice): RoundOutcome =>
  c0 === c1 ? (c0 === "treat" ? "mutual_treat" : "mutual_trick") : "betrayal";

export type TotRevealed = {
  round: number;
  choices: Pair<Choice>;
  payoff: Pair<number>;
  trustDelta: number;
  trustAfter: number;
};

export type TotState = {
  /** Current round 1..5 (stays 5 once finished). */
  round: number;
  /** choices[r-1] = [seat0, seat1]; the current round's entries are hidden by the projection until both sealed. */
  choices: Array<Pair<Choice | null>>;
  sealed: Pair<boolean>;
  scores: Pair<number>;
  trust: number;
  /** Applied trust changes, one per revealed round (after clamping the meter). */
  trustLog: number[];
  finished: boolean;
};

export type TotInitOpts = Record<string, never>;

export function init(_seed?: string, _opts?: TotInitOpts): TotState {
  return {
    round: 1,
    choices: Array.from({ length: TOT_ROUNDS }, (): Pair<Choice | null> => [null, null]),
    sealed: [false, false],
    scores: [0, 0],
    trust: TRUST_START,
    trustLog: [],
    finished: false,
  };
}

/** `choose(seat, choice)` seals immediately. When both have sealed, the round is revealed and scored. */
export function choose(g: TotState, seat: Seat, round: number, choice: Choice): ReducerResult<TotState> {
  if (g.finished) return err("illegal_move");
  if (round !== g.round) return err("illegal_move");
  if (choice !== "treat" && choice !== "trick") return err("illegal_move");
  if (g.sealed[seat]) return err("illegal_move");
  const idx = g.round - 1;
  const cur = g.choices[idx] ?? [null, null];
  const choices = g.choices.map((p, i) => (i === idx ? setAt(cur, seat, choice) : p));
  const sealed = setAt(g.sealed, seat, true);
  if (!(sealed[0] && sealed[1])) return ok({ ...g, choices, sealed });
  const [c0, c1] = choices[idx] as Pair<Choice>;
  const pay = payoff(c0, c1);
  const trust = clampTrust(g.trust + trustDelta(c0, c1));
  const next: TotState = {
    ...g,
    choices,
    scores: [g.scores[0] + pay[0], g.scores[1] + pay[1]],
    trust,
    trustLog: [...g.trustLog, trust - g.trust],
    sealed,
  };
  if (g.round >= TOT_ROUNDS) return ok({ ...next, finished: true });
  return ok({ ...next, round: g.round + 1, sealed: [false, false] });
}

export function reduce(g: TotState, seat: Seat, move: Move, _ctx?: GameCtx): ReducerResult<TotState> {
  if (move.type !== "choose") return err("illegal_move");
  return choose(g, seat, move.round, move.choice);
}

/** Rounds whose choices are revealed (both sealed). */
export function revealedRounds(g: TotState): TotRevealed[] {
  const out: TotRevealed[] = [];
  let trust = TRUST_START;
  const n = g.trustLog.length;
  for (let i = 0; i < n; i++) {
    const c = g.choices[i];
    if (!c || c[0] === null || c[1] === null) break;
    const d = g.trustLog[i] ?? 0;
    trust += d;
    out.push({ round: i + 1, choices: [c[0], c[1]], payoff: payoff(c[0], c[1]), trustDelta: d, trustAfter: trust });
  }
  return out;
}

export const isFinished = (g: TotState): boolean => g.finished;
export function winnerSeat(g: TotState): Seat | null {
  if (!g.finished) return null;
  return g.scores[0] > g.scores[1] ? 0 : g.scores[1] > g.scores[0] ? 1 : null;
}
export const turnSeat = (_g: TotState): Seat | null => null;
export const seatsToAct = (g: TotState): Seat[] => (g.finished ? [] : ([0, 1] as Seat[]).filter((s) => !g.sealed[s]));

/**
 * Viewer projection (FR-G-TOT-002).
 * public: { round, rounds: TotRevealed[], sealed, scores, trust, finished, verdict|null, doorNumber }
 * yours:  { choice: Choice|null }  — your choice for the current round
 * theirs: null until both sealed the current round (only after the final round); then { choice }.
 */
export function project(g: TotState, viewer: Seat): GameProjection {
  const them: Seat = viewer === 0 ? 1 : 0;
  const cur = g.choices[g.round - 1] ?? [null, null];
  const bothSealed = g.sealed[0] && g.sealed[1];
  return {
    phase: g.finished ? "over" : "choose",
    round: g.round,
    turnSeat: null,
    public: {
      round: g.round,
      doorNumber: g.round,
      rounds: revealedRounds(g),
      sealed: [...g.sealed],
      scores: [...g.scores],
      trust: g.trust,
      finished: g.finished,
      verdict: g.finished ? verdictFor(g.trust) : null,
    },
    yours: { choice: cur[viewer] },
    theirs: bothSealed ? { choice: cur[them] } : null,
  };
}

/** Invariants (P-ENGINE-c, P-GAME-tot-a/b/c). */
export function checkInvariants(g: TotState): string[] {
  const v: string[] = [];
  if (g.round < 1 || g.round > TOT_ROUNDS) v.push("round out of range");
  if (g.trust < TRUST_MIN || g.trust > TRUST_MAX) v.push("trust out of range");
  const revealed = revealedRounds(g);
  const expectedRevealed = g.finished ? TOT_ROUNDS : g.round - 1;
  if (revealed.length !== expectedRevealed || g.trustLog.length !== expectedRevealed) v.push("revealed count");
  let s0 = 0;
  let s1 = 0;
  let trust = TRUST_START;
  for (const r of revealed) {
    s0 += r.payoff[0];
    s1 += r.payoff[1];
    const t = clampTrust(trust + trustDelta(r.choices[0], r.choices[1]));
    if (t - trust !== r.trustDelta) v.push(`trust delta round ${r.round}`);
    trust = t;
  }
  if (s0 !== g.scores[0] || s1 !== g.scores[1]) v.push("scores ≠ payoffs");
  if (trust !== g.trust) v.push("trust ≠ replay");
  const cur = g.choices[g.round - 1];
  if (!g.finished && cur) {
    for (const s of [0, 1] as const) if (g.sealed[s] !== (cur[s] !== null)) v.push("sealed ≠ choice presence");
    if (g.sealed[0] && g.sealed[1]) v.push("both sealed but round not revealed");
  }
  for (let i = g.round; i < TOT_ROUNDS; i++) {
    const c = g.choices[i];
    if (c && (c[0] !== null || c[1] !== null)) v.push("future round has choices");
  }
  return v;
}

export const MAX_MOVES = TOT_ROUNDS * 2;
