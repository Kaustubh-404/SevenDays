// The Sealed Envelope engine (§9.1, §10.5.5, FR-ENGINE-*). Pure: (state, event, ctx) → state | error code.
// The route loads the room, checks membership, maps the caller to a seat, calls `reduceRoom`, writes the new state
// with `where version = v` (optimistic concurrency) and then performs the effect descriptions.
import { FORFEIT_AFTER_MS, NUDGE_EVERY_MS, QUICK_KINDS, ROOM_MODE_OF, ROOM_TTL_MS, err, isE2EKind, ok } from "@sd/contracts";
import type { Move, ReducerResult, RoomKind, RoomMode, RoomStatus } from "@sd/contracts";
import * as coffin from "./coffinDrop";
import type { CoffinState } from "./coffinDrop";
import * as rw from "./rememberWhen";
import type { RwState } from "./rememberWhen";
import { agreedScores } from "./sealed";
import * as swls from "./sinceWeLastSpoke";
import type { SwlsState } from "./sinceWeLastSpoke";
import * as track from "./tracking";
import type { TrackingRoomState } from "./tracking";
import * as tot from "./trickOrTreat";
import type { TotState } from "./trickOrTreat";
import { otherSeat } from "./types";
import type { DeckChoice, GameCtx, GameEffect, GameProjection, Pair, Seat } from "./types";

export type GameStateMap = {
  since_we_last_spoke: SwlsState;
  remember_when: RwState;
  coffin_drop: CoffinState;
  trick_or_treat: TotState;
  tracking: TrackingRoomState;
};

/** Why a room ended. */
export type EndReason = "played" | "forfeit" | "abandon" | "expired";

type RoomBase = {
  mode: RoomMode;
  status: RoomStatus;
  seatsJoined: Pair<boolean>;
  /** Incremented by exactly 1 on every accepted event (P-ENGINE-b). */
  version: number;
  winnerSeat: Seat | null;
  createdAt: string;
  expiresAt: string;
  /** When the room became active (both seats in). */
  startedAt: string | null;
  lastMoveAt: string | null;
  lastMoveSeat: Seat | null;
  /** When the room reached a terminal status (finished, abandoned or expired). */
  finishedAt: string | null;
  endReason: EndReason | null;
  /** Who moves first in alternating games (rematches swap it, decision #12). */
  firstSeat: Seat;
};
/** Room state for a kind (distributes over unions, so RoomStateOf<RoomKind> = RoomState). */
export type RoomStateOf<K extends RoomKind> = K extends RoomKind ? RoomBase & { kind: K; game: GameStateMap[K] } : never;
/** Engine state stored in `rooms.state` (jsonb). Discriminated by `kind`. */
export type RoomState = RoomStateOf<RoomKind>;

export type RoomEvent =
  /** Occupy a seat. The route sends seat 0 for the creator (→ own_room) and seat 1 for anyone else. */
  | { type: "join"; seat: Seat }
  | { type: "move"; seat: Seat; move: Move }
  | { type: "abandon"; seat: Seat }
  /** Sweep: 7 days after creation. */
  | { type: "expire" }
  /** alternating_turns only: the waiting seat claims the win after 72 h without a move by the other. */
  | { type: "claim_forfeit"; seat: Seat }
  /** realtime only: end the live session (no move content is ever stored). */
  | { type: "end_session"; seat: Seat };

export type EngineCtx = GameCtx;

interface GameModule<G> {
  reduce(g: G, seat: Seat, move: Move, ctx: GameCtx): ReducerResult<G>;
  project(g: G, viewer: Seat): GameProjection;
  isFinished(g: G): boolean;
  winnerSeat(g: G): Seat | null;
  turnSeat(g: G): Seat | null;
  seatsToAct(g: G): Seat[];
  checkInvariants(g: G): string[];
  MAX_MOVES: number;
}

const MODULES: { [K in RoomKind]: GameModule<GameStateMap[K]> } = {
  since_we_last_spoke: swls,
  remember_when: rw,
  coffin_drop: coffin,
  trick_or_treat: tot,
  tracking: track,
};

const modOf = (s: RoomState): GameModule<RoomState["game"]> =>
  MODULES[s.kind] as unknown as GameModule<RoomState["game"]>;

const withGame = (s: RoomState, game: RoomState["game"]): RoomState => ({ ...s, game }) as RoomState;

