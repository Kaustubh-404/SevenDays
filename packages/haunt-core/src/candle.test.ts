// Validates: FR-CANDLE-001, FR-CANDLE-002, FR-CANDLE-003, FR-CANDLE-004, FR-CANDLE-005,
// FR-CANDLE-006, FR-CANDLE-008, P-CANDLE-d, P-CANDLE-e
import { describe, expect, it } from "vitest";
import {
  BAND_SWEEP_MAX_DAYS,
  CANDLE_FORBIDDEN_WORDS,
  RELIGHT_TABLE,
  applyBondEvent,
  bandEntryWhisper,
  candleAriaLabel,
  candleCopy,
  candleState,
  displayFlame,
  flameNow,
  replay,
  sourceIdFor,
  utcDate,
} from "./candle";
import type { BondCandle, BondEventInput, BondEventLog } from "./candle";

/** The bond of the §8.6 worked examples: formed Mon 00:00 UTC with flame 100. */
const MONDAY = new Date("2026-11-30T00:00:00Z");
const at = (iso: string): Date => new Date(iso);
const formed = (): BondCandle => ({
  storedFlame: 100,
  lastEventAt: MONDAY,
  lastBandNotified: null,
});

describe("§8.6 worked examples (every row, exactly)", () => {
  it("the example bond is formed on a Monday at 00:00 UTC", () => {
    expect(MONDAY.getUTCDay()).toBe(1);
  });

  // | When | Event | Calculation | Result |
  it("Wed 00:00 (day 2): read → 100, Lit", () => {
    const flame = flameNow(100, MONDAY, at("2026-12-02T00:00:00Z"));
    expect(flame).toBe(100);
    expect(displayFlame(flame)).toBe(100);
    expect(candleState(flame)).toBe("lit");
  });

  it("Fri 00:00 (day 4): read → 90, Lit", () => {
    const flame = flameNow(100, MONDAY, at("2026-12-04T00:00:00Z"));
    expect(flame).toBe(90);
    expect(displayFlame(flame)).toBe(90);
    expect(candleState(flame)).toBe("lit");
  });

  it("Tue next week 00:00 (day 8): read → 70, Lit (boundary)", () => {
    const flame = flameNow(100, MONDAY, at("2026-12-08T00:00:00Z"));
    expect(flame).toBe(70);
    expect(displayFlame(flame)).toBe(70);
    expect(candleState(flame)).toBe("lit");
  });

  it("Tue 12:00 (day 8.5): read → 67.5 shown as 67, Flickering, first whisper entry", () => {
    const now = at("2026-12-08T12:00:00Z");
    const flame = flameNow(100, MONDAY, now);
    expect(flame).toBe(67.5);
    expect(displayFlame(flame)).toBe(67);
    expect(candleState(flame)).toBe("flickering");

    const entry = bandEntryWhisper(formed(), now);
    expect(entry.due).toBe(true);
    expect(entry.lastBandNotified).toBe("flickering");
  });

  it("Tue 12:00: game_move (+10) → stored 77.5 shown as 77, Lit", () => {
    const now = at("2026-12-08T12:00:00Z");
    const res = applyBondEvent(formed(), [], {
      kind: "game_move",
      sourceId: sourceIdFor("game_move", { roomId: "room-1", at: now }),
      at: now,
    });
    expect(res.applied).toBe(true);
    expect(res.deltaApplied).toBe(10);
    expect(res.bond.storedFlame).toBe(77.5);
    expect(res.bond.lastEventAt).toEqual(now);
    expect(displayFlame(res.bond.storedFlame)).toBe(77);
    expect(candleState(res.bond.storedFlame)).toBe("lit");
    // Any relight that returns the bond to Lit resets last_band_notified.
    expect(res.bond.lastBandNotified).toBe("lit");
  });

  it("Tue 18:00: another game_move → cap reached, delta 0, still 77 Lit", () => {
    const first = at("2026-12-08T12:00:00Z");
    const second = at("2026-12-08T18:00:00Z");
    const log: BondEventLog[] = [
      {
        kind: "game_move",
        sourceId: sourceIdFor("game_move", { roomId: "room-1", at: first }),
        at: first,
        deltaApplied: 10,
      },
    ];
    const bond: BondCandle = { storedFlame: 77.5, lastEventAt: first, lastBandNotified: "lit" };
    // A different room on the same UTC day: the daily cap is what refuses it, not idempotency.
    const res = applyBondEvent(bond, log, {
      kind: "game_move",
      sourceId: sourceIdFor("game_move", { roomId: "room-2", at: second }),
      at: second,
    });
    expect(res.deltaApplied).toBe(0);
    expect(res.applied).toBe(false);
    // A capped event is not a relight: neither the flame nor last_event_at moves.
    expect(res.bond.storedFlame).toBe(77.5);
    expect(res.bond.lastEventAt).toEqual(first);
    const flame = flameNow(res.bond.storedFlame, res.bond.lastEventAt, second);
    expect(flame).toBe(77.5);
    expect(displayFlame(flame)).toBe(77);
    expect(candleState(flame)).toBe("lit");
  });

  it("Tue 19:00: game_finished (+25) → 100, Lit", () => {
    const first = at("2026-12-08T12:00:00Z");
    const now = at("2026-12-08T19:00:00Z");
    const bond: BondCandle = { storedFlame: 77.5, lastEventAt: first, lastBandNotified: "lit" };
    const res = applyBondEvent(bond, [], {
      kind: "game_finished",
      sourceId: sourceIdFor("game_finished", { roomId: "room-1" }),
      at: now,
    });
    expect(res.deltaApplied).toBe(25);
    expect(res.bond.storedFlame).toBe(100);
    expect(displayFlame(res.bond.storedFlame)).toBe(100);
    expect(candleState(res.bond.storedFlame)).toBe("lit");
  });

  it("14 days later, silent: read → 40, Flickering (boundary)", () => {
    const lit = at("2026-12-08T19:00:00Z");
    const flame = flameNow(100, lit, new Date(lit.getTime() + 14 * 86_400_000));
    expect(flame).toBe(40);
    expect(displayFlame(flame)).toBe(40);
    expect(candleState(flame)).toBe("flickering");
  });

  it("14.5 days later: read → 37.5 shown as 37, Embers, no whisper", () => {
    const lit = at("2026-12-08T19:00:00Z");
    const now = new Date(lit.getTime() + 14.5 * 86_400_000);
    const flame = flameNow(100, lit, now);
    expect(flame).toBe(37.5);
    expect(displayFlame(flame)).toBe(37);
    expect(candleState(flame)).toBe("embers");
    // Only a Flickering entry notifies (§8.6).
    expect(bandEntryWhisper({ storedFlame: 100, lastEventAt: lit, lastBandNotified: "lit" }, now).due).toBe(
      false,
    );
  });

  it("20.5 days later: read → 7.5 shown as 7, Ghosting", () => {
    const lit = at("2026-12-08T19:00:00Z");
    const now = new Date(lit.getTime() + 20.5 * 86_400_000);
    const flame = flameNow(100, lit, now);
    expect(flame).toBe(7.5);
    expect(displayFlame(flame)).toBe(7);
    expect(candleState(flame)).toBe("ghosting");
    expect(bandEntryWhisper({ storedFlame: 100, lastEventAt: lit, lastBandNotified: "lit" }, now).due).toBe(
      false,
    );
  });
});

