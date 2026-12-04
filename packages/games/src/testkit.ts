// Test helpers (not exported from the package index). Deterministic fake envelopes, move candidates, random play.
import type { CipherEnvelope, Move, RoomKind } from "@sd/contracts";
import fc from "fast-check";
import type { SealPhase } from "./crypto";
import { createRoom, reduceRoom } from "./engine";
import type { CreateRoomOpts, EngineCtx, RoomState } from "./engine";
import { createRng } from "./rng";
import type { Rng } from "./rng";
import type { Seat } from "./types";

export const T0 = new Date("2026-12-02T10:00:00.000Z");
export const HOUR = 3600 * 1000;
export const DAY = 24 * HOUR;
export const at = (ms: number): EngineCtx => ({ now: new Date(T0.getTime() + ms) });
export const ctx0: EngineCtx = at(0);

export const ALL_KINDS: readonly RoomKind[] = [
  "since_we_last_spoke",
  "remember_when",
  "coffin_drop",
  "trick_or_treat",
  "tracking",
];
export const PLAYABLE_KINDS: readonly RoomKind[] = ALL_KINDS.filter((k) => k !== "tracking");

export function hexOf(s: string): string {
  return Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A syntactically valid envelope whose ciphertext encodes a marker (M<hex>Z: no marker is a substring of another). */
export function fakeEnv(marker: string): CipherEnvelope {
  return { v: 1, iv: "AAAAAAAAAAAAAAAA", ct: `M${hexOf(marker)}Z` };
}
export const markerCt = (marker: string): string => `M${hexOf(marker)}Z`;

export type Slot = { seat: Seat; round: number; phase: SealPhase };
/** Envelope factory that records which slot every marker was made for. */
export function envFactory() {
  let n = 0;
  const slots = new Map<string, Slot>();
  const make = (seat: Seat, round: number, phase: SealPhase): CipherEnvelope => {
    const marker = `${seat}.${round}.${phase}.${n++}`;
    slots.set(markerCt(marker), { seat, round, phase });
    return fakeEnv(marker);
  };
  return { make, slots };
}

/** Candidate moves for a seat, legal and illegal, so random scripts probe every branch. */
export function candidateMoves(state: RoomState, seat: Seat, mk: (seat: Seat, round: number, phase: SealPhase) => CipherEnvelope): Move[] {
  const seal = (phase: SealPhase, round: number): Move => ({ type: "seal", phase, round, env: mk(seat, round, phase) });
  const misc: Move[] = [
    { type: "finish" },
    { type: "next_round" },
    { type: "claim_forfeit" },
    { type: "result", summary: { scores: [1, 1] } },
    { type: "result", summary: { scores: [2, 0] } },
  ];
  switch (state.kind) {
    case "since_we_last_spoke": {
      const r = state.game.round;
      return [seal("write", r), seal("guess", r), seal("write", r), seal("guess", r), seal("write", r + 1), seal("answer", r), ...misc, { type: "drop", column: 2 }];
    }
    case "remember_when": {
      const r = state.game.round;
      return [seal("answer", r), seal("mark", r), seal("deeper", r), seal("answer", r), seal("mark", r), seal("answer", r + 1), seal("write", r), ...misc, { type: "result", summary: { scores: [5, 4] } }];
    }
    case "coffin_drop":
      return [0, 1, 2, 3, 4, 5, 6, 7, -1].map((column): Move => ({ type: "drop", column })).concat(misc.slice(0, 3));
    case "trick_or_treat": {
      const r = state.game.round;
      return [
        { type: "choose", round: r, choice: "treat" },
        { type: "choose", round: r, choice: "trick" },
        { type: "choose", round: Math.min(5, r + 1), choice: "treat" },
        { type: "choose", round: Math.max(1, r - 1), choice: "trick" },
        ...misc.slice(0, 2),
      ];
    }
    case "tracking":
      return [{ type: "finish" }, { type: "drop", column: 0 }, { type: "next_round" }];
  }
}

export function legalMoves(state: RoomState, seat: Seat, ctx: EngineCtx): Move[] {
  const { make } = envFactory();
  const seen = new Set<string>();
  return candidateMoves(state, seat, make).filter((m) => {
    const key = JSON.stringify({ ...m, env: undefined });
    if (seen.has(key)) return false;
    const ok = reduceRoom(state, { type: "move", seat, move: m }, ctx).ok;
    if (ok) seen.add(key);
    return ok;
  });
}

export function deepFreeze<T>(x: T): T {
  if (x && typeof x === "object" && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x as Record<string, unknown>)) deepFreeze(v);
  }
  return x;
}

