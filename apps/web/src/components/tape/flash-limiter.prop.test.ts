// Validates: FR-TAPE-006 | Property: P-TAPE-a
// P-TAPE-a: the flash limiter never lets more than 3 flashes occur in any 1 s window.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FLASH_BUDGET, FlashLimiter, admitFlashes, maxInAnyWindow } from "./flash-limiter";

/** Glitch-event streams: bursts, ties, sub-millisecond gaps, long quiet stretches, any order. */
const timestamp = fc.oneof(
  fc.integer({ min: 0, max: 20_000 }),
  fc.double({ min: 0, max: 20_000, noNaN: true, noDefaultInfinity: true }),
);
const burstyStream = fc
  .array(
    fc.record({
      at: fc.integer({ min: 0, max: 15_000 }),
      count: fc.integer({ min: 1, max: 12 }),
      gap: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 400, noNaN: true })),
    }),
    { maxLength: 20 },
  )
  .map((bursts) => bursts.flatMap(({ at, count, gap }) => Array.from({ length: count }, (_, i) => at + i * gap)));
const stream = fc.oneof(fc.array(timestamp, { maxLength: 200 }), burstyStream);
const budget = fc.record({
  maxFlashes: fc.integer({ min: 0, max: 6 }),
  windowMs: fc.integer({ min: 0, max: 3_000 }),
});

const isSorted = (xs: readonly number[]) => xs.every((x, i) => i === 0 || (xs[i - 1] as number) <= x);

function countInClosedWindow(sorted: readonly number[], from: number, to: number): number {
  return sorted.filter((x) => x >= from && x <= to).length;
}

describe("P-TAPE-a flash limiter", () => {
  it("never admits more than 3 flashes in any closed 1 s window", () => {
    fc.assert(
      fc.property(stream, (events) => {
        const admitted = admitFlashes(events);
        expect(maxInAnyWindow(admitted, FLASH_BUDGET.windowMs)).toBeLessThanOrEqual(FLASH_BUDGET.maxFlashes);
        // Equivalent form: any 4 consecutive admitted flashes span more than 1 s.
        for (let i = 3; i < admitted.length; i++) {
          expect((admitted[i] as number) - (admitted[i - 3] as number)).toBeGreaterThan(FLASH_BUDGET.windowMs);
        }
      }),
    );
  });

  it("holds for any budget, including window edges", () => {
    fc.assert(
      fc.property(stream, budget, (events, b) => {
        const admitted = admitFlashes(events, b);
        for (const a of admitted) {
          // Windows that start or end exactly on an admitted event are the tightest ones.
          expect(countInClosedWindow(admitted, a, a + b.windowMs)).toBeLessThanOrEqual(b.maxFlashes);
          expect(countInClosedWindow(admitted, a - b.windowMs, a)).toBeLessThanOrEqual(b.maxFlashes);
        }
      }),
    );
  });

  it("only drops, never invents or moves, events; output is time-ordered", () => {
    fc.assert(
      fc.property(stream, (events) => {
        const admitted = admitFlashes(events);
        expect(isSorted(admitted)).toBe(true);
        const pool = [...events].sort((a, b) => a - b);
        for (const a of admitted) {
          const i = pool.indexOf(a);
          expect(i).toBeGreaterThanOrEqual(0);
          pool.splice(i, 1);
        }
      }),
    );
  });

  it("drops an event only when the budget is already full (not over-suppressing)", () => {
    fc.assert(
      fc.property(stream, (events) => {
        const sorted = [...events].sort((a, b) => a - b);
        const limiter = new FlashLimiter();
        const admitted: number[] = [];
        for (const t of sorted) {
          if (limiter.tryAdmit(t)) admitted.push(t);
          else expect(countInClosedWindow(admitted, t - FLASH_BUDGET.windowMs, t)).toBeGreaterThanOrEqual(3);
        }
        expect(admitted).toEqual(admitFlashes(events));
      }),
    );
  });

  it("is idempotent: a stream already within budget passes unchanged", () => {
    fc.assert(
      fc.property(stream, (events) => {
        const once = admitFlashes(events);
        expect(admitFlashes(once)).toEqual(once);
      }),
    );
  });

  it("refuses timestamps that go backwards (clock skew can't sneak a 4th flash in)", () => {
    fc.assert(
      fc.property(fc.array(timestamp, { maxLength: 100 }), (events) => {
        const limiter = new FlashLimiter();
        const admitted = events.filter((t) => limiter.tryAdmit(t));
        expect(isSorted(admitted)).toBe(true);
        expect(maxInAnyWindow(admitted, 1000)).toBeLessThanOrEqual(3);
      }),
    );
  });

  it("regression examples", () => {
    expect(admitFlashes([0, 0, 0, 0])).toEqual([0, 0, 0]);
    expect(admitFlashes([0, 500, 999, 1000])).toEqual([0, 500, 999]);
    expect(admitFlashes([0, 500, 999, 1000.5])).toEqual([0, 500, 999, 1000.5]);
    expect(admitFlashes([NaN, Infinity, 5])).toEqual([5]);
  });
});