describe("bands", () => {
  it("uses the §8.6 thresholds", () => {
    expect(candleState(100)).toBe("lit");
    expect(candleState(70)).toBe("lit");
    expect(candleState(69.999)).toBe("flickering");
    expect(candleState(40)).toBe("flickering");
    expect(candleState(39.999)).toBe("embers");
    expect(candleState(10)).toBe("embers");
    expect(candleState(9.999)).toBe("ghosting");
    expect(candleState(0)).toBe("ghosting");
  });

  it("floors for display and clamps", () => {
    expect(displayFlame(67.9)).toBe(67);
    expect(displayFlame(-3)).toBe(0);
    expect(displayFlame(140)).toBe(100);
  });
});

describe("relight table and source ids (§8.6)", () => {
  it("matches the table deltas and caps", () => {
    expect(RELIGHT_TABLE).toEqual({
      formed: { delta: "set100", dailyCap: null },
      game_move: { delta: 10, dailyCap: 1 },
      game_finished: { delta: 25, dailyCap: null },
      polaroid_tag: { delta: 15, dailyCap: null },
      reaction: { delta: 5, dailyCap: 3 },
      summon_vote: { delta: 10, dailyCap: null },
      summon_confirmed: { delta: 40, dailyCap: null },
      relight: { delta: 15, dailyCap: 1 },
    });
  });

  it("builds every idempotency key as the table says", () => {
    const when = at("2026-12-08T18:30:00Z");
    expect(utcDate(when)).toBe("2026-12-08");
    expect(sourceIdFor("formed", { bondId: "bond-1" })).toBe("bond-1");
    expect(sourceIdFor("game_move", { roomId: "room-1", at: when })).toBe("room-1:2026-12-08");
    expect(sourceIdFor("game_finished", { roomId: "room-1" })).toBe("room-1");
    expect(sourceIdFor("polaroid_tag", { polaroidId: "pol-1", taggedId: "p2" })).toBe("pol-1:p2");
    expect(
      sourceIdFor("reaction", { polaroidId: "pol-1", reactorId: "p2", reactionKind: "candle" }),
    ).toBe("pol-1:p2:candle");
    expect(sourceIdFor("summon_vote", { summonId: "sum-1", voterId: "p2" })).toBe("sum-1:p2");
    expect(sourceIdFor("summon_confirmed", { summonId: "sum-1" })).toBe("sum-1");
    expect(sourceIdFor("relight", { bondId: "bond-1", at: when })).toBe("bond-1:2026-12-08");
  });

  it("formed sets the flame to 100 outright", () => {
    const bond: BondCandle = {
      storedFlame: 12,
      lastEventAt: at("2026-11-01T00:00:00Z"),
      lastBandNotified: "flickering",
    };
    const now = at("2026-12-01T00:00:00Z");
    const res = applyBondEvent(bond, [], { kind: "formed", sourceId: "bond-1", at: now });
    expect(res.bond.storedFlame).toBe(100);
    expect(res.bond.lastEventAt).toEqual(now);
    expect(res.bond.lastBandNotified).toBe("lit");
  });
});

