// Validates: FR-G-TOT-001, FR-G-TOT-002, FR-G-TOT-003
import { describe, expect, it } from "vitest";
import { deckItem } from "./decks";
import {
  TRUST_START,
  VERDICT_DECK_ID,
  choose,
  init,
  outcomeOf,
  payoff,
  project,
  revealedRounds,
  trustDelta,
  verdictFor,
  winnerSeat,
} from "./trickOrTreat";
import type { Choice, TotState } from "./trickOrTreat";

function round(g: TotState, c0: Choice, c1: Choice): TotState {
  const a = choose(g, 0, g.round, c0);
  if (!a.ok) throw new Error(a.code);
  const b = choose(a.state, 1, g.round, c1);
  if (!b.ok) throw new Error(b.code);
  return b.state;
}

describe("Trick or Treat", () => {
  it("pays out per the table", () => {
    expect(payoff("treat", "treat")).toEqual([3, 3]);
    expect(payoff("treat", "trick")).toEqual([0, 5]);
    expect(payoff("trick", "treat")).toEqual([5, 0]);
    expect(payoff("trick", "trick")).toEqual([1, 1]);
    expect(outcomeOf("trick", "treat")).toBe("betrayal");
  });

  it("moves the trust meter +20 / −10 / −25, clamped to 0–100", () => {
    expect([trustDelta("treat", "treat"), trustDelta("trick", "trick"), trustDelta("treat", "trick")]).toEqual([20, -10, -25]);
    let g = init();
    expect(g.trust).toBe(TRUST_START);
    g = round(g, "treat", "treat");
    g = round(g, "treat", "treat");
    g = round(g, "treat", "treat");
    expect(g.trust).toBe(100);
    expect(g.trustLog).toEqual([20, 20, 10]);
    g = round(g, "trick", "treat");
    g = round(g, "trick", "trick");
    expect(g.trust).toBe(65);
    expect(g.finished).toBe(true);
    expect(verdictFor(g.trust)).toBe("mostly");
    expect(g.scores).toEqual([3 * 3 + 5 + 1, 3 * 3 + 0 + 1]);
    expect(winnerSeat(g)).toBe(0);
  });

  it("maps the verdict thresholds to deck lines", () => {
    expect([verdictFor(100), verdictFor(80), verdictFor(79), verdictFor(50), verdictFor(49), verdictFor(20), verdictFor(19), verdictFor(0)]).toEqual([
      "partners",
      "partners",
      "mostly",
      "mostly",
      "frenemies",
      "frenemies",
      "never",
      "never",
    ]);
    expect(deckItem(VERDICT_DECK_ID.partners)?.text.en).toBe("Partners in candy 🍬");
    expect(deckItem(VERDICT_DECK_ID.never)?.text.en).toBe("Never trust a ghost 👻");
  });

  it("hides the other seat's choice until both sealed (FR-G-TOT-002)", () => {
    const a = choose(init(), 0, 1, "trick");
    if (!a.ok) throw new Error(a.code);
    const p1 = project(a.state, 1);
    expect(p1.theirs).toBeNull();
    expect(p1.yours).toEqual({ choice: null });
    expect(project(a.state, 0).yours).toEqual({ choice: "trick" });
    expect(JSON.stringify(p1)).not.toContain("trick");
    const b = choose(a.state, 1, 1, "treat");
    if (!b.ok) throw new Error(b.code);
    expect((project(b.state, 1).public as { rounds: unknown[] }).rounds).toHaveLength(1);
    expect(revealedRounds(b.state)[0]).toEqual({ round: 1, choices: ["trick", "treat"], payoff: [5, 0], trustDelta: -25, trustAfter: 25 });
  });

  it("refuses double seals, wrong rounds and moves after the end", () => {
    const a = choose(init(), 0, 1, "treat");
    if (!a.ok) throw new Error(a.code);
    expect(choose(a.state, 0, 1, "trick")).toEqual({ ok: false, code: "illegal_move" });
    expect(choose(a.state, 1, 2, "trick")).toEqual({ ok: false, code: "illegal_move" });
    let g = init();
    for (let i = 0; i < 5; i++) g = round(g, "treat", "trick");
    expect(g.finished).toBe(true);
    expect(choose(g, 0, 5, "treat").ok).toBe(false);
    expect(project(g, 0).theirs).toEqual({ choice: "trick" });
    expect((project(g, 0).public as { verdict: string }).verdict).toBe("never");
  });
});
