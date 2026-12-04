// Validates: FR-SUMMON-002, FR-SUMMON-006, FR-TAPE-009, P-SUMMON-f
// Generated calendars parse: CRLF only, ≤ 75 octets per line, one VEVENT, UTC times, the right
// duration and alarms; reminder times are 19:00 local on the right calendar days in any zone.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildCurseIcs, buildSummonIcs } from "./ics";
import { localParts, reminderSchedule, zonedTimeToUtc } from "./countdown";
import { octets, parseIcs, parseUtc, prop, unescapeText } from "./testkit/ics-parse";

const ZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "America/New_York",
  "America/Los_Angeles",
  "America/St_Johns",
  "America/Santiago",
  "Europe/London",
  "Europe/Dublin",
  "Australia/Sydney",
  "Australia/Lord_Howe",
  "Pacific/Chatham",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
] as const;
const zoneArb = fc.constantFrom(...ZONES);
// 2026-01-01 … 2028-12-31, so every DST change in that span is crossed.
const instantArb = fc
  .integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2028, 11, 31) })
  .map((ms) => new Date(ms));

function lines(text: string): string[] {
  return text.split("\r\n").slice(0, -1);
}

const normalise = (s: string) =>
  s.replace(/\r\n|\r|\n/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "");

describe("summon .ics (P-SUMMON-f)", () => {
  it("parses as one VEVENT with UTC DTSTART, the option's duration and one alarm 30 min before", () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.string({ unit: "grapheme", minLength: 1, maxLength: 120 }),
        zoneArb,
        fc.record({
          y: fc.integer({ min: 2026, max: 2028 }),
          mo: fc.integer({ min: 1, max: 12 }),
          d: fc.integer({ min: 1, max: 28 }),
          h: fc.integer({ min: 0, max: 23 }),
          mi: fc.constantFrom(0, 15, 30, 45),
        }),
        fc.integer({ min: 15, max: 600 }),
        fc.option(fc.string({ unit: "grapheme", maxLength: 300 }), { nil: undefined }),
        (summonId, title, tz, o, durationMin, description) => {
          const startsAt = zonedTimeToUtc(o.y, o.mo, o.d, o.h, o.mi, tz); // an option picked in `tz`
          const ics = buildSummonIcs({
            summonId,
            title,
            startsAt,
            durationMin,
            host: "sevendays.example",
            now: new Date(Date.UTC(2026, 11, 5)),
            ...(description === undefined ? {} : { description }),
          });
          for (const l of lines(ics)) expect(octets(l)).toBeLessThanOrEqual(75);
          const cal = parseIcs(ics);
          expect(cal.name).toBe("VCALENDAR");
          const events = cal.children.filter((c) => c.name === "VEVENT");
          expect(events).toHaveLength(1);
          const ev = events[0]!;
          const start = prop(ev, "DTSTART")!.value;
          expect(start).toMatch(/^\d{8}T\d{6}Z$/);
          expect(parseUtc(start).getTime()).toBe(Math.floor(startsAt.getTime() / 1000) * 1000);
          expect(parseUtc(prop(ev, "DTEND")!.value).getTime() - parseUtc(start).getTime()).toBe(
            durationMin * 60_000,
          );
          expect(prop(ev, "UID")!.value).toBe(`${summonId}@sevendays.example`);
          expect(unescapeText(prop(ev, "SUMMARY")!.value)).toBe(normalise(title));
          const alarms = ev.children.filter((c) => c.name === "VALARM");
          expect(alarms).toHaveLength(1);
          expect(prop(alarms[0]!, "TRIGGER")!.value).toBe("-PT30M");
          expect(ev.props.some((p) => p.name === "ATTENDEE" || p.name === "ORGANIZER")).toBe(false);
        },
      ),
    );
  });
});

describe("curse .ics and reminder times", () => {
  it("19:00 local on days 1, 3 and 6 of the window, in any zone and across DST", () => {
    fc.assert(
      fc.property(instantArb, zoneArb, (start, tz) => {
        const s = reminderSchedule(start, tz);
        const day0 = localParts(start.getTime(), tz);
        const base = Date.UTC(day0.year, day0.month - 1, day0.day);
        for (const [n, instant] of [
          [1, s.d1],
          [3, s.d3],
          [6, s.d6],
        ] as const) {
          const p = localParts(instant.getTime(), tz);
          expect([p.hour, p.minute]).toEqual([19, 0]);
          expect(Date.UTC(p.year, p.month - 1, p.day)).toBe(base + n * 86_400_000);
        }
        expect(s.d1.getTime()).toBeGreaterThan(start.getTime());
        expect(s.d1 < s.d3 && s.d3 < s.d6).toBe(true);
      }),
    );
  });

  it("the curse file parses, carries no personal data, and its times match the schedule", () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.constantFrom(0 as const, 1 as const),
        instantArb,
        zoneArb,
        (nodeId, rw, start, tz) => {
          const ics = buildCurseIcs({
            nodeId,
            rewindsUsed: rw,
            windowStart: start,
            tz,
            siteUrl: "https://sevendays.example",
            now: start,
          });
          for (const l of lines(ics)) expect(octets(l)).toBeLessThanOrEqual(75);
          const ev = parseIcs(ics).children[0]!;
          const s = reminderSchedule(start, tz);
          expect(parseUtc(prop(ev, "DTSTART")!.value)).toEqual(s.d6);
          const triggers = ev.children.map((a) => prop(a, "TRIGGER")!.value);
          expect(triggers).toHaveLength(3);
          expect(triggers.slice(0, 2).map(parseUtc)).toEqual([s.d1, s.d3]);
          expect(prop(ev, "UID")!.value).toBe(`${nodeId}-${rw}@sevendays.example`);
          expect(prop(ev, "URL")!.value).toBe("https://sevendays.example/curse");
        },
      ),
    );
  });
});
