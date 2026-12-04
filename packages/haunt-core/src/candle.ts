// Candle maths: the exact §8.6 algorithm (FR-CANDLE-001…008, P-CANDLE-a…i).
//
// Pure: no clock reads, no randomness, no I/O. `now` is always injected (§10.4).
//
// `storedFlame` is a continuous real number (the column is numeric), never rounded on write.
// Only the UI rounds, through `displayFlame` = floor.
import { DAY_MS } from "@sd/contracts";
import type { BondEventKind, CandleState } from "@sd/contracts";

export const FLAME_MIN = 0;
export const FLAME_MAX = 100;
/** Days of silence before decay starts. */
export const GRACE_DAYS = 2;
/** Flame lost per day of silence after the grace window. */
export const DECAY_PER_DAY = 5;
/** Band-entry sweep window (§8.6 "between 6 and 30 days ago"). */
export const BAND_SWEEP_MIN_DAYS = 6;
export const BAND_SWEEP_MAX_DAYS = 30;
/** Band thresholds: lit ≥ 70, flickering ≥ 40, embers ≥ 10, else ghosting. */
export const BAND_LIT = 70;
export const BAND_FLICKERING = 40;
export const BAND_EMBERS = 10;

export const clampFlame = (v: number): number => Math.min(FLAME_MAX, Math.max(FLAME_MIN, v));

/** Continuous days between two instants (never floored, §10.5.8). */
export function daysSince(lastEventAt: Date, now: Date): number {
  return (now.getTime() - lastEventAt.getTime()) / DAY_MS;
}

/**
 * `clamp(stored - 5 * max(0, days - 2), 0, 100)` with continuous days.
 * Mirrors the SQL `candle_flame(stored, last_at, now)` (§12.7) within 1e-9.
 */
export function flameNow(storedFlame: number, lastEventAt: Date, now: Date): number {
  const days = daysSince(lastEventAt, now);
  return clampFlame(storedFlame - DECAY_PER_DAY * Math.max(0, days - GRACE_DAYS));
}

/** Mirrors the SQL `candle_state(flame)` (§12.7). */
export function candleState(flame: number): CandleState {
  if (flame >= BAND_LIT) return "lit";
  if (flame >= BAND_FLICKERING) return "flickering";
  if (flame >= BAND_EMBERS) return "embers";
  return "ghosting";
}

/** What the UI shows (§8.6: "The UI displays floor(flame_now)"). */
export const displayFlame = (flame: number): number => Math.floor(clampFlame(flame));

/** `YYYY-MM-DD` in UTC — the day a cap is counted in. */
export function utcDate(at: Date): string {
  return at.toISOString().slice(0, 10);
}

export type RelightDelta = number | "set100";
export interface RelightRule {
  /** `"set100"` means the event sets the flame to 100 outright (`formed`). */
  readonly delta: RelightDelta;
  /** Applied events of this kind allowed per bond, per UTC day, across both members. */
  readonly dailyCap: number | null;
}

/** §8.6 / §12.7 relight table. Caps are per bond, per UTC day, across both members. */
export const RELIGHT_TABLE: Readonly<Record<BondEventKind, RelightRule>> = {
  formed: { delta: "set100", dailyCap: null },
  game_move: { delta: 10, dailyCap: 1 },
  game_finished: { delta: 25, dailyCap: null },
  polaroid_tag: { delta: 15, dailyCap: null },
  reaction: { delta: 5, dailyCap: 3 },
  summon_vote: { delta: 10, dailyCap: null },
  summon_confirmed: { delta: 40, dailyCap: null },
  relight: { delta: 15, dailyCap: 1 },
};

/** Idempotency-key inputs per kind (§8.6 relight table, last column). */
export interface SourceParts {
  formed: { bondId: string };
  game_move: { roomId: string; at: Date };
  game_finished: { roomId: string };
  polaroid_tag: { polaroidId: string; taggedId: string };
  reaction: { polaroidId: string; reactorId: string; reactionKind: string };
  summon_vote: { summonId: string; voterId: string };
  summon_confirmed: { summonId: string };
  relight: { bondId: string; at: Date };
}

/**
 * Builds the `bond_events.source_id` idempotency key exactly as the §8.6 table says.
 * Parts are joined with `:` — e.g. `game_move` = `${roomId}:${utcDate}`.
 */