export const TERMINAL_STATUSES: readonly RoomStatus[] = ["finished", "abandoned", "expired"];
export const isTerminalStatus = (s: RoomStatus): boolean => TERMINAL_STATUSES.includes(s);
const isQuickKind = (k: RoomKind): boolean => (QUICK_KINDS as readonly string[]).includes(k);

// ---------- creation ----------

export type CreateRoomOpts = {
  now: Date;
  /** The room seed; use the room id (Remember When prompts come from hash(roomId + round)). */
  seed: string;
  /** Who moves first in alternating games (default 0). */
  firstSeat?: Seat;
  /** Quick games started with a bond seat both players at creation (decision #11). */
  bothSeated?: boolean;
  /** Room deck (`deck` on POST /api/rooms: india → in, us → us, mixed). */
  deck?: DeckChoice;
  /** Tracking: no-timer practice mode. */
  practice?: boolean;
};

export function initGame<K extends RoomKind>(kind: K, opts: Omit<CreateRoomOpts, "now" | "bothSeated">): GameStateMap[K] {
  const firstSeat = opts.firstSeat ?? 0;
  const deck = opts.deck ?? "mixed";
  const games: { [P in RoomKind]: () => GameStateMap[P] } = {
    since_we_last_spoke: () => swls.init(opts.seed),
    remember_when: () => rw.init(opts.seed, { deck }),
    coffin_drop: () => coffin.init(opts.seed, { firstSeat }),
    trick_or_treat: () => tot.init(opts.seed),
    tracking: () => track.init(opts.seed, { deck, practice: opts.practice ?? false }),
  };
  return games[kind]();
}

/** A new room: seat 0 is the creator. Status `waiting` unless both seats are seated at creation. Version 0. */
export function createRoom<K extends RoomKind>(kind: K, opts: CreateRoomOpts): RoomStateOf<K> {
  const iso = opts.now.toISOString();
  const both = opts.bothSeated === true;
  const room: RoomBase & { kind: K; game: GameStateMap[K] } = {
    kind,
    mode: ROOM_MODE_OF[kind],
    status: both ? "active" : "waiting",
    seatsJoined: [true, both],
    version: 0,
    game: initGame(kind, opts),
    winnerSeat: null,
    createdAt: iso,
    expiresAt: new Date(opts.now.getTime() + ROOM_TTL_MS).toISOString(),
    startedAt: both ? iso : null,
    lastMoveAt: null,
    lastMoveSeat: null,
    finishedAt: null,
    endReason: null,
    firstSeat: opts.firstSeat ?? 0,
  };
  return room as RoomStateOf<K>;
}

// ---------- concurrency ----------

/** Optimistic concurrency (FR-ENGINE-005): a move must carry the room's current version. */
export function checkVersion(state: Pick<RoomState, "version">, v: number): "version_conflict" | null {
  return v === state.version ? null : "version_conflict";
}

/** `reduceRoom` guarded by the client's version: a stale version never changes state (P-ENGINE-b). */
export function reduceRoomAt(
  state: RoomState,
  version: number,
  event: RoomEvent,
  ctx: EngineCtx,
): ReducerResult<RoomState, GameEffect> {
  const conflict = checkVersion(state, version);
  return conflict ? err(conflict) : reduceRoom(state, event, ctx);
}

// ---------- queries ----------

const expiredByClock = (s: RoomState, now: Date): boolean => now.getTime() >= Date.parse(s.expiresAt);

/** Seats that owe a move now (empty unless active). */
export function seatsToAct(state: RoomState): Seat[] {
  return state.status === "active" ? modOf(state).seatsToAct(state.game) : [];
}

export function turnSeatOf(state: RoomState): Seat | null {
  return state.status === "active" ? modOf(state).turnSeat(state.game) : null;
}

/** alternating_turns: the waiting seat may claim the win after 72 h without a move by the other. */
export function canClaimForfeit(state: RoomState, seat: Seat, now: Date): boolean {
  if (state.status !== "active" || state.mode !== "alternating_turns" || expiredByClock(state, now)) return false;
  const ts = modOf(state).turnSeat(state.game);
  if (ts === null || ts === seat) return false;
  const since = Date.parse(state.lastMoveAt ?? state.startedAt ?? state.createdAt);
  return now.getTime() - since >= FORFEIT_AFTER_MS;
}

/** sealed_rounds: a stuck round can be nudged once per 24 h (WhatsApp hand-off). The route stores lastNudgedAt. */
export function canNudge(state: RoomState, seat: Seat, now: Date, lastNudgedAt: Date | null): boolean {
  if (state.status !== "active" || state.mode !== "sealed_rounds") return false;
  if (!seatsToAct(state).includes(otherSeat(seat))) return false;
  return lastNudgedAt === null || now.getTime() - lastNudgedAt.getTime() >= NUDGE_EVERY_MS;
}

