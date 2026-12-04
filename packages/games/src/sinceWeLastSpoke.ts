// Since We Last Spoke (§9.3): catch-up, sealed_rounds, end-to-end encrypted.
// The server sees only envelopes and phase flags. Scoring runs on both clients from decrypted payloads.
import { err, ok } from "@sd/contracts";
import type { Move, ReducerResult } from "@sd/contracts";
import { z } from "zod";
import { deckFor } from "./decks";
import type { DeckItem } from "./decks";
import { createRng, hashString } from "./rng";
import { FibIndex, distinctTriple, freeText, isEnvelope, validScores } from "./sealed";
import { setAt } from "./types";
import type { DeckChoice, Envelope, GameCtx, GameProjection, Pair, ReportedScores, Seat } from "./types";

export const SWLS_KIND = "since_we_last_spoke" as const;
/** Rounds are optional ("Another round", §9.3); capped so every game terminates (P-ENGINE-d). */
export const SWLS_MAX_ROUNDS = 10;
export const STATEMENT_MIN = 3;
export const STATEMENT_MAX = 120;

// ---------- plaintext payloads (validated on the client before encryption; FR-G-SWLS-002) ----------

const Statement = freeText(STATEMENT_MIN, STATEMENT_MAX);
export const WritePayload = z
  .strictObject({
    statements: z.tuple([Statement, Statement, Statement]),
    fib: FibIndex,
  })
  .refine((p) => distinctTriple(p.statements), { message: "Statements must be different", path: ["statements"] });
export type WritePayload = z.infer<typeof WritePayload>;

export const GuessPayload = z.strictObject({ guess: FibIndex });
export type GuessPayload = z.infer<typeof GuessPayload>;

/**
 * +1 for catching the other's fib, +1 when your fib fooled them (FR-G-SWLS-003).
 * Pure and symmetric: both clients compute the same pair. The two scores always sum to 2 (2–0, 1–1, 0–2).
 */
export function scoreSwls(writes: Pair<WritePayload>, guesses: Pair<GuessPayload>): Pair<number> {
  const caught = (s: Seat): number => (guesses[s].guess === writes[s === 0 ? 1 : 0].fib ? 1 : 0);
  const fooled = (s: Seat): number => (guesses[s === 0 ? 1 : 0].guess !== writes[s].fib ? 1 : 0);
  return [caught(0) + fooled(0), caught(1) + fooled(1)];
}

/** "The tape can't decide" on 1–1. */
export const swlsOutcome = (scores: Pair<number>): "seat0" | "seat1" | "tie" =>
  scores[0] > scores[1] ? "seat0" : scores[1] > scores[0] ? "seat1" : "tie";

/** WhatsApp "Tell me more" text for a true statement (FR-G-SWLS-004). */
export const tellMeMoreText = (statement: string): string => `WAIT. You ${statement}?? Tell me everything.`;

// ---------- state ----------

export type SwlsPhase = "write" | "guess" | "reveal";
export type SwlsState = {
  round: number;
  phase: SwlsPhase;
  sealed: { write: Pair<boolean>; guess: Pair<boolean> };
  envelopes: { write: Pair<Envelope | null>; guess: Pair<Envelope | null> };
  /** next_round requested, per seat (reveal phase only). */
  ready: Pair<boolean>;
  /** Optional client score reports (scores only). One per seat per round. */
  reported: Pair<ReportedScores>;
  finished: boolean;
};

export type SwlsInitOpts = Record<string, never>;

export function init(_seed?: string, _opts?: SwlsInitOpts): SwlsState {
  return freshRound(1, [null, null], false);
}

function freshRound(round: number, reported: Pair<ReportedScores>, finished: boolean): SwlsState {
  return {
    round,
    phase: "write",
    sealed: { write: [false, false], guess: [false, false] },
    envelopes: { write: [null, null], guess: [null, null] },
    ready: [false, false],
    reported,
    finished,
  };
}

// ---------- reducer ----------

export function reduce(g: SwlsState, seat: Seat, move: Move, _ctx?: GameCtx): ReducerResult<SwlsState> {
  if (g.finished) return err("illegal_move");
  switch (move.type) {
    case "seal": {
      if (move.phase !== "write" && move.phase !== "guess") return err("illegal_move");
      if (move.round !== g.round) return err("illegal_move");
      if (!isEnvelope(move.env)) return err("illegal_move");
      if (move.phase !== g.phase) {
        // Guessing before both statements are sealed: the round isn't ready yet.
        return err(move.phase === "guess" && g.phase === "write" ? "round_not_sealed" : "illegal_move");
      }
      const ph = move.phase;
      if (g.sealed[ph][seat]) return err("illegal_move"); // sealing twice is illegal
      const sealed = { ...g.sealed, [ph]: setAt(g.sealed[ph], seat, true) };
      const envelopes = { ...g.envelopes, [ph]: setAt(g.envelopes[ph], seat, move.env) };
      const both = sealed[ph][0] && sealed[ph][1];
      const phase: SwlsPhase = both ? (ph === "write" ? "guess" : "reveal") : g.phase;
      return ok({ ...g, sealed, envelopes, phase });
    }
    case "next_round": {
      if (g.phase !== "reveal") return err("round_not_sealed");
      if (g.round >= SWLS_MAX_ROUNDS) return err("illegal_move");
      if (g.ready[seat]) return err("illegal_move");
      const ready = setAt(g.ready, seat, true);
      if (ready[0] && ready[1]) return ok(freshRound(g.round + 1, g.reported, false));
      return ok({ ...g, ready });
    }
    case "finish": {
      if (g.phase !== "reveal") return err("round_not_sealed");
      return ok({ ...g, finished: true });
    }
    case "result": {
      if (g.phase !== "reveal") return err("round_not_sealed");
      if (g.reported[seat]?.round === g.round) return err("illegal_move");
      const s = move.summary.scores;
      if (!validScores(s, 2 * g.round)) return err("illegal_move");
      return ok({ ...g, reported: setAt(g.reported, seat, { round: g.round, scores: [s[0], s[1]] }) });
    }
    default:
      return err("illegal_move");
  }
}