export function sourceIdFor<K extends BondEventKind>(kind: K, parts: SourceParts[K]): string {
  // The generic parameter does not narrow `parts`, so each branch asserts its own shape.
  switch (kind) {
    case "formed": {
      const p = parts as SourceParts["formed"];
      return p.bondId;
    }
    case "game_move": {
      const p = parts as SourceParts["game_move"];
      return `${p.roomId}:${utcDate(p.at)}`;
    }
    case "game_finished": {
      const p = parts as SourceParts["game_finished"];
      return p.roomId;
    }
    case "polaroid_tag": {
      const p = parts as SourceParts["polaroid_tag"];
      return `${p.polaroidId}:${p.taggedId}`;
    }
    case "reaction": {
      const p = parts as SourceParts["reaction"];
      return `${p.polaroidId}:${p.reactorId}:${p.reactionKind}`;
    }
    case "summon_vote": {
      const p = parts as SourceParts["summon_vote"];
      return `${p.summonId}:${p.voterId}`;
    }
    case "summon_confirmed": {
      const p = parts as SourceParts["summon_confirmed"];
      return p.summonId;
    }
    case "relight": {
      const p = parts as SourceParts["relight"];
      return `${p.bondId}:${utcDate(p.at)}`;
    }
  }
}

/** The candle columns of a `bonds` row (§12.3). */
export interface BondCandle {
  /** numeric 0–100, continuous. */
  storedFlame: number;
  lastEventAt: Date;
  lastBandNotified: CandleState | null;
}

/** A `bond_events` row, in insertion order (§12.3). */
export interface BondEventLog {
  kind: BondEventKind;
  sourceId: string;
  at: Date;
  deltaApplied: number;
  actorId?: string;
}

export interface BondEventInput {
  kind: BondEventKind;
  sourceId: string;
  at: Date;
  actorId?: string;
}

export interface ApplyBondEventResult {
  bond: BondCandle;
  /** 0 for a repeated or capped event; the table delta otherwise (100 for an applied `formed`). */
  deltaApplied: number;
  /** True when the flame and `lastEventAt` moved. */
  applied: boolean;
  logEntry: BondEventLog;
}

/** True when this exact `(kind, sourceId)` was already logged for the bond (P-CANDLE-d). */
export function isRepeatedEvent(
  log: readonly BondEventLog[],
  kind: BondEventKind,
  sourceId: string,
): boolean {
  return log.some((e) => e.kind === kind && e.sourceId === sourceId);
}

/** Applied (delta > 0) events of this kind for the bond within the UTC day of `at`. */
export function appliedCountInDay(
  log: readonly BondEventLog[],
  kind: BondEventKind,
  at: Date,
): number {
  const day = utcDate(at);
  return log.filter((e) => e.kind === kind && e.deltaApplied > 0 && utcDate(e.at) === day).length;
}

/**
 * The `trg_bond_event_relight` semantics (§12.7), in order:
 *  1. same `(kind, sourceId)` already logged → `deltaApplied = 0`;
 *  2. else the kind's per-bond per-UTC-day cap (counted over already **applied** events,
 *     across both members) is reached → `deltaApplied = 0`;
 *  3. else `deltaApplied` = the table delta, and
 *     `storedFlame = min(100, flameNow(storedFlame, lastEventAt, at) + delta)`
 *     (`formed` sets 100), `lastEventAt = at`,
 *     `lastBandNotified = 'lit'` when the new state is lit, else unchanged.
 *
 * A repeated or capped event is still logged but touches neither `storedFlame` nor
 * `lastEventAt`, so it does not reset decay (§8.6: "a capped event is not a relight").
 */
export function applyBondEvent(
  bond: BondCandle,
  log: readonly BondEventLog[],
  event: BondEventInput,
): ApplyBondEventResult {
  const rule = RELIGHT_TABLE[event.kind];
  const repeated = isRepeatedEvent(log, event.kind, event.sourceId);
  const capped =
    !repeated && rule.dailyCap !== null && appliedCountInDay(log, event.kind, event.at) >= rule.dailyCap;

  if (repeated || capped) {
    return {
      bond: { ...bond },
      deltaApplied: 0,
      applied: false,
      logEntry: logEntryOf(event, 0),
    };
  }

  const before = flameNow(bond.storedFlame, bond.lastEventAt, event.at);
  const storedFlame =
    rule.delta === "set100" ? FLAME_MAX : Math.min(FLAME_MAX, before + rule.delta);
  // `formed` records 100 so that "applied" always means `deltaApplied > 0`; the SQL trigger
  // may instead special-case `kind = 'formed'` (§12.7) — both set the flame to 100.
  const deltaApplied = rule.delta === "set100" ? FLAME_MAX : rule.delta;
  const state = candleState(storedFlame);

  return {
    bond: {
      storedFlame,
      lastEventAt: event.at,
      lastBandNotified: state === "lit" ? "lit" : bond.lastBandNotified,
    },
    deltaApplied,
    applied: true,
    logEntry: logEntryOf(event, deltaApplied),
  };
}