/** Maximum accepted moves per kind; every game reaches `finished` within it (P-ENGINE-d). */
export const maxMoves = (kind: RoomKind): number => MODULES[kind].MAX_MOVES;

/** Moves for realtime rooms are never stored (P-GAME-track-b). */
export const persistsMoves = (kind: RoomKind): boolean => ROOM_MODE_OF[kind] !== "realtime";

// ---------- reducer ----------

function statusError(state: RoomState, now: Date): ReducerResult<never> | null {
  switch (state.status) {
    case "expired":
      return err("room_expired");
    case "finished":
      return err("illegal_move");
    case "abandoned":
    case "waiting":
      return err("illegal_transition");
    case "active":
      return expiredByClock(state, now) ? err("room_expired") : null;
  }
}

function turnEffects(before: RoomState, after: RoomState, actor: Seat | null): GameEffect[] {
  const was = seatsToAct(before);
  return seatsToAct(after)
    .filter((s) => s !== actor && !was.includes(s))
    .map((seat): GameEffect => ({ kind: "turn", seat }));
}

function end(
  state: RoomState,
  status: "finished" | "abandoned" | "expired",
  winnerSeat: Seat | null,
  endReason: EndReason,
  iso: string,
): RoomState {
  return { ...state, status, winnerSeat, endReason, finishedAt: iso, version: state.version + 1 };
}

/**
 * Reduce one room event. Every accepted event increments `version` by exactly 1. Terminal statuses
 * (finished, abandoned, expired) accept nothing (P-ENGINE-g).
 */
export function reduceRoom(state: RoomState, event: RoomEvent, ctx: EngineCtx): ReducerResult<RoomState, GameEffect> {
  const iso = ctx.now.toISOString();
  switch (event.type) {
    case "join": {
      if (event.seat === 0) return err("own_room");
      if (state.seatsJoined[1]) return err("room_full");
      if (state.status !== "waiting" || expiredByClock(state, ctx.now)) return err("room_expired");
      const next: RoomState = {
        ...state,
        seatsJoined: [true, true],
        status: "active",
        startedAt: iso,
        version: state.version + 1,
      };
      return ok(next, turnEffects(state, next, 1));
    }

    case "move": {
      const bad = statusError(state, ctx.now);
      if (bad) return bad;
      if (!state.seatsJoined[event.seat]) return err("not_room_member");
      if (event.move.type === "claim_forfeit") return claimForfeit(state, event.seat, ctx.now);
      if (!persistsMoves(state.kind)) return err("illegal_move");
      const mod = modOf(state);
      const r = mod.reduce(state.game, event.seat, event.move, ctx);
      if (!r.ok) return r;
      let next: RoomState = {
        ...withGame(state, r.state),
        version: state.version + 1,
        lastMoveAt: iso,
        lastMoveSeat: event.seat,
      };
      if (mod.isFinished(r.state)) {
        const winnerSeat = mod.winnerSeat(r.state);
        next = { ...next, status: "finished", winnerSeat, finishedAt: iso, endReason: "played" };
        return ok(next, [{ kind: "moved" }, { kind: "finished", winnerSeat }]);
      }
      return ok(next, [{ kind: "moved" }, ...turnEffects(state, next, event.seat)]);
    }

    case "claim_forfeit": {
      const bad = statusError(state, ctx.now);
      return bad ?? claimForfeit(state, event.seat, ctx.now);
    }

    case "abandon": {
      if (state.status === "expired") return err("room_expired");
      if (isTerminalStatus(state.status)) return err("illegal_transition");
      if (!state.seatsJoined[event.seat]) return err("not_room_member");
      if (expiredByClock(state, ctx.now)) return err("room_expired");
      // Quick games: the other seat wins by forfeit (FR-ENGINE-011). No whisper, no relight (avoids guilt).
      const winner = state.status === "active" && isQuickKind(state.kind) ? otherSeat(event.seat) : null;
      return ok(end(state, "abandoned", winner, "abandon", iso), []);
    }

    case "expire": {
      if (state.status === "expired") return err("room_expired");
      if (isTerminalStatus(state.status)) return err("illegal_transition");
      if (!expiredByClock(state, ctx.now)) return err("illegal_transition");
      return ok(end(state, "expired", null, "expired", iso), []);
    }

    case "end_session": {
      const bad = statusError(state, ctx.now);
      if (bad) return bad;
      if (state.mode !== "realtime") return err("illegal_move");
      return ok(end(state, "finished", null, "played", iso), [{ kind: "finished", winnerSeat: null }]);
    }
  }
}