describe("trigger semantics (§12.7 trg_bond_event_relight)", () => {
  const start = (): BondCandle => ({
    storedFlame: 50,
    lastEventAt: at("2026-12-01T00:00:00Z"),
    lastBandNotified: "flickering",
  });

  it("a repeated (kind, sourceId) applies delta 0 and changes nothing (P-CANDLE-d)", () => {
    const now = at("2026-12-10T00:00:00Z");
    const first = applyBondEvent(start(), [], { kind: "reaction", sourceId: "s1", at: now });
    const second = applyBondEvent(first.bond, [first.logEntry], {
      kind: "reaction",
      sourceId: "s1",
      at: at("2026-12-10T06:00:00Z"),
    });
    expect(second.deltaApplied).toBe(0);
    expect(second.bond).toEqual(first.bond);
  });

  it("counts the per-UTC-day cap over applied events only (P-CANDLE-e)", () => {
    let bond = start();
    const log: BondEventLog[] = [];
    const deltas: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = applyBondEvent(bond, log, {
        kind: "reaction",
        sourceId: `s${i}`,
        at: at(`2026-12-10T0${i}:00:00Z`),
      });
      bond = res.bond;
      log.push(res.logEntry);
      deltas.push(res.deltaApplied);
    }
    expect(deltas).toEqual([5, 5, 5, 0, 0]);
    // The next UTC day starts a fresh cap.
    const nextDay = applyBondEvent(bond, log, {
      kind: "reaction",
      sourceId: "s9",
      at: at("2026-12-11T00:30:00Z"),
    });
    expect(nextDay.deltaApplied).toBe(5);
  });

  it("the cap is per kind, so a relight still lands after a capped game_move", () => {
    const day = at("2026-12-10T10:00:00Z");
    let bond = start();
    const log: BondEventLog[] = [];
    for (const event of [
      { kind: "game_move", sourceId: "r1:2026-12-10", at: day },
      { kind: "game_move", sourceId: "r2:2026-12-10", at: day },
      { kind: "relight", sourceId: "b1:2026-12-10", at: day },
      { kind: "relight", sourceId: "b1:2026-12-10", at: day },
    ] satisfies BondEventInput[]) {
      const res = applyBondEvent(bond, log, event);
      bond = res.bond;
      log.push(res.logEntry);
    }
    expect(log.map((e) => e.deltaApplied)).toEqual([10, 0, 15, 0]);
  });

  it("replay reproduces stored flame and last_event_at (P-CANDLE-i)", () => {
    const events: BondEventInput[] = [
      { kind: "game_move", sourceId: "r1:2026-12-03", at: at("2026-12-03T00:00:00Z") },
      { kind: "game_move", sourceId: "r2:2026-12-03", at: at("2026-12-03T06:00:00Z") },
      { kind: "polaroid_tag", sourceId: "pol:me", at: at("2026-12-12T00:00:00Z") },
      { kind: "summon_confirmed", sourceId: "sum-1", at: at("2026-12-20T00:00:00Z") },
    ];
    const { bond, log } = replay(MONDAY, events);
    expect(log.map((e) => e.deltaApplied)).toEqual([10, 0, 15, 40]);
    // day 3: 95 + 10 → capped at 100; day 9 later: 65 + 15 = 80; day 8 later: 50 + 40 = 90.
    expect(bond.storedFlame).toBe(90);
    expect(bond.lastEventAt).toEqual(at("2026-12-20T00:00:00Z"));
  });
});

