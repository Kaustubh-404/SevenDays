// iCalendar files (§13.8, RFC 5545): the curse reminder (server, `GET /api/calendar/[nodeId].ics`)
// and the summon file (client-built in `lib/share/ics.ts`). CRLF line endings, lines folded at 75
// octets, no names or ghost data in the curse file.
import { CURSE_MS } from "@sd/contracts";
import { reminderSchedule } from "./countdown";

const CRLF = "\r\n";
const MAX_OCTETS = 75;

function utf8Length(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}

/** Folds one content line at 75 octets without splitting a UTF-8 sequence (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const out: string[] = [];
  let current = "";
  let octets = 0;
  let limit = MAX_OCTETS;
  for (const ch of line) {
    const n = utf8Length(ch.codePointAt(0) ?? 0);
    if (octets + n > limit) {
      out.push(current);
      current = "";
      octets = 0;
      limit = MAX_OCTETS - 1; // continuation lines start with one space
    }
    current += ch;
    octets += n;
  }
  out.push(current);
  return out.join(`${CRLF} `);
}

/** Escapes a TEXT value (backslash, semicolon, comma, newlines); drops other control characters. */
export function escapeText(value: string): string {
  return value
    .replace(/\r\n|\r|\n/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** `YYYYMMDDTHHMMSSZ` in UTC (seconds truncated). */
export function icsUtc(d: Date): string {
  return d
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

function render(lines: readonly string[]): string {
  return lines.map(foldLine).join(CRLF) + CRLF;
}

function hostOf(hostOrUrl: string): string {
  return hostOrUrl.includes("://") ? new URL(hostOrUrl).host : hostOrUrl.replace(/\/.*$/, "");
}

export const CURSE_ICS_TITLE = "Seven Days — your tape";

export type CurseIcsInput = {
  nodeId: string;
  rewindsUsed: 0 | 1;
  /** Start of the current 7-day window: `cursed_at`, or the rewind time (`deadline_at − 7 d`). */
  windowStart: Date;
  /** `players.tz` (IANA). Unknown zones fall back to UTC. */
  tz: string;
  /** Public origin, e.g. `https://sevendays.example`. */
  siteUrl: string;
  now: Date;
};

/** The start of the current window for a node (rewinds move the deadline, §6.3 T12). */
export const windowStartOf = (deadlineAt: Date): Date => new Date(deadlineAt.getTime() - CURSE_MS);

/**
 * The curse reminder file, exactly per §13.8: one VEVENT at D6 19:00 local (as UTC) lasting
 * 15 minutes, alarms at D1 and D3 19:00 local (absolute) and at the event start. After a rewind
 * the UID suffix changes (`-1`) so calendars treat it as a new event.
 */
export function buildCurseIcs(input: CurseIcsInput): string {
  const site = new URL(input.siteUrl);
  const curseUrl = `${site.origin}/curse`;
  const s = reminderSchedule(input.windowStart, input.tz);
  return render([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Seven Days//Tape Reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.nodeId}-${input.rewindsUsed}@${site.host}`,
    `DTSTAMP:${icsUtc(input.now)}`,
    `DTSTART:${icsUtc(s.d6)}`,
    "DURATION:PT15M",
    `SUMMARY:${escapeText(CURSE_ICS_TITLE)}`,
    `DESCRIPTION:${escapeText(`Only kindness lifts it. Open: ${curseUrl}`)}`,
    `URL:${curseUrl}`,
    "BEGIN:VALARM",
    `TRIGGER;VALUE=DATE-TIME:${icsUtc(s.d1)}`,
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText("The tape is still in your VCR. One text lifts it.")}`,
    "END:VALARM",
    "BEGIN:VALARM",
    `TRIGGER;VALUE=DATE-TIME:${icsUtc(s.d3)}`,
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText("Halfway. The static's getting louder (it's harmless).")}`,
    "END:VALARM",
    "BEGIN:VALARM",
    "TRIGGER:-PT0M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText("Last night of the curse. Your draft is ready.")}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
}

export type SummonIcsInput = {
  summonId: string;
  title: string;
  startsAt: Date;
  durationMin: number;
  /** Site host (`sevendays.example`) or origin; only the host is used in the UID. */
  host: string;
  now: Date;
  description?: string;
};

/**
 * A confirmed summon as a calendar file (§13.8 bullets): `UID:<summonId>@<host>`, the title,
 * UTC DTSTART/DTEND from the confirmed option, one alarm 30 minutes before, no attendee emails.
 * Built on the device; it never touches the server.
 */
export function buildSummonIcs(input: SummonIcsInput): string {
  const minutes = Number.isFinite(input.durationMin)
    ? Math.max(1, Math.round(input.durationMin))
    : 60;
  const end = new Date(input.startsAt.getTime() + minutes * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Seven Days//Summon//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.summonId}@${hostOf(input.host)}`,
    `DTSTAMP:${icsUtc(input.now)}`,
    `DTSTART:${icsUtc(input.startsAt)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${escapeText(input.title)}`,
  ];
  if (input.description !== undefined && input.description.length > 0) {
    lines.push(`DESCRIPTION:${escapeText(input.description)}`);
  }
  lines.push(
    "BEGIN:VALARM",
    "TRIGGER:-PT30M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(input.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  );
  return render(lines);
}
