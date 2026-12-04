// Validates: FR-CANDLE-001, FR-CANDLE-002, FR-CANDLE-003, FR-CANDLE-004, FR-CANDLE-006,
// P-CANDLE-a, P-CANDLE-b, P-CANDLE-c, P-CANDLE-d, P-CANDLE-e, P-CANDLE-f, P-CANDLE-g,
// P-CANDLE-h, P-CANDLE-i
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DECAY_PER_DAY,
  GRACE_DAYS,
  RELIGHT_TABLE,
  applyBondEvent,
  bandEntryWhisper,
  candleState,
  displayFlame,
  flameNow,
  replay,
  utcDate,
} from "./candle";
import type { BondCandle, BondEventInput, BondEventLog } from "./candle";
import { pairKey } from "./bonds";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 30, 0, 0, 0);

const flameArb = fc.double({ min: 0, max: 100, noNaN: true });
const dayOffsetArb = fc.double({ min: 0, max: 60, noNaN: true });
const kindArb = fc.constantFrom(
  ...(Object.keys(RELIGHT_TABLE) as (keyof typeof RELIGHT_TABLE)[]),
);
/** A small pool of source ids, so duplicates and cap collisions actually happen. */
const sourceArb = fc.constantFrom("s1", "s2", "s3", "s4");

const eventArb = fc.record({
  kind: kindArb,
  sourceId: sourceArb,
  offsetDays: dayOffsetArb,
});

/** Random event logs over 0–60 days, in insertion (time) order. */
const logArb = fc
  .array(eventArb, { maxLength: 24 })
  .map((events) =>
    events
      .slice()
      .sort((a, b) => a.offsetDays - b.offsetDays)
      .map(
        (e): BondEventInput => ({
          kind: e.kind,
          sourceId: e.sourceId,
          at: new Date(T0 + e.offsetDays * DAY),
        }),
      ),
  );

describe("P-CANDLE-a: bounds", () => {
  it("0 ≤ flame_now ≤ 100 for every stored flame, clock and event log", () => {
    fc.assert(
      fc.property(flameArb, dayOffsetArb, logArb, (stored, readAt, events) => {
        const direct = flameNow(stored, new Date(T0), new Date(T0 + readAt * DAY));
        expect(direct).toBeGreaterThanOrEqual(0);
        expect(direct).toBeLessThanOrEqual(100);

        const { bond } = replay(new Date(T0), events);
        expect(bond.storedFlame).toBeGreaterThanOrEqual(0);
        expect(bond.storedFlame).toBeLessThanOrEqual(100);
        const read = flameNow(bond.storedFlame, bond.lastEventAt, new Date(T0 + (60 + readAt) * DAY));
        expect(read).toBeGreaterThanOrEqual(0);
        expect(read).toBeLessThanOrEqual(100);
        expect(displayFlame(read)).toBeGreaterThanOrEqual(0);
        expect(displayFlame(read)).toBeLessThanOrEqual(100);
      }),
    );
  });
});

describe("P-CANDLE-b: monotone decay", () => {
  it("with no events, flame_now(t2) ≤ flame_now(t1) for t2 ≥ t1", () => {
    fc.assert(
      fc.property(flameArb, dayOffsetArb, dayOffsetArb, (stored, d1, d2) => {
        const [early, late] = d1 <= d2 ? [d1, d2] : [d2, d1];
        const first = flameNow(stored, new Date(T0), new Date(T0 + early * DAY));
        const second = flameNow(stored, new Date(T0), new Date(T0 + late * DAY));
        expect(second).toBeLessThanOrEqual(first);
      }),
    );
  });
});

describe("P-CANDLE-c: grace then 5 per day, continuous", () => {
  it("flame_now = stored_flame while now − last_event_at ≤ 2 days", () => {
    fc.assert(
      fc.property(flameArb, fc.double({ min: 0, max: GRACE_DAYS, noNaN: true }), (stored, days) => {
        expect(flameNow(stored, new Date(T0), new Date(T0 + days * DAY))).toBe(stored);
      }),
    );
  });

  it("after the grace window it falls by exactly 5 per day until it hits 0", () => {
    fc.assert(
      // Elapsed time is generated in whole milliseconds, the resolution a Date actually has,
      // so the expectation and the implementation divide the same integer.
      fc.property(flameArb, fc.integer({ min: 0, max: 60 * DAY }), (stored, extraMs) => {
        const now = new Date(T0 + GRACE_DAYS * DAY + extraMs);
        const expected = Math.max(0, Math.min(100, stored - (DECAY_PER_DAY * extraMs) / DAY));
        expect(flameNow(stored, new Date(T0), now)).toBeCloseTo(expected, 9);
      }),
    );
  });

  it("a clock before last_event_at never raises the flame above stored", () => {
    fc.assert(
      fc.property(flameArb, dayOffsetArb, (stored, back) => {
        expect(flameNow(stored, new Date(T0), new Date(T0 - back * DAY))).toBe(stored);
      }),
    );
  });
});

