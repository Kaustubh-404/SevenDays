// Validates: FR-G-SWLS-001, FR-G-SWLS-002, FR-G-SWLS-003, P-GAME-swls-a, P-GAME-swls-b, P-GAME-swls-c
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { reduceRoom } from "./engine";
import type { RoomState } from "./engine";
import { WritePayload, scoreSwls } from "./sinceWeLastSpoke";
import type { GuessPayload, SwlsPhase } from "./sinceWeLastSpoke";
import { activeRoom, ctx0, envFactory, resolveStep, scriptArb as biasedScriptArb } from "./testkit";
import type { Pair } from "./types";

const fibArb = fc.constantFrom<0 | 1 | 2>(0, 1, 2);
const statementArb = fc.stringMatching(/^[A-Za-z][A-Za-z ]{2,40}[a-z]$/);
const writeArb = fc.record({
  statements: fc.uniqueArray(statementArb, { minLength: 3, maxLength: 3, selector: (s) => s.toLowerCase().replace(/\s+/g, " ") }),
  fib: fibArb,
});
const scriptArb = biasedScriptArb(120);

describe("Since We Last Spoke properties", () => {
  it("P-GAME-swls-a: a write payload carries exactly one fib (a single index 0–2)", () => {
    const anyFib = fc.oneof(
      fc.integer({ min: -3, max: 5 }),
      fc.array(fibArb, { minLength: 0, maxLength: 3 }),
      fc.constant(null),
      fc.constant(undefined),
      fc.string({ maxLength: 2 }),
      fc.double(),
    );
    fc.assert(
      fc.property(writeArb, anyFib, (w, fib) => {
        const res = WritePayload.safeParse({ statements: w.statements, fib });
        const single = typeof fib === "number" && Number.isInteger(fib) && fib >= 0 && fib <= 2;
        expect(res.success).toBe(single);
      }),
    );
  });

  it("P-GAME-swls-a: each seat seals exactly one write per round (a second seal is refused)", () => {
    fc.assert(
      fc.property(scriptArb, (script) => {
        let s: RoomState = activeRoom("since_we_last_spoke");
        const { make } = envFactory();
        const writes = new Map<string, number>();
        for (const st of script) {
          const step = resolveStep(s, st, make);
          if (!step) continue;
          const { seat, move } = step;
          const r = reduceRoom(s, { type: "move", seat, move }, ctx0);
          if (!r.ok) continue;
          if (move.type === "seal" && move.phase === "write") {
            const k = `${seat}:${move.round}`;
            writes.set(k, (writes.get(k) ?? 0) + 1);
          }
          s = r.state;
        }
        for (const n of writes.values()) expect(n).toBe(1);
      }),
    );
  });

  it("P-GAME-swls-b: scores ∈ {0,1,2}, sum to 2 and are identical from both clients' point of view", () => {
    fc.assert(
      fc.property(writeArb, writeArb, fibArb, fibArb, (w0, w1, g0, g1) => {
        const writes: Pair<WritePayload> = [WritePayload.parse(w0), WritePayload.parse(w1)];
        const guesses: Pair<GuessPayload> = [{ guess: g0 }, { guess: g1 }];
        const s = scoreSwls(writes, guesses);
        for (const x of s) expect([0, 1, 2]).toContain(x);
        expect(s[0] + s[1]).toBe(2);
        // Seat 1's client sees itself as "me" (index 0): swapping the inputs swaps the scores.
        const mirrored = scoreSwls([writes[1], writes[0]], [guesses[1], guesses[0]]);
        expect(mirrored).toEqual([s[1], s[0]]);
        // A deep copy (e.g. after JSON transport) scores the same.
        expect(scoreSwls(JSON.parse(JSON.stringify(writes)), JSON.parse(JSON.stringify(guesses)))).toEqual(s);
      }),
    );
  });

  it("P-GAME-swls-c: the phase order write → guess → reveal is never skipped", () => {
    fc.assert(
      fc.property(scriptArb, (script) => {
        let s: RoomState = activeRoom("since_we_last_spoke");
        const { make } = envFactory();
        if (s.kind !== "since_we_last_spoke") return;
        let prev: { phase: SwlsPhase; round: number } = { phase: s.game.phase, round: s.game.round };
        for (const st of script) {
          const step = resolveStep(s, st, make);
          if (!step) continue;
          const { seat, move } = step;
          const r = reduceRoom(s, { type: "move", seat, move }, ctx0);
          if (!r.ok || r.state.kind !== "since_we_last_spoke") continue;
          const g = r.state.game;
          const cur = { phase: g.phase, round: g.round };
          const same = cur.phase === prev.phase && cur.round === prev.round;
          const forward =
            (prev.phase === "write" && cur.phase === "guess" && cur.round === prev.round) ||
            (prev.phase === "guess" && cur.phase === "reveal" && cur.round === prev.round) ||
            (prev.phase === "reveal" && cur.phase === "write" && cur.round === prev.round + 1);
          expect(same || forward).toBe(true);
          if (cur.phase === "guess") expect(g.sealed.write).toEqual([true, true]);
          if (cur.phase === "reveal") expect([g.sealed.write, g.sealed.guess]).toEqual([[true, true], [true, true]]);
          prev = cur;
          s = r.state;
        }
      }),
    );
  });
});
