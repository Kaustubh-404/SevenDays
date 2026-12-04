// Tracking (§9.7, stretch): realtime over presence/broadcast; NOTHING is persisted.
// Seat 0 owns horizontal hold, seat 1 owns vertical tracking. Seat 0's client is the timekeeper: it runs the pure
// lock detector below on its own clock and broadcasts `locked {tape}`. The room row only has a lifecycle.
import { err } from "@sd/contracts";
import type { Move, ReducerResult } from "@sd/contracts";
import { deckFor } from "./decks";
import { createRng, hashString } from "./rng";
import type { DeckChoice, GameCtx, GameProjection, Seat } from "./types";

export const TRACK_KIND = "tracking" as const;
export const TAPES = 3;
export const LOCK_HOLD_MS = 1500;
export const DIAL_MIN = 0;
export const DIAL_MAX = 100;
/** Half-width of the target window on each dial. */
export const WINDOW_HALF = 8;
/** Per-tape timer in normal mode. Practice mode has no timer. */
export const TAPE_TIME_LIMIT_MS = 90_000;
/** Each client broadcasts its dial at most this often (§9.7). */
export const MAX_BROADCAST_HZ = 20;

// ---------- room-level state (lifecycle only, P-GAME-track-b) ----------

export type TrackingRoomState = { tapes: number; practice: boolean; deck: DeckChoice };
export type TrackingInitOpts = { practice?: boolean; deck?: DeckChoice };

export function init(_seed?: string, opts: TrackingInitOpts = {}): TrackingRoomState {
  return { tapes: TAPES, practice: opts.practice ?? false, deck: opts.deck ?? "mixed" };
}

/** Realtime rooms never accept a stored move: no `room_moves` row can ever be written (P-GAME-track-b). */
export const PERSISTS_MOVES = false;
export function reduce(_g: TrackingRoomState, _seat: Seat, _move: Move, _ctx?: GameCtx): ReducerResult<TrackingRoomState> {
  return err("illegal_move");
}
export const isFinished = (_g: TrackingRoomState): boolean => false;
export const winnerSeat = (_g: TrackingRoomState): Seat | null => null;
export const turnSeat = (_g: TrackingRoomState): Seat | null => null;
export const seatsToAct = (_g: TrackingRoomState): Seat[] => [];
export const checkInvariants = (g: TrackingRoomState): string[] => (g.tapes === TAPES ? [] : ["tapes"]);
export const MAX_MOVES = 0;

export type Dial = "horizontal" | "vertical";
export const dialOf = (seat: Seat): Dial => (seat === 0 ? "horizontal" : "vertical");

/**
 * Viewer projection. public: { tapes, practice, deck, timekeeperSeat: 0 }; yours: { dial }; theirs: { dial }.
 */
export function project(g: TrackingRoomState, viewer: Seat): GameProjection {
  return {
    phase: "live",
    round: 1,
    turnSeat: null,
    public: { tapes: g.tapes, practice: g.practice, deck: g.deck, timekeeperSeat: 0 },
    yours: { dial: dialOf(viewer) },
    theirs: { dial: dialOf(viewer === 0 ? 1 : 0) },
  };
}

// ---------- target drift ----------

export type Point = { h: number; v: number };
/** Oscillation period per tape (ms): the target drifts faster on each tape. */
export const TAPE_PERIOD_MS: Record<1 | 2 | 3, number> = { 1: 14_000, 2: 9_000, 3: 6_000 };
export const DRIFT_AMPLITUDE = 30;
const CENTRE = (DIAL_MIN + DIAL_MAX) / 2;

export type TapeNo = 1 | 2 | 3;

