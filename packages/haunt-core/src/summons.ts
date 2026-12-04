// Summons: the pure summon reducer, hand-off text and option formatting
// (§8.9, §10.5.7, FR-SUMMON-001…010, P-SUMMON-a…e).
//
// Pure: `now` is injected, ids are injected, and Intl is the only formatting dependency.
import {
  SUMMON_DEFAULT_DURATION,
  SUMMON_MAX_RISES,
  SUMMON_MIN_LEAD_MS,
  SUMMON_RISE_EVERY_MS,
  err,
  ok,
} from "@sd/contracts";
import type {
  Effect,
  ReducerErr,
  ReducerResult,
  SummonKind,
  SummonStatus,
  SummonVoteValue,
} from "@sd/contracts";

/** A summon expires 7 days after the third rise, i.e. 28 days after creation (§8.9 step 5). */
export const SUMMON_TTL_MS = (SUMMON_MAX_RISES + 1) * SUMMON_RISE_EVERY_MS;
/** At most 4 live (future) options at any time: `SummonVoteRequest` carries at most 4 votes. */
export const SUMMON_MAX_OPTIONS = 4;
export const SUMMON_MIN_OPTIONS = 2;
export const SUMMON_MAX_INVITEES = 5;
export const SUMMON_MIN_INVITEES = 1;
export const SUMMON_TITLE_MAX = 60;

export interface SummonOption {
  id: string;
  startsAt: Date;
  durationMin: number;
}

export interface SummonOptionInput {
  id: string;
  startsAt: Date;
  durationMin?: number;
}

export interface SummonVote {
  voter: string;
  optionId: string;
  value: SummonVoteValue;
}

/** The `summons` row plus its members, options and votes (§12.5). */
export interface Summon {
  id: string;
  creator: string;
  creatorTz: string;
  kind: SummonKind;
  title: string;
  status: SummonStatus;
  /** The creator first, then the invitees. */
  members: string[];
  options: SummonOption[];
  votes: SummonVote[];
  riseCount: number;
  nextRiseAt: Date;
  confirmedOptionId: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
}

export type SummonEvent =
  | {
      type: "create";
      creator: string;
      kind: SummonKind;
      title: string;
      inviteeIds: readonly string[];
      /** The creator's active-bond player ids at creation (P-SUMMON-d). */
      activeBondIdsOfCreator: readonly string[];
      options: readonly SummonOptionInput[];
      tz: string;
    }
  | { type: "vote"; voter: string; votes: readonly { optionId: string; value: SummonVoteValue }[] }
  | { type: "confirm"; by: string; optionId: string }
  | { type: "cancel"; by: string }
  | { type: "add_options"; by: string; options: readonly SummonOptionInput[] }
  | { type: "rise" }
  | { type: "member_removed"; player: string };

/** An active bond between two members, for `summon_vote` / `summon_confirmed` bond events. */
export interface MemberBond {
  bondId: string;
  a: string;
  b: string;
}

export interface SummonCtx {
  now: Date;
  /** Required by `create`: the id to give the new row (reducers never generate ids). */
  summonId?: string;
  /** Active bonds among the members. Missing bonds simply produce no bond event. */
  bonds?: readonly MemberBond[];
}

export type SummonResult = ReducerResult<Summon, Effect>;