// ---------- queries ----------

export const isFinished = (g: SwlsState): boolean => g.finished;
/** The server never learns the winner of an E2E game. */
export const winnerSeat = (_g: SwlsState): Seat | null => null;
export const turnSeat = (_g: SwlsState): Seat | null => null;

/** Seats that owe a move now (used for `your_turn` whispers). */
export function seatsToAct(g: SwlsState): Seat[] {
  if (g.finished) return [];
  const owe = (b: Pair<boolean>): Seat[] => ([0, 1] as Seat[]).filter((s) => !b[s]);
  if (g.phase === "write") return owe(g.sealed.write);
  if (g.phase === "guess") return owe(g.sealed.guess);
  return g.round >= SWLS_MAX_ROUNDS ? [] : owe(g.ready);
}

/** Has (current round, phase) been sealed by both seats? Only then is its content released. */
export const bothSealed = (g: SwlsState, ph: "write" | "guess"): boolean => g.sealed[ph][0] && g.sealed[ph][1];

/**
 * Viewer projection.
 * public: { round, phase, maxRounds, sealed:{write,guess}, ready, finished, reported }
 * yours:  { write: Env|null, guess: Env|null }
 * theirs: null in `write`; { write } in `guess`; { write, guess } in `reveal` (sealed rule, P-ENGINE-a).
 */
export function project(g: SwlsState, viewer: Seat): GameProjection {
  const them: Seat = viewer === 0 ? 1 : 0;
  let theirs: Record<string, unknown> | null = null;
  if (bothSealed(g, "write")) {
    theirs = { write: g.envelopes.write[them] };
    if (bothSealed(g, "guess")) theirs.guess = g.envelopes.guess[them];
  }
  return {
    phase: g.phase,
    round: g.round,
    turnSeat: null,
    public: {
      round: g.round,
      phase: g.phase,
      maxRounds: SWLS_MAX_ROUNDS,
      sealed: { write: [...g.sealed.write], guess: [...g.sealed.guess] },
      ready: [...g.ready],
      finished: g.finished,
      reported: [g.reported[0], g.reported[1]],
    },
    yours: { write: g.envelopes.write[viewer], guess: g.envelopes.guess[viewer] },
    theirs,
  };
}

/** Invariants (P-ENGINE-c). Returns a list of violations (empty when the state is legal). */
export function checkInvariants(g: SwlsState): string[] {
  const v: string[] = [];
  if (!Number.isInteger(g.round) || g.round < 1 || g.round > SWLS_MAX_ROUNDS) v.push("round out of range");
  for (const ph of ["write", "guess"] as const) {
    for (const s of [0, 1] as const) {
      if (g.sealed[ph][s] !== (g.envelopes[ph][s] !== null)) v.push(`${ph}[${s}] sealed flag ≠ envelope presence`);
      const e = g.envelopes[ph][s];
      if (e !== null && !isEnvelope(e)) v.push(`${ph}[${s}] is not an envelope`);
    }
  }
  const w = bothSealed(g, "write");
  const gs = g.sealed.guess[0] || g.sealed.guess[1];
  if (g.phase === "write" && (w || gs)) v.push("write phase with both writes or any guess sealed");
  if (g.phase === "guess" && (!w || bothSealed(g, "guess"))) v.push("guess phase without both writes, or both guesses");
  if (g.phase === "reveal" && !(w && bothSealed(g, "guess"))) v.push("reveal before both guesses");
  if (g.phase !== "reveal" && (g.ready[0] || g.ready[1])) v.push("ready outside reveal");
  if (g.finished && g.phase !== "reveal") v.push("finished outside reveal");
  for (const r of g.reported) {
    if (r && (r.round > g.round || !validScores(r.scores, 2 * r.round))) v.push("bad score report");
  }
  return v;
}

/** Upper bound on accepted moves in one room (P-ENGINE-d): per round 2 writes, 2 guesses, 2 reports, 2 ready; + finish. */
export const MAX_MOVES = SWLS_MAX_ROUNDS * 8 + 1;

// ---------- prompt chips (FR-G-SWLS-005) ----------

export const SWLS_THEMES = ["places", "work", "skills", "people", "pets", "firsts"] as const;

/**
 * Prompt chips for a round: one per theme first, then extras, from the locale-filtered 48-starter deck.
 * Deterministic per (seed, round, seat) so a reload shows the same chips; a new round brings new chips.
 */
export function promptChipsFor(seed: string, round: number, deck: DeckChoice, seat: Seat, count = 6): DeckItem[] {
  const rng = createRng(hashString(`${seed}|swls|${round}|${seat}`));
  const all = deckFor(SWLS_KIND, deck);
  const firstPass = SWLS_THEMES.flatMap((t) => {
    const inTheme = all.filter((it) => it.group === t);
    return inTheme.length > 0 ? [rng.pick(inTheme)] : [];
  });
  const rest = rng.shuffle(all.filter((it) => !firstPass.includes(it)));
  return [...rng.shuffle(firstPass), ...rest].slice(0, count);
}