/** Target position at time t (ms since the tape started). Deterministic from the room seed. */
export function targetAt(seed: string, tape: TapeNo, tMs: number): Point {
  const period = TAPE_PERIOD_MS[tape];
  const ph = (k: string) => (hashString(`${seed}|${tape}|${k}`) / 4294967296) * 2 * Math.PI;
  const w = (2 * Math.PI) / period;
  return {
    h: CENTRE + DRIFT_AMPLITUDE * Math.sin(w * tMs + ph("h")),
    v: CENTRE + DRIFT_AMPLITUDE * Math.sin(w * 1.3 * tMs + ph("v")),
  };
}

/** Upper bound on target speed (dial units per ms) for a tape. Strictly increases with the tape number. */
export const maxDriftSpeed = (tape: TapeNo): number => (DRIFT_AMPLITUDE * 2 * Math.PI * 1.3) / TAPE_PERIOD_MS[tape];

export const clampDial = (x: number): number => Math.min(DIAL_MAX, Math.max(DIAL_MIN, x));

export const inWindow = (p: Point, target: Point, half = WINDOW_HALF): boolean =>
  Math.abs(p.h - target.h) <= half && Math.abs(p.v - target.v) <= half;

// ---------- lock detector (P-GAME-track-a) ----------

export type LockState = { inSince: number | null; locked: boolean; lockedAt: number | null; lastT: number | null };
export type LockSample = { t: number; h: number; v: number; target: Point };
export type LockOpts = { holdMs?: number; half?: number };

/**
 * Pure lock detector over timekeeper time. Samples are sample-and-hold: a value holds until the next sample.
 * The lock fires once, at the first sample where both dials have been inside the window continuously for
 * ≥ holdMs (default 1.5 s). Samples with t earlier than the previous one are ignored.
 */
export const lockDetector = {
  initial(): LockState {
    return { inSince: null, locked: false, lockedAt: null, lastT: null };
  },
  step(s: LockState, sample: LockSample, opts: LockOpts = {}): { state: LockState; fired: boolean } {
    if (s.locked || (s.lastT !== null && sample.t < s.lastT)) return { state: s, fired: false };
    const hold = opts.holdMs ?? LOCK_HOLD_MS;
    const inside = inWindow(sample, sample.target, opts.half ?? WINDOW_HALF);
    if (!inside) return { state: { ...s, inSince: null, lastT: sample.t }, fired: false };
    const inSince = s.inSince ?? sample.t;
    if (sample.t - inSince >= hold) {
      return { state: { inSince, locked: true, lockedAt: sample.t, lastT: sample.t }, fired: true };
    }
    return { state: { ...s, inSince, lastT: sample.t }, fired: false };
  },
};

// ---------- timekeeper session (client-only) ----------

export type TrackingSession = {
  seed: string;
  deck: DeckChoice;
  practice: boolean;
  deeperOptIn: boolean;
  tape: TapeNo;
  /** Timekeeper time when the current tape started; null before `start`. */
  tapeStartedAt: number | null;
  lock: LockState;
  status: "idle" | "tracking" | "locked" | "missed" | "done";
  results: Array<"locked" | "missed">;
};

export type TrackingEvent =
  | { type: "start"; t: number }
  | { type: "sample"; t: number; h: number; v: number }
  | { type: "tick"; t: number }
  | { type: "next_tape"; t: number };

export type TrackingEffect =
  | { kind: "locked"; tape: TapeNo; questionId: string }
  | { kind: "missed"; tape: TapeNo }
  | { kind: "done"; locked: number };

export function createSession(opts: {
  seed: string;
  deck?: DeckChoice;
  practice?: boolean;
  deeperOptIn?: boolean;
}): TrackingSession {
  return {
    seed: opts.seed,
    deck: opts.deck ?? "mixed",
    practice: opts.practice ?? false,
    deeperOptIn: opts.deeperOptIn ?? false,
    tape: 1,
    tapeStartedAt: null,
    lock: lockDetector.initial(),
    status: "idle",
    results: [],
  };
}