describe("P-CANDLE-d: idempotency", () => {
  it("applying the same (kind, source_id) twice equals applying it once", () => {
    fc.assert(
      fc.property(logArb, kindArb, sourceArb, dayOffsetArb, (events, kind, sourceId, offset) => {
        const { bond, log } = replay(new Date(T0), events);
        const at = new Date(T0 + (60 + offset) * DAY);
        const once = applyBondEvent(bond, log, { kind, sourceId, at });
        const twice = applyBondEvent(once.bond, [...log, once.logEntry], { kind, sourceId, at });
        expect(twice.deltaApplied).toBe(0);
        expect(twice.bond).toEqual(once.bond);
      }),
    );
  });
});

describe("P-CANDLE-e: daily caps", () => {
  it("per UTC day, applied game_move ≤ 10, reaction ≤ 15, relight ≤ 15", () => {
    fc.assert(
      fc.property(logArb, (events) => {
        const { log } = replay(new Date(T0), events);
        const totals = new Map<string, number>();
        for (const entry of log) {
          const key = `${entry.kind}|${utcDate(entry.at)}`;
          totals.set(key, (totals.get(key) ?? 0) + entry.deltaApplied);
        }
        for (const [key, total] of totals) {
          const kind = key.split("|")[0] ?? "";
          if (kind === "game_move") expect(total).toBeLessThanOrEqual(10);
          if (kind === "reaction") expect(total).toBeLessThanOrEqual(15);
          if (kind === "relight") expect(total).toBeLessThanOrEqual(15);
        }
      }),
    );
  });

  it("a capped or repeated event never resets decay", () => {
    fc.assert(
      fc.property(logArb, (events) => {
        let bond: BondCandle = {
          storedFlame: 100,
          lastEventAt: new Date(T0),
          lastBandNotified: null,
        };
        const log: BondEventLog[] = [];
        for (const event of events) {
          const before = bond;
          const res = applyBondEvent(bond, log, event);
          if (res.deltaApplied === 0) {
            expect(res.bond.lastEventAt).toEqual(before.lastEventAt);
            expect(res.bond.storedFlame).toBe(before.storedFlame);
            expect(res.bond.lastBandNotified).toBe(before.lastBandNotified);
          } else {
            expect(res.bond.lastEventAt).toEqual(event.at);
          }
          bond = res.bond;
          log.push(res.logEntry);
        }
      }),
    );
  });
});

describe("P-CANDLE-f: symmetry", () => {
  it("both members read the identical value and state at the same now", () => {
    fc.assert(
      fc.property(
        fc.uuid({ version: 4 }),
        fc.uuid({ version: 4 }),
        logArb,
        dayOffsetArb,
        (a, b, events, offset) => {
          fc.pre(a !== b);
          const { bond } = replay(new Date(T0), events);
          const now = new Date(T0 + (60 + offset) * DAY);
          // Each member reads the one row for the pair; the key is order-independent, and the
          // read takes no viewer, so the two reads cannot differ.
          const rowFromA = pairKey(a, b);
          const rowFromB = pairKey(b, a);
          expect(rowFromA).toEqual(rowFromB);
          const readA = flameNow(bond.storedFlame, bond.lastEventAt, now);
          const readB = flameNow(bond.storedFlame, bond.lastEventAt, now);
          expect(readA).toBe(readB);
          expect(candleState(readA)).toBe(candleState(readB));
          expect(displayFlame(readA)).toBe(displayFlame(readB));
        },
      ),
    );
  });
});

