// Shared types for the Arcade engine and games (§9.1, §10.4).
import type { CipherEnvelope } from "@sd/contracts";

export type Seat = 0 | 1;
export const SEATS: readonly Seat[] = [0, 1];
export const otherSeat = (s: Seat): Seat => (s === 0 ? 1 : 0);

export type Pair<T> = [T, T];
export const pair = <T>(a: T, b: T): Pair<T> => [a, b];
/** Copy a pair with one slot replaced (state is never mutated). */
export function setAt<T>(p: Pair<T>, seat: Seat, v: T): Pair<T> {
  return seat === 0 ? [v, p[1]] : [p[0], v];
}

export type Envelope = CipherEnvelope;

/**
 * Room deck choice (§13.4 `deck`: india/us/mixed). `in` → in + both, `us` → us + both, `mixed` → everything.
 */
export type DeckChoice = "in" | "us" | "mixed";

/** Injected context. Reducers never read the clock or a global random source (§10.4). */
export type GameCtx = { now: Date; seed?: string };

/**
 * Engine effect descriptions WITHOUT player ids. The route maps seats to players and turns them into
 * `bond_event game_move` / `bond_event game_finished` / `whisper your_turn` / `whisper game_finished`.
 */
export type GameEffect =
  | { kind: "moved" }
  | { kind: "finished"; winnerSeat: Seat | null }
  | { kind: "turn"; seat: Seat };

/** Scores reported by a client for an E2E game (scores only, never content; §10.5.5 step 7). */
export type Scores = Pair<number>;
export type ReportedScores = { round: number; scores: Scores } | null;

/** What every game module exposes to the engine. */
export type GameProjection = {
  phase: string;
  round: number;
  turnSeat: Seat | null;
  public: Record<string, unknown>;
  yours: Record<string, unknown>;
  theirs: Record<string, unknown> | null;
};

