// Validates: FR-G-TRACK-001, P-GAME-track-a, P-GAME-track-b
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRoom, persistsMoves, reduceRoom } from "./engine";
import { T0, at, moveArb } from "./testkit";
import { LOCK_HOLD_MS, WINDOW_HALF, createSession, inWindow, lockDetector, sessionReduce } from "./tracking";
import type { Point, TrackingEvent } from "./tracking";

const target: Point = { h: 50, v: 50 };
const insideArb = fc.record({
  h: fc.double({ min: 50 - WINDOW_HALF, max: 50 + WINDOW_HALF, noNaN: true }),
  v: fc.double({ min: 50 - WINDOW_HALF, max: 50 + WINDOW_HALF, noNaN: true }),
});
const anyArb = fc.record({ h: fc.double({ min: 0, max: 100, noNaN: true }), v: fc.double({ min: 0, max: 100, noNaN: true }) });
const traceArb = fc.array(
  fc.record({ dt: fc.integer({ min: 0, max: 400 }), p: fc.oneof({ arbitrary: insideArb, weight: 4 }, { arbitrary: anyArb, weight: 1 }) }),
  { maxLength: 120, size: "max" },
);

describe("Tracking properties", () => {
  it("P-GAME-track-a: a lock fires iff both values stay within the window for ≥ 1.5 s of timekeeper time", () => {
    fc.assert(
      fc.property(traceArb, (trace) => {
        let t = 0;
        const samples = trace.map(({ dt, p }) => ({ t: (t += dt), ...p }));
        // Oracle (brute force): the first sample j whose in-window run started at i with t_j − t_i ≥ 1.5 s.
        let expected: number | null = null;
        for (let j = 0; j < samples.length && expected === null; j++) {
          let i = j;
          while (i >= 0 && inWindow(samples[i] as Point, target)) i--;
          const start = i + 1;
          if (start <= j && (samples[j]?.t ?? 0) - (samples[start]?.t ?? 0) >= LOCK_HOLD_MS) expected = j;
        }
        let s = lockDetector.initial();
        let firedAt: number | null = null;
        samples.forEach((x, idx) => {
          const r = lockDetector.step(s, { t: x.t, h: x.h, v: x.v, target });
          s = r.state;
          if (r.fired) {
            expect(firedAt).toBeNull(); // fires once
            firedAt = idx;
          }
        });
        expect(firedAt).toBe(expected);
      }),
    );
  });

  it("P-GAME-track-b: a realtime room never accepts a move (no room_moves row can be written)", () => {
    fc.assert(
      fc.property(moveArb, fc.constantFrom<0 | 1>(0, 1), fc.boolean(), (move, seat, practice) => {
        const room = createRoom("tracking", { now: T0, seed: "t", bothSeated: true, practice });
        const r = reduceRoom(room, { type: "move", seat, move }, at(1000));
        expect(r.ok).toBe(false);
        expect(room.version).toBe(0);
        expect(persistsMoves("tracking")).toBe(false);
      }),
    );
    // The timekeeper session only emits broadcast effects (locked / missed / done), never a Move.
    const evArb: fc.Arbitrary<TrackingEvent> = fc.oneof(
      fc.record({ type: fc.constant("sample" as const), t: fc.nat({ max: 400_000 }), h: fc.double({ min: 0, max: 100, noNaN: true }), v: fc.double({ min: 0, max: 100, noNaN: true }) }),
      fc.record({ type: fc.constant("tick" as const), t: fc.nat({ max: 400_000 }) }),
      fc.record({ type: fc.constant("next_tape" as const), t: fc.nat({ max: 400_000 }) }),
      fc.record({ type: fc.constant("start" as const), t: fc.nat({ max: 1000 }) }),
    );
    fc.assert(
      fc.property(fc.array(evArb, { maxLength: 60 }), fc.boolean(), (events, practice) => {
        let s = createSession({ seed: "s", practice });
        for (const e of events) {
          const r = sessionReduce(s, e);
          for (const eff of r.effects) expect(["locked", "missed", "done"]).toContain(eff.kind);
          s = r.state;
          expect(s.tape).toBeGreaterThanOrEqual(1);
          expect(s.tape).toBeLessThanOrEqual(3);
        }
      }),
    );
  });
});