/** Frame question for a locked tape: tape 1 light, tape 2 catch-up, tape 3 deeper (only if opted in). */
export function frameQuestionFor(seed: string, tape: TapeNo, deck: DeckChoice, deeperOptIn: boolean): string {
  const group = tape === 1 ? "light" : tape === 2 || !deeperOptIn ? "catch" : "deep";
  const pool = deckFor(TRACK_KIND, deck, { group, includeOptIn: group === "deep" });
  const items = pool.length > 0 ? pool : deckFor(TRACK_KIND, "mixed", { group, includeOptIn: group === "deep" });
  const rng = createRng(hashString(`${seed}|track|${tape}`));
  // Tape 3 without opt-in reuses the catch-up pool: skip whatever tape 2 showed.
  const shown = tape === 3 && group === "catch" ? frameQuestionFor(seed, 2, deck, false) : null;
  const choices = items.filter((it) => it.id !== shown);
  return rng.pick(choices.length > 0 ? choices : items).id;
}

/** Pure session reducer run by the timekeeper (seat 0). Effects are broadcast; nothing is stored. */
export function sessionReduce(s: TrackingSession, e: TrackingEvent): { state: TrackingSession; effects: TrackingEffect[] } {
  const none = { state: s, effects: [] as TrackingEffect[] };
  switch (e.type) {
    case "start":
      if (s.status !== "idle") return none;
      return { state: { ...s, status: "tracking", tapeStartedAt: e.t, lock: lockDetector.initial() }, effects: [] };
    case "sample": {
      if (s.status !== "tracking" || s.tapeStartedAt === null) return none;
      const timedOut = expired(s, e.t);
      if (timedOut) return miss(s);
      const target = targetAt(s.seed, s.tape, e.t - s.tapeStartedAt);
      const r = lockDetector.step(s.lock, { t: e.t, h: e.h, v: e.v, target });
      if (!r.fired) return { state: { ...s, lock: r.state }, effects: [] };
      return {
        state: { ...s, lock: r.state, status: "locked", results: [...s.results, "locked"] },
        effects: [{ kind: "locked", tape: s.tape, questionId: frameQuestionFor(s.seed, s.tape, s.deck, s.deeperOptIn) }],
      };
    }
    case "tick":
      if (s.status === "tracking" && expired(s, e.t)) return miss(s);
      return none;
    case "next_tape": {
      if (s.status !== "locked" && s.status !== "missed") return none;
      if (s.tape >= TAPES) {
        const locked = s.results.filter((x) => x === "locked").length;
        return { state: { ...s, status: "done" }, effects: [{ kind: "done", locked }] };
      }
      const tape = (s.tape + 1) as TapeNo;
      return { state: { ...s, tape, status: "tracking", tapeStartedAt: e.t, lock: lockDetector.initial() }, effects: [] };
    }
  }
}

function expired(s: TrackingSession, t: number): boolean {
  return !s.practice && s.tapeStartedAt !== null && t - s.tapeStartedAt > TAPE_TIME_LIMIT_MS;
}
function miss(s: TrackingSession): { state: TrackingSession; effects: TrackingEffect[] } {
  return { state: { ...s, status: "missed", results: [...s.results, "missed"] }, effects: [{ kind: "missed", tape: s.tape }] };
}

// ---------- input ----------

export type Hint = "left" | "right" | "hold";
export const HINT_ICON: Record<Hint, string> = { left: "⬅", right: "➡", hold: "✋" };

/** Two-hands mode on one keyboard (FR-G-TRACK-002): A/D turn horizontal (seat 0), ←/→ turn vertical (seat 1). */
export function twoHandsKey(key: string): { seat: Seat; delta: -1 | 1 } | null {
  switch (key) {
    case "a":
    case "A":
      return { seat: 0, delta: -1 };
    case "d":
    case "D":
      return { seat: 0, delta: 1 };
    case "ArrowLeft":
      return { seat: 1, delta: -1 };
    case "ArrowRight":
      return { seat: 1, delta: 1 };
    default:
      return null;
  }
}
