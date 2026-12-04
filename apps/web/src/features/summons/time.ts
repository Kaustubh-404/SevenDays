// Time-zone helpers for summons (FR-SUMMON-002): options are picked as wall-clock times in the viewer's zone
// (players.tz, else the browser's), stored in UTC, and shown back in each viewer's own zone. Intl only.

export function browserTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function isValidTz(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The viewer's zone: their profile's tz when valid, else the browser's. */
export function viewerTzFrom(profileTz: string | null | undefined): string {
  return isValidTz(profileTz) ? profileTz : browserTz();
}

type Wall = { y: number; mo: number; d: number; h: number; mi: number };

function wallIn(at: number, tz: string): Wall {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(at));
  const get = (t: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === t)?.value ?? "0");
  return {
    y: get("year"),
    mo: get("month"),
    d: get("day"),
    h: get("hour") % 24,
    mi: get("minute"),
  };
}

/** Offset of `tz` from UTC at instant `at`, in ms (positive east of Greenwich). */
function offsetMs(at: number, tz: string): number {
  const w = wallIn(at, tz);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  return asUtc - Math.floor(at / 60_000) * 60_000;
}

/** "2026-12-05T19:30" read as a wall-clock time in `tz` → the UTC instant (null when malformed). */
export function zonedToUtc(local: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  const guess = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz); // second pass settles DST edges
  const out = new Date(t);
  return Number.isNaN(out.getTime()) ? null : out;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A UTC instant → the `datetime-local` value for that wall-clock time in `tz`. */
export function utcToLocalInput(at: Date, tz: string): string {
  const w = wallIn(at.getTime(), tz);
  return `${w.y}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}`;
}

/** Sensible first suggestions: tomorrow and the day after at 7:30 pm in the viewer's zone. */
export function defaultOptionInputs(now: Date, tz: string): string[] {
  const out: string[] = [];
  for (const days of [1, 2]) {
    const w = wallIn(now.getTime() + days * 86_400_000, tz);
    out.push(`${w.y}-${pad(w.mo)}-${pad(w.d)}T19:30`);
  }
  return out;
}

/** Whole days until `iso`, at least 1 (for "rises again in n days"). */
export function daysUntil(iso: string, now: Date): number {
  return Math.max(1, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000));
}

/** The same wall-clock time one day later (for "Add a time"). */
export function nextDayInput(local: string, tz: string): string {
  const at = zonedToUtc(local, tz);
  return at ? utcToLocalInput(new Date(at.getTime() + 86_400_000), tz) : local;
}