describe("P-CANDLE-g: a relight never lowers the flame", () => {
  it("stored_flame_after ≥ flame_now_before", () => {
    fc.assert(
      fc.property(logArb, kindArb, sourceArb, dayOffsetArb, (events, kind, sourceId, offset) => {
        const { bond, log } = replay(new Date(T0), events);
        const at = new Date(T0 + (60 + offset) * DAY);
        const before = flameNow(bond.storedFlame, bond.lastEventAt, at);
        const res = applyBondEvent(bond, log, { kind, sourceId, at });
        if (res.applied) {
          expect(res.bond.storedFlame).toBeGreaterThanOrEqual(before);
        } else {
          // A refused event leaves the row alone, so the next read is unchanged too.
          expect(flameNow(res.bond.storedFlame, res.bond.lastEventAt, at)).toBe(before);
        }
      }),
    );
  });
});

describe("P-CANDLE-h: one candle_flickering whisper per Lit → Flickering entry", () => {
  /** Sweeps every `stepDays`, relighting whenever `relights[i]` says so. */
  const sweep = (steps: number, stepDays: number, relights: readonly boolean[]) => {
    let bond: BondCandle = { storedFlame: 100, lastEventAt: new Date(T0), lastBandNotified: null };
    const log: BondEventLog[] = [];
    let previousState = candleState(100);
    let entries = 0;
    let whispers = 0;
    let whispersSinceLit = 0;
    let maxWhispersPerEntry = 0;

    for (let i = 0; i < steps; i += 1) {
      const now = new Date(T0 + (i + 1) * stepDays * DAY);
      const state = candleState(flameNow(bond.storedFlame, bond.lastEventAt, now));
      if (previousState === "lit" && state === "flickering") entries += 1;
      previousState = state;

      const entry = bandEntryWhisper(bond, now);
      if (entry.due) {
        whispers += 1;
        whispersSinceLit += 1;
        maxWhispersPerEntry = Math.max(maxWhispersPerEntry, whispersSinceLit);
        bond = { ...bond, lastBandNotified: entry.lastBandNotified };
      }

      if (relights[i] === true) {
        const res = applyBondEvent(bond, log, {
          kind: "relight",
          sourceId: `b1:${utcDate(now)}`,
          at: now,
        });
        bond = res.bond;
        log.push(res.logEntry);
        if (res.applied && candleState(res.bond.storedFlame) === "lit") {
          previousState = "lit";
          whispersSinceLit = 0;
        }
      }
    }
    return { entries, whispers, maxWhispersPerEntry };
  };

  it("never whispers twice without a return to Lit (oscillation around 70)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: 40, maxLength: 60 }),
        fc.double({ min: 0.25, max: 1.5, noNaN: true }),
        (relights, stepDays) => {
          const { entries, whispers, maxWhispersPerEntry } = sweep(
            relights.length,
            stepDays,
            relights,
          );
          expect(maxWhispersPerEntry).toBeLessThanOrEqual(1);
          expect(whispers).toBeLessThanOrEqual(entries);
        },
      ),
    );
  });

  it("a silent bond whispers exactly once as it crosses into Flickering", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.1, max: 1, noNaN: true }), (stepDays) => {
        const steps = Math.ceil(30 / stepDays);
        const { whispers } = sweep(steps, stepDays, []);
        expect(whispers).toBe(1);
      }),
    );
  });
});

describe("P-CANDLE-i: replay", () => {
  it("replaying bond_events from formation reproduces stored flame and last_event_at", () => {
    fc.assert(
      fc.property(logArb, (events) => {
        // Fold once, the way the trigger does on each insert.
        let bond: BondCandle = {
          storedFlame: 100,
          lastEventAt: new Date(T0),
          lastBandNotified: null,
        };
        const log: BondEventLog[] = [];
        for (const event of events) {
          const res = applyBondEvent(bond, log, event);
          bond = res.bond;
          log.push(res.logEntry);
        }

        // Replaying the same log from formation must land on the same row, byte for byte.
        const replayed = replay(new Date(T0), events);
        expect(replayed.bond.storedFlame).toBe(bond.storedFlame);
        expect(replayed.bond.lastEventAt).toEqual(bond.lastEventAt);
        expect(replayed.bond.lastBandNotified).toBe(bond.lastBandNotified);
        expect(replayed.log.map((e) => e.deltaApplied)).toEqual(log.map((e) => e.deltaApplied));

        // And the last applied event is what last_event_at points at.
        const applied = log.filter((e) => e.deltaApplied > 0);
        const last = applied[applied.length - 1];
        expect(replayed.bond.lastEventAt).toEqual(last === undefined ? new Date(T0) : last.at);
      }),
    );
  });
});