const byStart = (a: SummonOption, b: SummonOption): number => {
  const d = a.startsAt.getTime() - b.startsAt.getTime();
  if (d !== 0) return d;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

export function isOptionPast(option: SummonOption, now: Date): boolean {
  return option.startsAt.getTime() <= now.getTime();
}

export function allOptionsPast(summon: Summon, now: Date): boolean {
  return summon.options.every((o) => isOptionPast(o, now));
}

export function futureOptions(summon: Summon, now: Date): SummonOption[] {
  return summon.options.filter((o) => !isOptionPast(o, now)).sort(byStart);
}

function findBond(bonds: readonly MemberBond[] | undefined, x: string, y: string): MemberBond | null {
  if (bonds === undefined) return null;
  return (
    bonds.find((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x)) ?? null
  );
}

/**
 * The option that an auto-confirm would pick: the earliest option, still in the future, that
 * every member (creator included) voted `yes` on (P-SUMMON-b, FR-SUMMON-004). Null when there
 * is none.
 */
export function autoConfirmOption(summon: Summon, now: Date): SummonOption | null {
  const candidates = futureOptions(summon, now).filter((option) =>
    summon.members.every((member) =>
      summon.votes.some(
        (v) => v.voter === member && v.optionId === option.id && v.value === "yes",
      ),
    ),
  );
  return candidates[0] ?? null;
}

function confirmEffects(summon: Summon, actorId: string, ctx: SummonCtx): Effect[] {
  const effects: Effect[] = summon.members.map((member) => ({
    kind: "whisper",
    to: member,
    whisperKind: "summon_confirmed",
    refId: summon.id,
  }));
  // +40 on every active bond among the members, idempotent on the summon id (§8.6 table).
  for (const bond of ctx.bonds ?? []) {
    if (summon.members.includes(bond.a) && summon.members.includes(bond.b)) {
      effects.push({
        kind: "bond_event",
        bondId: bond.bondId,
        eventKind: "summon_confirmed",
        sourceId: summon.id,
        actorId,
      });
    }
  }
  return effects;
}

function confirmed(summon: Summon, option: SummonOption, now: Date): Summon {
  return { ...summon, status: "confirmed", confirmedOptionId: option.id, confirmedAt: now };
}

/** Status gate shared by vote, confirm, cancel and add_options. */
function openGate(summon: Summon, forConfirm: boolean): ReducerErr | null {
  switch (summon.status) {
    case "open":
      return null;
    case "confirmed":
      return err("already_confirmed");
    case "expired":
      return err("summon_expired");
    case "cancelled":
      // A cancelled summon is gone: votes read it as expired, the creator's own actions as
      // "can't be confirmed" (`not_confirmable`).
      return err(forConfirm ? "not_confirmable" : "summon_expired");
  }
}

function validateOptionInputs(
  options: readonly SummonOptionInput[],
  now: Date,
  existingIds: ReadonlySet<string>,
  defaultDuration: number,
): ReducerResult<SummonOption[], never> {
  const seen = new Set<string>();
  const out: SummonOption[] = [];
  for (const input of options) {
    if (input.id.length === 0) return err("invalid_request");
    if (seen.has(input.id) || existingIds.has(input.id)) return err("invalid_request");
    seen.add(input.id);
    const lead = input.startsAt.getTime() - now.getTime();
    if (lead <= 0) return err("option_past");
    // Each option must be at least 30 minutes in the future (§8.9 step 1).
    if (lead < SUMMON_MIN_LEAD_MS) return err("invalid_request");
    if (input.durationMin !== undefined && (input.durationMin < 15 || input.durationMin > 600)) {
      return err("invalid_request");
    }
    out.push({
      id: input.id,
      startsAt: input.startsAt,
      durationMin: input.durationMin ?? defaultDuration,
    });
  }
  return ok(out, []);
}

/**
 * The summon reducer.
 *
 * Invariants it keeps:
 *  - members are the creator plus 1–5 invitees, each an active bond of the creator at creation
 *    (P-SUMMON-d); a block or ended bond removes a member, and a summon left with the creator
 *    alone is cancelled (§8.10);
 *  - 2–4 options at creation and at most 4 live options after that, each ≥ 30 minutes in the
 *    future when it is added;
 *  - votes only from members, only while open, never on a past option (P-SUMMON-e);
 *  - auto-confirm iff every member voted `yes` on a common future option, choosing the
 *    earliest (P-SUMMON-b); the creator may confirm any valid future option (P-SUMMON-a);
 *  - `riseCount ≤ 3`, then `expired` 7 days after the third rise (P-SUMMON-c).
 */
export function summonReducer(summon: Summon | null, event: SummonEvent, ctx: SummonCtx): SummonResult {
  if (event.type === "create") {
    if (summon !== null) return err("invalid_request");
    const id = ctx.summonId ?? "";
    if (id.length === 0) return err("invalid_request");

    const title = event.title.trim();
    if (title.length === 0 || title.length > SUMMON_TITLE_MAX) return err("invalid_request");

    const invitees = [...new Set(event.inviteeIds)];
    if (invitees.length !== event.inviteeIds.length) return err("invalid_request");
    if (invitees.length < SUMMON_MIN_INVITEES || invitees.length > SUMMON_MAX_INVITEES) {
      return err("invalid_request");
    }
    if (invitees.includes(event.creator)) return err("invalid_request");
    const bonds = new Set(event.activeBondIdsOfCreator);
    for (const invitee of invitees) {
      if (!bonds.has(invitee)) return err("not_bonded");
    }

    if (
      event.options.length < SUMMON_MIN_OPTIONS ||
      event.options.length > SUMMON_MAX_OPTIONS
    ) {
      return err("invalid_request");
    }
    const parsed = validateOptionInputs(
      event.options,
      ctx.now,
      new Set(),
      SUMMON_DEFAULT_DURATION[event.kind],
    );
    if (!parsed.ok) return parsed;
    const options = parsed.state;

    const created: Summon = {
      id,
      creator: event.creator,
      creatorTz: event.tz,
      kind: event.kind,
      title,
      status: "open",
      members: [event.creator, ...invitees],
      options: options.sort(byStart),
      votes: [],
      riseCount: 0,
      nextRiseAt: new Date(ctx.now.getTime() + SUMMON_RISE_EVERY_MS),
      confirmedOptionId: null,
      createdAt: ctx.now,
      confirmedAt: null,
      cancelledAt: null,
    };
    // FR-SUMMON-001: a summon_new whisper to each invitee (not the creator).
    const effects: Effect[] = invitees.map((invitee) => ({
      kind: "whisper",
      to: invitee,
      whisperKind: "summon_new",
      refId: id,
    }));
    return ok(created, effects);
  }

  if (summon === null) return err("not_found");

  switch (event.type) {
    case "vote": {
      if (!summon.members.includes(event.voter)) return err("forbidden");
      const gate = openGate(summon, false);
      if (gate !== null) return gate;
      if (event.votes.length === 0) return err("invalid_request");

      const byId = new Map(summon.options.map((o) => [o.id, o]));
      const seen = new Set<string>();
      for (const vote of event.votes) {
        const option = byId.get(vote.optionId);
        if (option === undefined) return err("not_found");
        if (isOptionPast(option, ctx.now)) return err("option_past");
        if (seen.has(vote.optionId)) return err("invalid_request");
        seen.add(vote.optionId);
      }

      // Upsert: the member's vote per option, editable until confirmation (FR-SUMMON-003).
      const kept = summon.votes.filter(
        (v) => !(v.voter === event.voter && seen.has(v.optionId)),
      );
      const voted: Summon = {
        ...summon,
        votes: [
          ...kept,
          ...event.votes.map((v) => ({ voter: event.voter, optionId: v.optionId, value: v.value })),
        ],
      };

      const effects: Effect[] = [];
      // +10 on the voter ↔ creator bond, idempotent on `summonId:voterId` (§8.6 table).
      if (event.voter !== summon.creator) {
        const bond = findBond(ctx.bonds, event.voter, summon.creator);
        if (bond !== null) {
          effects.push({
            kind: "bond_event",
            bondId: bond.bondId,
            eventKind: "summon_vote",
            sourceId: `${summon.id}:${event.voter}`,
            actorId: event.voter,
          });
        }
      }

      const auto = autoConfirmOption(voted, ctx.now);
      if (auto !== null) {
        const next = confirmed(voted, auto, ctx.now);
        return ok(next, [...effects, ...confirmEffects(next, event.voter, ctx)]);
      }
      return ok(voted, effects);
    }

    case "confirm": {
      if (event.by !== summon.creator) return err("forbidden");
      const gate = openGate(summon, true);
      if (gate !== null) return gate;
      const option = summon.options.find((o) => o.id === event.optionId);
      if (option === undefined) return err("not_found");
      // FR-SUMMON-005: any option, regardless of votes — but it must still be in the future.
      if (isOptionPast(option, ctx.now)) return err("option_past");
      const next = confirmed(summon, option, ctx.now);
      return ok(next, confirmEffects(next, event.by, ctx));
    }

    case "cancel": {
      if (event.by !== summon.creator) return err("forbidden");
      const gate = openGate(summon, true);
      if (gate !== null) return gate;
      const next: Summon = { ...summon, status: "cancelled", cancelledAt: ctx.now };
      // §10.5.7 step 7: members get a summon_new whisper with payload { cancelled: true }.
      const effects: Effect[] = summon.members
        .filter((member) => member !== summon.creator)
        .map((member) => ({
          kind: "whisper",
          to: member,
          whisperKind: "summon_new",
          refId: summon.id,
          payload: { cancelled: true },
        }));
      return ok(next, effects);
    }

    case "add_options": {
      if (event.by !== summon.creator) return err("forbidden");
      const gate = openGate(summon, true);
      if (gate !== null) return gate;
      if (event.options.length === 0 || event.options.length > SUMMON_MAX_OPTIONS) {
        return err("invalid_request");
      }
      const parsed = validateOptionInputs(
        event.options,
        ctx.now,
        new Set(summon.options.map((o) => o.id)),
        SUMMON_DEFAULT_DURATION[summon.kind],
      );
      if (!parsed.ok) return parsed;
      const added = parsed.state;
      const live = futureOptions(summon, ctx.now).length + added.length;
      if (live > SUMMON_MAX_OPTIONS) return err("invalid_request");
      // FR-SUMMON-008: adding times doesn't notify anyone; the plan rises on its own schedule.
      return ok({ ...summon, options: [...summon.options, ...added].sort(byStart) }, []);
    }

    case "rise": {
      if (summon.status !== "open") return err("illegal_transition");
      if (ctx.now.getTime() - summon.createdAt.getTime() >= SUMMON_TTL_MS) {
        // 7 days after the third rise (§8.9 step 5): back to its grave, no whisper.
        return ok({ ...summon, status: "expired" }, []);
      }
      if (ctx.now.getTime() < summon.nextRiseAt.getTime()) return err("illegal_transition");
      if (summon.riseCount >= SUMMON_MAX_RISES) return err("illegal_transition");
      const rise = summon.riseCount + 1;
      const next: Summon = {
        ...summon,
        riseCount: rise,
        nextRiseAt: new Date(ctx.now.getTime() + SUMMON_RISE_EVERY_MS),
      };
      // FR-SUMMON-007: a summon_new whisper to all members, payload { rise }.
      const effects: Effect[] = summon.members.map((member) => ({
        kind: "whisper",
        to: member,
        whisperKind: "summon_new",
        refId: summon.id,
        payload: { rise },
      }));
      return ok(next, effects);
    }

    case "member_removed": {
      // §8.10: a block or an ended bond removes the member. Nobody is told.
      if (!summon.members.includes(event.player)) return ok(summon, []);
      const members = summon.members.filter((m) => m !== event.player);
      const votes = summon.votes.filter((v) => v.voter !== event.player);
      const next: Summon = { ...summon, members, votes };
      if (summon.status !== "open") return ok(next, []);
      if (event.player === summon.creator || members.length <= 1) {
        return ok({ ...next, status: "cancelled", cancelledAt: ctx.now }, []);
      }
      // "Every member" is now a smaller set, so a plan the people still in it all said yes to
      // auto-confirms here too (FR-SUMMON-004, P-SUMMON-b holds as a state invariant).
      const auto = autoConfirmOption(next, ctx.now);
      if (auto !== null) {
        const done = confirmed(next, auto, ctx.now);
        return ok(done, confirmEffects(done, summon.creator, ctx));
      }
      return ok(next, []);
    }
  }
}

// ---------------------------------------------------------------------------
// Formatting (Intl only; no locale data of our own)
// ---------------------------------------------------------------------------

function partsIn(
  at: Date,
  tz: string,
  options: Intl.DateTimeFormatOptions,
): Record<string, string> {
  const formatter = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: tz });
  const out: Record<string, string> = {};
  for (const part of formatter.formatToParts(at)) out[part.type] = part.value;
  return out;
}