describe("band-entry whispers and copy", () => {
  it("only fires inside the 6–30 day sweep window", () => {
    const bond: BondCandle = {
      storedFlame: 100,
      lastEventAt: MONDAY,
      lastBandNotified: null,
    };
    const tooOld = new Date(MONDAY.getTime() + (BAND_SWEEP_MAX_DAYS + 1) * 86_400_000);
    expect(bandEntryWhisper(bond, tooOld).inSweepWindow).toBe(false);
    expect(bandEntryWhisper(bond, tooOld).due).toBe(false);
    const tooSoon = new Date(MONDAY.getTime() + 5 * 86_400_000);
    expect(bandEntryWhisper(bond, tooSoon).due).toBe(false);
  });

  it("does not fire twice without a return to Lit (P-CANDLE-h)", () => {
    const bond: BondCandle = { storedFlame: 100, lastEventAt: MONDAY, lastBandNotified: null };
    const now = at("2026-12-08T12:00:00Z");
    const first = bandEntryWhisper(bond, now);
    expect(first.due).toBe(true);
    const second = bandEntryWhisper({ ...bond, lastBandNotified: first.lastBandNotified }, now);
    expect(second.due).toBe(false);
  });

  it("uses the §8.6 copy and never shames (FR-CANDLE-005)", () => {
    expect(candleCopy("lit", "Meera")).toBe("Burning bright.");
    expect(candleCopy("flickering", "Meera")).toBe(
      "This candle's flickering. A 2-minute game would do it.",
    );
    expect(candleCopy("embers", "Meera")).toBe("Just embers. Say hi?");
    expect(candleCopy("ghosting", "Meera")).toBe(
      "Meera is turning back into a ghost… one tape would bring them back.",
    );
    for (const state of ["lit", "flickering", "embers", "ghosting"] as const) {
      const line = candleCopy(state, "Meera").toLowerCase();
      for (const word of CANDLE_FORBIDDEN_WORDS) {
        expect(line).not.toContain(word);
      }
    }
  });

  it("exposes candle state to screen readers (FR-CANDLE-008)", () => {
    expect(candleAriaLabel("flickering", 62.4, "Meera")).toBe("Candle with Meera: flickering, 62 of 100");
  });
});
