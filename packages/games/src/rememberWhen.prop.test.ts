// Validates: FR-G-RW-001, FR-G-RW-002, FR-G-RW-003, FR-G-RW-004, P-GAME-rw-a, P-GAME-rw-b, P-GAME-rw-c
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { project, reduceRoom } from "./engine";
import type { RoomState } from "./engine";
import { MarkValue, combineMarks, deeperYes, isTenderId, promptIdsFor, roundResult } from "./rememberWhen";
import type { MarkPayload, RwPhase } from "./rememberWhen";
import { activeRoom, ctx0, envFactory, resolveStep, scriptArb as biasedScriptArb } from "./testkit";
import type { ScriptStep } from "./testkit";
import type { DeckChoice } from "./types";

const deckArb = fc.constantFrom<DeckChoice>("in", "us", "mixed");
const seedArb = fc.oneof(fc.uuid(), fc.string({ minLength: 1, maxLength: 30 }));
const markArb = fc.constantFrom(...MarkValue.options);
const marksArb = fc.tuple(markArb, markArb, markArb).map((m): MarkPayload => ({ marks: m }));
const scriptArb = biasedScriptArb(80);

function runScript(seed: string, deck: DeckChoice, script: ScriptStep[], each: (prev: RoomState, next: RoomState) => void) {
  let s: RoomState = activeRoom("remember_when", { seed, deck });
  const { make } = envFactory();
  for (const st of script) {
    const step = resolveStep(s, st, make);
    if (!step) continue;
    const { seat, move } = step;
    const r = reduceRoom(s, { type: "move", seat, move }, ctx0);
    if (!r.ok) continue;
    each(s, r.state);
    s = r.state;
  }
}

describe("Remember When properties", () => {
  it("P-GAME-rw-a: both seats always see identical prompt ids for a round", () => {
    fc.assert(
      fc.property(seedArb, deckArb, fc.integer({ min: 1, max: 4 }), fc.boolean(), (seed, deck, round, yes) => {
        // Each seat's client computes independently from the same room seed.
        const seat0 = promptIdsFor(seed, round, yes, deck);
        const seat1 = promptIdsFor(`${seed}`, round, yes, deck);
        expect(seat1).toEqual(seat0);
        if (seat0) expect(new Set(seat0).size).toBe(3);
      }),
    );
    fc.assert(
      fc.property(seedArb, deckArb, scriptArb, (seed, deck, script) => {
        runScript(seed, deck, script, (_prev, next) => {
          const p0 = project(next, 0).public as { promptIds: unknown; history: unknown };
          const p1 = project(next, 1).public as { promptIds: unknown; history: unknown };
          expect(p1.promptIds).toEqual(p0.promptIds);
          expect(p1.history).toEqual(p0.history);
        });
      }),
    );
  });

  it("P-GAME-rw-b: Tender prompts are never selected unless both seats sealed Yes", () => {
    fc.assert(
      fc.property(seedArb, deckArb, fc.integer({ min: 1, max: 6 }), fc.boolean(), fc.boolean(), (seed, deck, round, a, b) => {
        const ids = promptIdsFor(seed, round, deeperYes({ deeper: a }, { deeper: b }), deck);
        const tender = (ids ?? []).some(isTenderId);
        if (tender) expect(a && b && round === 4).toBe(true);
        if (round === 4 && a && b) expect(ids?.every(isTenderId)).toBe(true);
        if (round <= 3) expect(ids).not.toBeNull();
      }),
    );
    // The server never picks Tender prompts: it can't read the deeper envelopes.
    fc.assert(
      fc.property(seedArb, deckArb, scriptArb, (seed, deck, script) => {
        runScript(seed, deck, script, (_prev, next) => {
          if (next.kind !== "remember_when") return;
          const ids = [...(next.game.promptIds ?? []), ...next.game.history.flatMap((h) => h.promptIds ?? [])];
          expect(ids.some(isTenderId)).toBe(false);
        });
      }),
    );
  });

  it("P-GAME-rw-c: the mark phase starts only after reveal", () => {
    fc.assert(
      fc.property(seedArb, deckArb, scriptArb, (seed, deck, script) => {
        runScript(seed, deck, script, (prev, next) => {
          if (prev.kind !== "remember_when" || next.kind !== "remember_when") return;
          const from: RwPhase = prev.game.phase;
          const to: RwPhase = next.game.phase;
          if (to === "mark" && from !== "mark") expect(from).toBe("reveal");
          if (to === "reveal") expect(next.game.sealed.answer).toEqual([true, true]);
          if (next.game.sealed.mark[0] || next.game.sealed.mark[1]) expect(next.game.sealed.answer).toEqual([true, true]);
        });
      }),
    );
  });

  it("P-GAME-rw-c: the combination rule is symmetric", () => {
    fc.assert(
      fc.property(markArb, markArb, marksArb, marksArb, (x, y, a, b) => {
        expect(combineMarks(x, y)).toBe(combineMarks(y, x));
        expect(roundResult(a, b)).toEqual(roundResult(b, a));
        const r = roundResult(a, b);
        expect(r.inSync + r.fights.length).toBeLessThanOrEqual(3);
      }),
    );
  });
});
