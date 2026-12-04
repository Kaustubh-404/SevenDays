// Countdown maths and reminder times (FR-CURSE-021, §6.4). Server time is the truth; the client
// corrects for skew with the `Date` header. Time zones use Intl.DateTimeFormat only (no libraries).
import { DAY_MS, REMINDER_DAYS, REMINDER_HOUR_LOCAL } from "@sd/contracts";

/** Milliseconds left: `deadline − (clientNow + serverOffset)`, never below 0 (§6.6 clock skew). */
export function remainingMs(deadlineAt: Date, now: Date, serverOffsetMs: number): number {
  const offset = Number.isFinite(serverOffsetMs) ? serverOffsetMs : 0;
  return Math.max(0, deadlineAt.getTime() - (now.getTime() + offset));
}

/** Whole days, hours and minutes in a remaining duration (floored; negatives read as 0). */
export function countdownParts(ms: number): { days: number; hours: number; minutes: number } {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60_000) : 0;
  return {
    days: Math.floor(total / 1440),
    hours: Math.floor((total % 1440) / 60),
    minutes: total % 60,
  };
}

/**
 * `serverNow − clientNow` from an HTTP `Date` header (RFC 7231 IMF-fixdate). Returns 0 when the
 * header is missing or unparseable, so the countdown falls back to the device clock.
 */
export function serverOffsetFromDateHeader(
  dateHeader: string | null | undefined,
  clientNow: Date,
): number {
  if (dateHeader === null || dateHeader === undefined || dateHeader.trim() === "") return 0;
  const server = Date.parse(dateHeader);
  if (!Number.isFinite(server)) return 0;
  return server - clientNow.getTime();
}

/** What the countdown last showed, for keeping it monotonic between rewinds (P-CORE-g). */
export type CountdownMemo = { deadlineMs: number; shownMs: number };

/**
 * The next value to show. With the same deadline, the shown time never increases, even if a new
 * `Date` header re-estimates the offset or the device clock jumps back. A new deadline (a
 * successful rewind) resets it.
 */
export function stepCountdown(
  prev: CountdownMemo | null,
  deadlineAt: Date,
  now: Date,
  serverOffsetMs: number,
): CountdownMemo {
  const computed = remainingMs(deadlineAt, now, serverOffsetMs);
  const deadlineMs = deadlineAt.getTime();
  if (prev !== null && prev.deadlineMs === deadlineMs) {
    return { deadlineMs, shownMs: Math.min(prev.shownMs, computed) };
  }
  return { deadlineMs, shownMs: computed };
}

// ---------------------------------------------------------------------------------------------
// Time zones with Intl only.

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (f === undefined) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** True if the runtime knows this IANA zone. */
export function isValidTimeZone(tz: string): boolean {
  try {
    formatterFor(tz);
    return true;
  } catch {
    return false;
  }
}

/** A usable zone: the given one if valid, otherwise UTC. */
export function safeTimeZone(tz: string | null | undefined): string {
  return typeof tz === "string" && tz.length > 0 && isValidTimeZone(tz) ? tz : "UTC";
}

type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/** The wall-clock reading in `tz` at `instantMs`. */
export function localParts(instantMs: number, tz: string): LocalParts {
  const out: LocalParts = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const p of formatterFor(tz).formatToParts(new Date(instantMs))) {
    if (p.type in out) out[p.type as keyof LocalParts] = Number(p.value);
  }
  if (out.hour === 24) out.hour = 0; // defensive: some engines print midnight as 24
  return out;
}

/** UTC offset of `tz` at an instant, in ms (local − UTC). */
function offsetMs(instantMs: number, tz: string): number {
  const p = localParts(instantMs, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * The UTC instant at which the wall clock in `tz` reads the given local date and time.
 * Offsets are probed 14 h either side of the wall time (every real zone's offset lies within
 * ±14 h, and zones don't change offset twice in 28 h), so both sides of a DST change are seen.
 * An ambiguous time (fall back) resolves to the earlier instant; a time that doesn't exist
 * (spring-forward gap) resolves to the instant just after the gap.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  tz: string,
): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0);
  const probe = 14 * 3600_000;
  const offsets = new Set([
    offsetMs(wall - probe, tz),
    offsetMs(wall, tz),
    offsetMs(wall + probe, tz),
  ]);
  const candidates = [...offsets].map((o) => wall - o);
  const exact = candidates.filter((t) => offsetMs(t, tz) === wall - t);
  return new Date(exact.length > 0 ? Math.min(...exact) : Math.max(...candidates));
}

export type ReminderSchedule = { d1: Date; d3: Date; d6: Date };

/**
 * Reminder instants for one curse window (§6.4, §13.8): 19:00 local on calendar days 1, 3 and 6
 * after the local date of `windowStart` (`cursed_at`, or the rewind time for a rewound tape),
 * returned as UTC instants. Calendar days, not 24 h blocks, so DST changes keep 19:00 local.
 * An unknown zone falls back to UTC.
 */
export function reminderSchedule(windowStart: Date, tz: string): ReminderSchedule {
  const zone = safeTimeZone(tz);
  const start = localParts(windowStart.getTime(), zone);
  const at = (n: number): Date => {
    const d = new Date(Date.UTC(start.year, start.month - 1, start.day + n));
    return zonedTimeToUtc(
      d.getUTCFullYear(),
      d.getUTCMonth() + 1,
      d.getUTCDate(),
      REMINDER_HOUR_LOCAL,
      0,
      zone,
    );
  };
  const [a, b, c] = REMINDER_DAYS;
  return { d1: at(a), d3: at(b), d6: at(c) };
}

/** Whole days since the window started, 0–7 (D0…D7 in §6.4). */
export function curseDay(windowStart: Date, now: Date): number {
  const days = Math.floor((now.getTime() - windowStart.getTime()) / DAY_MS);
  return Math.min(7, Math.max(0, days));
}

/**
 * The latest reminder that is due (`1`, `3` or `6`), or null before D1 19:00 local. Used for the
 * in-app `curse_reminder` (whisper payload `day`).
 */
export function currentReminderDay(windowStart: Date, now: Date, tz = "UTC"): 1 | 3 | 6 | null {
  const s = reminderSchedule(windowStart, tz);
  const t = now.getTime();
  if (t >= s.d6.getTime()) return 6;
  if (t >= s.d3.getTime()) return 3;
  if (t >= s.d1.getTime()) return 1;
  return null;
}
