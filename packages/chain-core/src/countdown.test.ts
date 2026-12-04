// Validates: FR-CURSE-021, FR-TAPE-008, P-CORE-g
import { describe, expect, it } from "vitest";
import {
  countdownParts,
  curseDay,
  currentReminderDay,
  reminderSchedule,
  remainingMs,
  serverOffsetFromDateHeader,
  stepCountdown,
  zonedTimeToUtc,
} from "./countdown";

const iso = (s: { d1: Date; d3: Date; d6: Date }) => ({
  d1: s.d1.toISOString(),
  d3: s.d3.toISOString(),
  d6: s.d6.toISOString(),
});

describe("reminderSchedule: 19:00 local on days 1, 3, 6", () => {
  it("IST (no DST): cursed Thu 3 Dec 10:00 IST", () => {
    expect(iso(reminderSchedule(new Date("2026-12-03T04:30:00Z"), "Asia/Kolkata"))).toEqual({
      d1: "2026-12-04T13:30:00.000Z",
      d3: "2026-12-06T13:30:00.000Z",
      d6: "2026-12-09T13:30:00.000Z",
    });
  });

  it("IST uses the local calendar date, not the UTC one", () => {
    // 23:30 IST on 3 Dec: D1 is 19:00 IST on 4 Dec, under 24 h later.
    expect(
      reminderSchedule(new Date("2026-12-03T18:00:00Z"), "Asia/Kolkata").d1.toISOString(),
    ).toBe("2026-12-04T13:30:00.000Z");
    // 01:30 IST on 4 Dec (still 3 Dec in UTC): D1 is 5 Dec.
    expect(
      reminderSchedule(new Date("2026-12-03T20:00:00Z"), "Asia/Kolkata").d1.toISOString(),
    ).toBe("2026-12-05T13:30:00.000Z");
  });

  it("US spring forward (New York, 8 Mar 2026): EST before, EDT after", () => {
    expect(iso(reminderSchedule(new Date("2026-03-06T12:00:00Z"), "America/New_York"))).toEqual({
      d1: "2026-03-08T00:00:00.000Z", // Sat 7 Mar 19:00 EST
      d3: "2026-03-09T23:00:00.000Z", // Mon 9 Mar 19:00 EDT
      d6: "2026-03-12T23:00:00.000Z",
    });
  });

  it("US fall back (New York, 1 Nov 2026): EDT before, EST after", () => {
    expect(iso(reminderSchedule(new Date("2026-10-30T16:00:00Z"), "America/New_York"))).toEqual({
      d1: "2026-10-31T23:00:00.000Z", // Sat 31 Oct 19:00 EDT
      d3: "2026-11-03T00:00:00.000Z", // Mon 2 Nov 19:00 EST
      d6: "2026-11-06T00:00:00.000Z",
    });
  });

  it("US west coast across spring forward (Los Angeles)", () => {
    expect(iso(reminderSchedule(new Date("2026-03-07T20:00:00Z"), "America/Los_Angeles"))).toEqual({
      d1: "2026-03-09T02:00:00.000Z", // Sun 8 Mar 19:00 PDT
      d3: "2026-03-11T02:00:00.000Z",
      d6: "2026-03-14T02:00:00.000Z",
    });
  });

  it("falls back to UTC for an unknown zone", () => {
    expect(
      reminderSchedule(new Date("2026-12-03T04:30:00Z"), "Mars/Olympus_Mons").d1.toISOString(),
    ).toBe("2026-12-04T19:00:00.000Z");
  });

  it("zonedTimeToUtc: gap resolves after the gap, overlap to the earlier instant", () => {
    // 02:30 doesn't exist in New York on 8 Mar 2026 → 03:30 EDT.
    expect(zonedTimeToUtc(2026, 3, 8, 2, 30, "America/New_York").toISOString()).toBe(
      "2026-03-08T07:30:00.000Z",
    );
    // 01:30 happens twice on 1 Nov 2026 → the EDT one.
    expect(zonedTimeToUtc(2026, 11, 1, 1, 30, "America/New_York").toISOString()).toBe(
      "2026-11-01T05:30:00.000Z",
    );
  });
});

describe("countdown", () => {
  const deadline = new Date("2026-12-10T04:30:00Z");

  it("corrects for skew with the Date header (FR-CURSE-021)", () => {
    const client = new Date("2026-12-03T04:35:00Z"); // device 5 min fast
    const offset = serverOffsetFromDateHeader("Thu, 03 Dec 2026 04:30:00 GMT", client);
    expect(offset).toBe(-5 * 60_000);
    expect(remainingMs(deadline, client, offset)).toBe(7 * 86_400_000);
    expect(serverOffsetFromDateHeader("not a date", client)).toBe(0);
    expect(serverOffsetFromDateHeader(null, client)).toBe(0);
  });

  it("splits into days, hours, minutes and never goes negative", () => {
    expect(countdownParts(6 * 86_400_000 + 5 * 3_600_000 + 4 * 60_000 + 59_999)).toEqual({
      days: 6,
      hours: 5,
      minutes: 4,
    });
    expect(countdownParts(-5)).toEqual({ days: 0, hours: 0, minutes: 0 });
    expect(remainingMs(deadline, new Date("2026-12-11T00:00:00Z"), 0)).toBe(0);
  });

  it("stepCountdown never increases for one deadline, and resets on a new one", () => {
    let memo = stepCountdown(null, deadline, new Date("2026-12-04T00:00:00Z"), 0);
    const first = memo.shownMs;
    memo = stepCountdown(memo, deadline, new Date("2026-12-03T23:00:00Z"), 0); // clock jumped back
    expect(memo.shownMs).toBe(first);
    const rewound = new Date("2026-12-20T00:00:00Z");
    memo = stepCountdown(memo, rewound, new Date("2026-12-13T00:00:00Z"), 0);
    expect(memo.shownMs).toBe(7 * 86_400_000);
  });

  it("curse day and the latest due reminder", () => {
    const start = new Date("2026-12-03T04:30:00Z");
    expect(curseDay(start, new Date("2026-12-05T04:29:59Z"))).toBe(1);
    expect(curseDay(start, new Date("2026-12-30T00:00:00Z"))).toBe(7);
    expect(currentReminderDay(start, new Date("2026-12-04T13:29:00Z"), "Asia/Kolkata")).toBeNull();
    expect(currentReminderDay(start, new Date("2026-12-04T13:30:00Z"), "Asia/Kolkata")).toBe(1);
    expect(currentReminderDay(start, new Date("2026-12-07T00:00:00Z"), "Asia/Kolkata")).toBe(3);
    expect(currentReminderDay(start, new Date("2026-12-09T14:00:00Z"), "Asia/Kolkata")).toBe(6);
  });
});
