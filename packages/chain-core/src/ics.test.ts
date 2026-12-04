// Validates: FR-TAPE-009, FR-SUMMON-002, FR-SUMMON-006, P-SUMMON-f
import { describe, expect, it } from "vitest";
import { buildCurseIcs, buildSummonIcs, escapeText, foldLine, windowStartOf } from "./ics";
import { octets, parseIcs, parseUtc, prop, unescapeText, unfold } from "./testkit/ics-parse";

const NODE = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("buildCurseIcs (§13.8)", () => {
  it("matches the template byte for byte", () => {
    const ics = buildCurseIcs({
      nodeId: NODE,
      rewindsUsed: 0,
      windowStart: new Date("2026-12-03T04:30:00Z"),
      tz: "Asia/Kolkata",
      siteUrl: "https://sevendays.example",
      now: new Date("2026-12-03T04:31:07.250Z"),
    });
    const expected = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Seven Days//Tape Reminder//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${NODE}-0@sevendays.example`,
      "DTSTAMP:20261203T043107Z",
      "DTSTART:20261209T133000Z",
      "DURATION:PT15M",
      "SUMMARY:Seven Days — your tape",
      "DESCRIPTION:Only kindness lifts it. Open: https://sevendays.example/curse",
      "URL:https://sevendays.example/curse",
      "BEGIN:VALARM",
      "TRIGGER;VALUE=DATE-TIME:20261204T133000Z",
      "ACTION:DISPLAY",
      "DESCRIPTION:The tape is still in your VCR. One text lifts it.",
      "END:VALARM",
      "BEGIN:VALARM",
      "TRIGGER;VALUE=DATE-TIME:20261206T133000Z",
      "ACTION:DISPLAY",
      "DESCRIPTION:Halfway. The static's getting louder (it's harmless).",
      "END:VALARM",
      "BEGIN:VALARM",
      "TRIGGER:-PT0M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Last night of the curse. Your draft is ready.",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    expect(ics).toBe(expected);
  });

  it("a rewound tape gets a new UID suffix and the new window's times", () => {
    const deadline = new Date("2026-12-20T10:00:00Z");
    const ics = buildCurseIcs({
      nodeId: NODE,
      rewindsUsed: 1,
      windowStart: windowStartOf(deadline),
      tz: "America/New_York",
      siteUrl: "https://sevendays.example/some/path",
      now: new Date("2026-12-13T10:00:00Z"),
    });
    const cal = parseIcs(ics);
    const ev = cal.children[0]!;
    expect(prop(ev, "UID")?.value).toBe(`${NODE}-1@sevendays.example`);
    expect(prop(ev, "DTSTART")?.value).toBe("20261220T000000Z"); // Sat 19 Dec 19:00 EST
    expect(ics).not.toMatch(/ATTENDEE|ORGANIZER/);
  });

  it("folds long lines at 75 octets without splitting UTF-8", () => {
    const long = `SUMMARY:${"👻—".repeat(40)}`;
    const folded = foldLine(long);
    for (const line of folded.split("\r\n")) expect(octets(line)).toBeLessThanOrEqual(75);
    expect(unfold(`${folded}\r\n`)).toEqual([long]);
  });

  it("escapes TEXT values", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    expect(unescapeText(escapeText("a,b;c\\d\ne"))).toBe("a,b;c\\d\ne");
  });
});

describe("buildSummonIcs (§13.8 bullets)", () => {
  it("one VEVENT, UTC start/end, one alarm 30 min before, no attendees", () => {
    const ics = buildSummonIcs({
      summonId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      title: "Chai, finally, at the old place",
      startsAt: new Date("2026-12-12T13:30:00Z"),
      durationMin: 90,
      host: "https://sevendays.example",
      now: new Date("2026-12-05T08:00:00Z"),
    });
    const cal = parseIcs(ics);
    const events = cal.children.filter((c) => c.name === "VEVENT");
    expect(events).toHaveLength(1);
    const ev = events[0]!;
    expect(prop(ev, "UID")?.value).toBe("7c9e6679-7425-40de-944b-e07fc1f90ae7@sevendays.example");
    expect(prop(ev, "DTSTART")?.value).toBe("20261212T133000Z");
    expect(
      parseUtc(prop(ev, "DTEND")!.value).getTime() - parseUtc(prop(ev, "DTSTART")!.value).getTime(),
    ).toBe(90 * 60_000);
    expect(unescapeText(prop(ev, "SUMMARY")!.value)).toBe("Chai, finally, at the old place");
    const alarms = ev.children.filter((c) => c.name === "VALARM");
    expect(alarms).toHaveLength(1);
    expect(prop(alarms[0]!, "TRIGGER")?.value).toBe("-PT30M");
    expect(ics).not.toMatch(/ATTENDEE|mailto:/);
  });
});