export function activeRoom<K extends RoomKind>(kind: K, extra: Partial<CreateRoomOpts> = {}) {
  return createRoom(kind, { now: T0, seed: "room-seed-1", bothSeated: true, ...extra });
}

/** Play random legal moves (both seats) until the game ends. Returns the move count and final state. */
export function playRandom(kind: RoomKind, rng: Rng, seed = "seed", cap = 10_000): { state: RoomState; moves: number; stuck: boolean } {
  let state: RoomState = createRoom(kind, { now: T0, seed, bothSeated: true });
  let moves = 0;
  while (state.status === "active" && moves < cap) {
    const options = ([0, 1] as Seat[]).flatMap((seat) => legalMoves(state, seat, ctx0).map((move) => ({ seat, move })));
    if (options.length === 0) return { state, moves, stuck: true };
    const { seat, move } = rng.pick(options);
    const r = reduceRoom(state, { type: "move", seat, move }, ctx0);
    if (!r.ok) throw new Error(`legal move rejected: ${r.code}`);
    state = r.state;
    moves++;
  }
  return { state, moves, stuck: false };
}

export const rngOf = (seed: number): Rng => createRng(seed);

// ---------- biased random scripts ----------

export type ScriptStep = { seat: Seat; pick: number; legal: boolean };
/** Mostly legal moves (85 %) so scripts reach deep states, plus illegal probes. */
export const scriptArb = (maxLength = 120) =>
  fc.array(
    fc.record({
      seat: fc.constantFrom<Seat>(0, 1),
      pick: fc.nat(),
      legal: fc.integer({ min: 0, max: 99 }).map((n) => n < 85),
    }),
    { maxLength, size: "max" },
  );

/** Resolve a script step to a concrete (seat, move): a legal move when asked (falling back to the other seat). */
export function resolveStep(
  state: RoomState,
  step: ScriptStep,
  mk: (seat: Seat, round: number, phase: SealPhase) => CipherEnvelope,
  ctx: EngineCtx = ctx0,
): { seat: Seat; move: Move } | null {
  const legalFor = (seat: Seat) =>
    candidateMoves(state, seat, mk).filter((m) => reduceRoom(state, { type: "move", seat, move: m }, ctx).ok);
  if (step.legal) {
    for (const seat of [step.seat, step.seat === 0 ? 1 : 0] as Seat[]) {
      const legal = legalFor(seat);
      if (legal.length > 0) return { seat, move: legal[step.pick % legal.length] as Move };
    }
  }
  const cands = candidateMoves(state, step.seat, mk);
  const move = cands[step.pick % cands.length];
  return move ? { seat: step.seat, move } : null;
}

/** Any contracts Move (valid shapes), for "nothing is accepted" properties. */
export const moveArb: fc.Arbitrary<Move> = fc.oneof(
  fc.record({
    type: fc.constant("seal" as const),
    phase: fc.constantFrom("write" as const, "guess" as const, "answer" as const, "mark" as const, "deeper" as const),
    round: fc.integer({ min: 1, max: 50 }),
    env: fc.string({ minLength: 1, maxLength: 12 }).map((m) => fakeEnv(m)),
  }),
  fc.constant({ type: "next_round" as const }),
  fc.constant({ type: "finish" as const }),
  fc.constant({ type: "claim_forfeit" as const }),
  fc.record({
    type: fc.constant("result" as const),
    summary: fc.record({ scores: fc.tuple(fc.nat({ max: 20 }), fc.nat({ max: 20 })) }),
  }),
  fc.record({ type: fc.constant("drop" as const), column: fc.integer({ min: 0, max: 6 }) }),
  fc.record({
    type: fc.constant("choose" as const),
    round: fc.integer({ min: 1, max: 5 }),
    choice: fc.constantFrom("treat" as const, "trick" as const),
  }),
);