function claimForfeit(state: RoomState, seat: Seat, now: Date): ReducerResult<RoomState, GameEffect> {
  if (state.mode !== "alternating_turns") return err("illegal_move");
  if (!canClaimForfeit(state, seat, now)) return err("illegal_move");
  const iso = now.toISOString();
  const next: RoomState = { ...end(state, "finished", seat, "forfeit", iso), lastMoveAt: iso, lastMoveSeat: seat };
  return ok(next, [{ kind: "finished", winnerSeat: seat }]);
}

// ---------- projection ----------

export type RoomView = {
  kind: RoomKind;
  mode: RoomMode;
  status: RoomStatus;
  version: number;
  e2e: boolean;
  yourSeat: Seat;
  seatsJoined: Pair<boolean>;
  winnerSeat: Seat | null;
  endReason: EndReason | null;
  createdAt: string;
  expiresAt: string;
  lastMoveAt: string | null;
  finishedAt: string | null;
} & GameProjection;

/**
 * The viewer projection (FR-ENGINE-006). `theirs` never contains the other seat's content for a (round, phase)
 * that both seats haven't sealed (P-ENGINE-a). The route adds roomId, seats, bond and nudge/forfeit flags.
 */
export function project(state: RoomState, viewerSeat: Seat): RoomView {
  const p = modOf(state).project(state.game, viewerSeat);
  return {
    kind: state.kind,
    mode: state.mode,
    status: state.status,
    version: state.version,
    e2e: isE2EKind(state.kind),
    yourSeat: viewerSeat,
    seatsJoined: [state.seatsJoined[0], state.seatsJoined[1]],
    winnerSeat: state.winnerSeat,
    endReason: state.endReason,
    createdAt: state.createdAt,
    expiresAt: state.expiresAt,
    lastMoveAt: state.lastMoveAt,
    finishedAt: state.finishedAt,
    phase: p.phase,
    round: p.round,
    turnSeat: state.status === "active" ? p.turnSeat : null,
    public: p.public,
    yours: p.yours,
    theirs: p.theirs,
  };
}

// ---------- retention ----------

export type RoomSummary = {
  kind: RoomKind;
  status: RoomStatus;
  winnerSeat: Seat | null;
  finishedAt: string | null;
  endReason: EndReason | null;
  scores?: Pair<number>;
};

/** What survives the retention wipe (FR-ENGINE-012): `rooms.state = { summary }`. Scores only, never content. */
export function summarise(state: RoomState): RoomSummary {
  const base: RoomSummary = {
    kind: state.kind,
    status: state.status,
    winnerSeat: state.winnerSeat,
    finishedAt: state.finishedAt,
    endReason: state.endReason,
  };
  let scores: Pair<number> | null = null;
  if (state.kind === "trick_or_treat") scores = [state.game.scores[0], state.game.scores[1]];
  if (state.kind === "since_we_last_spoke" || state.kind === "remember_when") scores = agreedScores(state.game.reported);
  return scores ? { ...base, scores } : base;
}

// ---------- invariants ----------

/** Room + game invariants (P-ENGINE-c). Empty when legal. */
export function checkRoomInvariants(state: RoomState): string[] {
  const v = modOf(state).checkInvariants(state.game).map((x) => `${state.kind}: ${x}`);
  if (!Number.isInteger(state.version) || state.version < 0) v.push("version");
  if (state.mode !== ROOM_MODE_OF[state.kind]) v.push("mode ≠ kind");
  if (!state.seatsJoined[0]) v.push("seat 0 empty");
  if (state.status === "waiting" && state.seatsJoined[1]) v.push("waiting with both seats");
  if ((state.status === "active" || state.status === "finished") && !state.seatsJoined[1]) v.push("active without seat 1");
  if (isTerminalStatus(state.status) !== (state.finishedAt !== null)) v.push("finishedAt ⇔ terminal");
  if (state.winnerSeat !== null && state.status !== "finished" && state.status !== "abandoned") v.push("winner while open");
  if (modOf(state).isFinished(state.game) && state.status !== "finished") v.push("game over but room not finished");
  if (state.status === "finished" && state.endReason === "played" && state.mode !== "realtime") {
    if (!modOf(state).isFinished(state.game)) v.push("finished without the game ending");
  }
  return v;
}
