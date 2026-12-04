// Pure sliding-window model of the drafting limits (§14.8, §15.6, docs/spec-decisions.md #3):
//   per player: 8 per rolling hour and 20 per rolling 24 hours (DRAFT_USER_HOURLY, DRAFT_USER_DAILY);
//   global: 2,000 per rolling 24 hours (DRAFT_DAILY_CAP), after which the route serves templates only.
// The route's real limiter (Postgres `rate_limits`) must behave like this model; P-AI-c checks the model.
// State is immutable: `take` returns a new state. Only allowed calls are recorded.
import { DAY_MS, HOUR_MS } from "@sd/contracts";

export interface DraftLimits {
  readonly perHour: number;
  readonly perDay: number;
  readonly globalPerDay: number;
}

export const DRAFT_LIMITS: DraftLimits = { perHour: 8, perDay: 20, globalPerDay: 2000 };

export interface DraftLimiterState {
  /** Allowed-call timestamps (ms) per player within the last 24 h, oldest first. */
  readonly players: ReadonlyMap<string, readonly number[]>;
  /** Allowed-call timestamps (ms) across all players within the last 24 h, oldest first. */
  readonly global: readonly number[];
}

export type DraftDenyReason = "player_hour" | "player_day" | "global_day";

export type DraftDecision =
  | { readonly allowed: true; readonly remainingThisHour: number }
  | {
      readonly allowed: false;
      readonly reason: DraftDenyReason;
      /** Milliseconds until the window that blocked this call frees one slot. */
      readonly retryAfterMs: number;
      readonly remainingThisHour: number;
    };

const within = (ts: readonly number[], now: number, windowMs: number) =>
  ts.filter((t) => t > now - windowMs);

function retryAfter(
  windowTs: readonly number[],
  limit: number,
  now: number,
  windowMs: number,
): number {
  // The call is allowed again once the oldest in-window entries that exceed (limit - 1) have aged out.
  const idx = windowTs.length - limit;
  const t = windowTs[Math.max(0, idx)] ?? now;
  return Math.max(1, t + windowMs - now + 1);
}

export const draftLimiter = {
  initial(): DraftLimiterState {
    return { players: new Map(), global: [] };
  },

  /** Remaining allowances at `now` without recording anything. */
  peek(
    state: DraftLimiterState,
    playerId: string,
    now: number,
    limits: DraftLimits = DRAFT_LIMITS,
  ) {
    const mine = state.players.get(playerId) ?? [];
    return {
      remainingThisHour: Math.max(0, limits.perHour - within(mine, now, HOUR_MS).length),
      remainingToday: Math.max(0, limits.perDay - within(mine, now, DAY_MS).length),
      globalRemaining: Math.max(0, limits.globalPerDay - within(state.global, now, DAY_MS).length),
    };
  },

  /** Attempt one draft for `playerId` at `now` (ms). Pure: returns the next state and the decision. */
  take(
    state: DraftLimiterState,
    playerId: string,
    now: number,
    limits: DraftLimits = DRAFT_LIMITS,
  ): { state: DraftLimiterState; decision: DraftDecision } {
    const mineDay = within(state.players.get(playerId) ?? [], now, DAY_MS);
    const mineHour = within(mineDay, now, HOUR_MS);
    const globalDay = within(state.global, now, DAY_MS);
    const remainingThisHour = Math.max(0, limits.perHour - mineHour.length);

    const deny = (
      reason: DraftDenyReason,
      ts: readonly number[],
      limit: number,
      windowMs: number,
    ) => ({
      state,
      decision: {
        allowed: false as const,
        reason,
        retryAfterMs: retryAfter(ts, limit, now, windowMs),
        remainingThisHour,
      },
    });
    if (mineHour.length >= limits.perHour)
      return deny("player_hour", mineHour, limits.perHour, HOUR_MS);
    if (mineDay.length >= limits.perDay) return deny("player_day", mineDay, limits.perDay, DAY_MS);
    if (globalDay.length >= limits.globalPerDay)
      return deny("global_day", globalDay, limits.globalPerDay, DAY_MS);

    const players = new Map(state.players);
    // Drop players with nothing left in the 24 h window so the state stays bounded.
    for (const [id, ts] of players)
      if (id !== playerId && within(ts, now, DAY_MS).length === 0) players.delete(id);
    players.set(playerId, [...mineDay, now]);
    return {
      state: { players, global: [...globalDay, now] },
      decision: { allowed: true, remainingThisHour: remainingThisHour - 1 },
    };
  },
};