function logEntryOf(event: BondEventInput, deltaApplied: number): BondEventLog {
  return {
    kind: event.kind,
    sourceId: event.sourceId,
    at: event.at,
    deltaApplied,
    ...(event.actorId === undefined ? {} : { actorId: event.actorId }),
  };
}

export interface ReplayResult {
  bond: BondCandle;
  log: BondEventLog[];
}

/**
 * Replays `bond_events` from formation (P-CANDLE-i). Formation is `storedFlame = 100`,
 * `lastEventAt = formedAt`, `lastBandNotified = null` (§8.6).
 *
 * Events MUST be given in insertion order (`bond_events.id`), because caps and idempotency
 * read the log as it stood when each event arrived.
 */
export function replay(formedAt: Date, events: readonly BondEventInput[]): ReplayResult {
  let bond: BondCandle = { storedFlame: FLAME_MAX, lastEventAt: formedAt, lastBandNotified: null };
  const log: BondEventLog[] = [];
  for (const event of events) {
    const res = applyBondEvent(bond, log, event);
    bond = res.bond;
    log.push(res.logEntry);
  }
  return { bond, log };
}

export interface BandEntryResult {
  /** True when one `candle_flickering` whisper is due to each member now. */
  due: boolean;
  flame: number;
  state: CandleState;
  /** The value to store after this sweep pass. */
  lastBandNotified: CandleState | null;
  /** False when the bond is outside the 6–30 day sweep window. */
  inSweepWindow: boolean;
}

/**
 * Band-entry whispers (§8.6, §10.5.8 step 4, FR-CANDLE-004, P-CANDLE-h).
 * The sweep only looks at bonds whose `lastEventAt` is 6–30 days ago. One whisper per
 * Lit → Flickering entry: it fires when the state is flickering and `lastBandNotified`
 * is null or `lit`; any relight back to Lit resets `lastBandNotified` to `lit`
 * (see `applyBondEvent`). Embers and Ghosting never notify.
 */
export function bandEntryWhisper(bond: BondCandle, now: Date): BandEntryResult {
  const days = daysSince(bond.lastEventAt, now);
  const flame = flameNow(bond.storedFlame, bond.lastEventAt, now);
  const state = candleState(flame);
  const inSweepWindow = days >= BAND_SWEEP_MIN_DAYS && days <= BAND_SWEEP_MAX_DAYS;
  const due =
    inSweepWindow &&
    state === "flickering" &&
    (bond.lastBandNotified === null || bond.lastBandNotified === "lit");
  return {
    due,
    flame,
    state,
    lastBandNotified: due ? "flickering" : bond.lastBandNotified,
    inSweepWindow,
  };
}

/** Words candle copy must never use (FR-CANDLE-005, §17.11 banned list). */
export const CANDLE_FORBIDDEN_WORDS: readonly string[] = [
  "dying",
  "dead",
  "died",
  "death",
  "neglect",
  "you forgot",
  "abandoned",
  "ignored",
  "failed",
];

/** The §8.6 copy lines. Never shaming. */
export function candleCopy(state: CandleState, name: string): string {
  switch (state) {
    case "lit":
      return "Burning bright.";
    case "flickering":
      return "This candle's flickering. A 2-minute game would do it.";
    case "embers":
      return "Just embers. Say hi?";
    case "ghosting":
      return `${name} is turning back into a ghost… one tape would bring them back.`;
  }
}

/** Screen-reader text (FR-CANDLE-008): "Candle with Meera: flickering, 62 of 100". */
export function candleAriaLabel(state: CandleState, flame: number, name: string): string {
  return `Candle with ${name}: ${state}, ${displayFlame(flame)} of 100`;
}