/** "7:30 pm" — assembled from parts so the output doesn't drift with ICU spacing. */
export function formatTimeIn(at: Date, tz: string): string {
  const p = partsIn(at, tz, { hour: "numeric", minute: "2-digit", hour12: true });
  const hour = p["hour"] ?? "";
  const minute = p["minute"] ?? "00";
  const period = (p["dayPeriod"] ?? "").toLowerCase();
  return `${hour}:${minute} ${period}`.trim();
}

/** "Sat" */
export function formatWeekdayIn(at: Date, tz: string): string {
  return partsIn(at, tz, { weekday: "short" })["weekday"] ?? "";
}

/** "Sat 6 Dec" */
export function formatDateIn(at: Date, tz: string): string {
  const p = partsIn(at, tz, { weekday: "short", day: "numeric", month: "short" });
  return `${p["weekday"] ?? ""} ${p["day"] ?? ""} ${p["month"] ?? ""}`.trim();
}

/** The city a zone is named after: `America/Toronto` → "Toronto". */
export function zoneCity(tz: string): string {
  const last = tz.split("/").pop() ?? tz;
  return last.replace(/_/g, " ");
}

/**
 * The WhatsApp hand-off line per the §8.9 table (FR-SUMMON-006).
 * `{date}` and `{time}` are rendered in `tz`.
 */
