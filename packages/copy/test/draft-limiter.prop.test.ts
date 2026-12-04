// Validates: FR-AI-007, FR-SAFE-007, P-AI-c
// P-AI-c: drafting limits hold under random call sequences: ≤ 8 per player per rolling hour, ≤ 20 per player
// per rolling day, ≤ 2,000 per rolling day globally (docs/spec-decisions.md #3); and a call is refused only when
// a limit is actually reached.
import { DAY_MS, HOUR_MS } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DRAFT_LIMITS, draftLimiter } from "../src/draft-limiter";
import type { DraftLimits } from "../src/draft-limiter";

const step = fc.oneof(
  fc.constant(0),
  fc.integer({ min: 0, max: 60_000 }),
  fc.integer({ min: 0, max: 2 * HOUR_MS }),
  fc.integer({ min: 0, max: DAY_MS + HOUR_MS }),
);
const call = fc.record({ player: fc.constantFrom("p1", "p2", "p3", "p4"), dt: step });
const limitsArb: fc.Arbitrary<DraftLimits> = fc.oneof(
  fc.constant(DRAFT_LIMITS),
  fc.record({
    perHour: fc.integer({ min: 1, max: 10 }),
    perDay: fc.integer({ min: 1, max: 25 }),
    globalPerDay: fc.integer({ min: 1, max: 30 }),
  }),
);

describe("P-AI-c: draft limiter", () => {
  it("never exceeds the per-player and global windows, and refuses only at a limit", () => {
    fc.assert(
      fc.property(fc.array(call, { maxLength: 250 }), limitsArb, (calls, limits) => {
        let state = draftLimiter.initial();
        let now = 1_700_000_000_000;
        const accepted: { player: string; t: number }[] = [];
        for (const c of calls) {
          now += c.dt;
          const mineHour = accepted.filter(
            (a) => a.player === c.player && a.t > now - HOUR_MS,
          ).length;
          const mineDay = accepted.filter(
            (a) => a.player === c.player && a.t > now - DAY_MS,
          ).length;
          const global = accepted.filter((a) => a.t > now - DAY_MS).length;
          const res = draftLimiter.take(state, c.player, now, limits);
          const shouldAllow =
            mineHour < limits.perHour && mineDay < limits.perDay && global < limits.globalPerDay;
          expect(res.decision.allowed).toBe(shouldAllow);
          if (res.decision.allowed) {
            accepted.push({ player: c.player, t: now });
            expect(res.decision.remainingThisHour).toBe(limits.perHour - mineHour - 1);
          } else {
            expect(res.decision.retryAfterMs).toBeGreaterThan(0);
            expect(res.state).toBe(state);
          }
          state = res.state;
        }
        // Safety, checked over the whole accepted history.
        for (const a of accepted) {
          const inHour = accepted.filter(
            (b) => b.player === a.player && b.t <= a.t && b.t > a.t - HOUR_MS,
          ).length;
          const inDay = accepted.filter(
            (b) => b.player === a.player && b.t <= a.t && b.t > a.t - DAY_MS,
          ).length;
          const globalDay = accepted.filter((b) => b.t <= a.t && b.t > a.t - DAY_MS).length;
          expect(inHour).toBeLessThanOrEqual(limits.perHour);
          expect(inDay).toBeLessThanOrEqual(limits.perDay);
          expect(globalDay).toBeLessThanOrEqual(limits.globalPerDay);
        }
      }),
    );
  });

  it("caps the default global budget at 2,000 per rolling day", () => {
    let state = draftLimiter.initial();
    const now = 1_700_000_000_000;
    for (let i = 0; i < 2000; i++) {
      const r = draftLimiter.take(state, `p${i}`, now + i);
      expect(r.decision.allowed).toBe(true);
      state = r.state;
    }
    const denied = draftLimiter.take(state, "p-new", now + 2000);
    expect(denied.decision).toMatchObject({ allowed: false, reason: "global_day" });
    expect(draftLimiter.take(state, "p-new", now + DAY_MS + 1).decision.allowed).toBe(true);
  });

  it("reports the per-player reasons", () => {
    let state = draftLimiter.initial();
    let now = 0;
    for (let i = 0; i < 8; i++) state = draftLimiter.take(state, "p", (now += 1000)).state;
    expect(draftLimiter.take(state, "p", now + 1).decision).toMatchObject({
      allowed: false,
      reason: "player_hour",
    });
    for (let h = 1; h <= 3; h++) {
      now += HOUR_MS;
      for (let i = 0; i < 8; i++) state = draftLimiter.take(state, "p", (now += 1)).state;
    }
    expect(draftLimiter.peek(state, "p", now + HOUR_MS + 10).remainingToday).toBe(0);
    expect(draftLimiter.take(state, "p", now + HOUR_MS + 10).decision).toMatchObject({
      allowed: false,
      reason: "player_day",
    });
  });
});
