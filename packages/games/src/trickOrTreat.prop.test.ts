// Validates: FR-G-TOT-001, FR-G-TOT-002, FR-G-TOT-003, P-GAME-tot-a, P-GAME-tot-b, P-GAME-tot-c
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { reduceRoom } from "./engine";
import type { RoomState } from "./engine";
import { activeRoom, at } from "./testkit";
import { TOT_ROUNDS, TRUST_START, checkInvariants, choose, init, payoff, revealedRounds } from "./trickOrTreat";
import type { Choice, TotState } from "./trickOrTreat";
import type { Seat } from "./types";

const choiceArb = fc.constantFrom<Choice>("treat", "trick");
const TABLE: Record<string, [number, number]> = {
  "treat/treat": [3, 3],
  "treat/trick": [0, 5],
  "trick/treat": [5, 0],
  "trick/trick": [1, 1],
};
const DELTA: Record<string, number> = { "treat/treat": 20, "trick/trick": -10, "treat/trick": -25, "trick/treat": -25 };

/** Random choose events: seat, round offset (mostly the current round) and choice. */
const eventsArb = fc.array(
  fc.record({ seat: fc.constantFrom<Seat>(0, 1), roundOffset: fc.constantFrom(0, 0, 0, 0, 1, -1), choice: choiceArb }),
  { maxLength: 40, size: "max" },
);

function run(events: Array<{ seat: Seat; roundOffset: number; choice: Choice }>): TotState[] {
  let g = init();
  const states = [g];
  for (const e of events) {
    const r = choose(g, e.seat, g.round + e.roundOffset, e.choice);
    if (r.ok) {
      g = r.state;
      states.push(g);
    }
  }
  return states;
}

describe("Trick or Treat properties", () => {
  it("P-GAME-tot-a: payoffs match the table for all 4 combinations", () => {
    fc.assert(
      fc.property(choiceArb, choiceArb, (a, b) => {
        expect(payoff(a, b)).toEqual(TABLE[`${a}/${b}`]);
      }),
    );
    fc.assert(
      fc.property(eventsArb, (events) => {
        const last = run(events).at(-1) as TotState;
        let s0 = 0;
        let s1 = 0;
        for (const r of revealedRounds(last)) {
          expect(r.payoff).toEqual(TABLE[`${r.choices[0]}/${r.choices[1]}`]);
          s0 += r.payoff[0];
          s1 += r.payoff[1];
        }
        expect(last.scores).toEqual([s0, s1]);
      }),
    );
  });

  it("P-GAME-tot-b: 0 ≤ trust ≤ 100 and the trust changes match the outcomes", () => {
    fc.assert(
      fc.property(eventsArb, (events) => {
        let expected = TRUST_START;
        const last = run(events).at(-1) as TotState;
        for (const g of run(events)) {
          expect(g.trust).toBeGreaterThanOrEqual(0);
          expect(g.trust).toBeLessThanOrEqual(100);
          expect(checkInvariants(g)).toEqual([]);
        }
        for (const r of revealedRounds(last)) {
          expected = Math.min(100, Math.max(0, expected + (DELTA[`${r.choices[0]}/${r.choices[1]}`] ?? 0)));
          expect(r.trustAfter).toBe(expected);
        }
        expect(last.trust).toBe(expected);
      }),
    );
  });

  it("P-GAME-tot-c: the game finishes after exactly 5 revealed rounds (or a forfeit)", () => {
    fc.assert(
      fc.property(eventsArb, (events) => {
        for (const g of run(events)) {
          const n = revealedRounds(g).length;
          expect(g.finished).toBe(n === TOT_ROUNDS);
          expect(n).toBeLessThanOrEqual(TOT_ROUNDS);
        }
      }),
    );
    // Full games always end after 5 rounds, and a forfeit (abandon) ends a quick game early with the other seat winning.
    fc.assert(
      fc.property(fc.array(fc.tuple(choiceArb, choiceArb), { minLength: 5, maxLength: 5 }), fc.nat({ max: 4 }), fc.constantFrom<Seat>(0, 1), (rounds, stopAfter, quitter) => {
        let s: RoomState = activeRoom("trick_or_treat");
        rounds.forEach(([a, b], i) => {
          if (s.status !== "active") return;
          const r0 = reduceRoom(s, { type: "move", seat: 0, move: { type: "choose", round: i + 1, choice: a } }, at(0));
          if (!r0.ok) throw new Error(r0.code);
          const r1 = reduceRoom(r0.state, { type: "move", seat: 1, move: { type: "choose", round: i + 1, choice: b } }, at(0));
          if (!r1.ok) throw new Error(r1.code);
          s = r1.state;
          if (i < 4) expect(s.status).toBe("active");
        });
        expect(s.status).toBe("finished");
        let t: RoomState = activeRoom("trick_or_treat");
        for (let i = 0; i < stopAfter; i++) {
          const pair = rounds[i] as [Choice, Choice];
          for (const seat of [0, 1] as const) {
            const r = reduceRoom(t, { type: "move", seat, move: { type: "choose", round: i + 1, choice: pair[seat] } }, at(0));
            if (!r.ok) throw new Error(r.code);
            t = r.state;
          }
        }
        const ab = reduceRoom(t, { type: "abandon", seat: quitter }, at(0));
        expect(ab.ok && ab.state.status === "abandoned" && ab.state.winnerSeat === (quitter === 0 ? 1 : 0)).toBe(true);
      }),
    );
  });
});