export function handoffText(kind: SummonKind, title: string, startsAt: Date, tz: string): string {
  const date = formatDateIn(startsAt, tz);
  const time = formatTimeIn(startsAt, tz);
  switch (kind) {
    case "call":
      return `It's happening: our call on ${date} at ${time} 📞`;
    case "meet":
      return `It's happening: ${title}, ${date} at ${time} 🕯`;
    case "game_night":
      return `Arcade night: ${date} ${time}. Bring your best Coffin Drop.`;
    case "watch":
      return `Watch party: ${title}, ${date} ${time} 🍿`;
  }
}

/**
 * One option, in the viewer's own zone, with the creator's zone in small text when the clock
 * time differs (§8.9 step 2): "Sat 7:30 pm your time · 9:00 am in Toronto".
 */
export function formatOptionForViewer(startsAt: Date, viewerTz: string, creatorTz: string): string {
  const mine = `${formatWeekdayIn(startsAt, viewerTz)} ${formatTimeIn(startsAt, viewerTz)} your time`;
  if (creatorTz === viewerTz) return mine;
  const theirs = formatTimeIn(startsAt, creatorTz);
  if (theirs === formatTimeIn(startsAt, viewerTz)) return mine;
  return `${mine} · ${theirs} in ${zoneCity(creatorTz)}`;
}
