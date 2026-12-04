// Validates: FR-ENGINE-010, FR-G-TRACK-002
import { describe, expect, it } from "vitest";
import {
  KAVYA,
  THINK_MS,
  createBotSeat,
  extremeness,
  kavyaCoffinLine,
  kavyaCoffinMove,
  kavyaReaction,
  kavyaRwAnswers,
  kavyaRwMarks,
  kavyaSwlsGuess,
  kavyaSwlsSets,
  kavyaSwlsWrite,
  kavyaTotChoice,
  thinkDelayMs,
  trackingBotHear,
  trackingBotInit,
  trackingBotStep,
} from "./bot";
import { drop, init as coffinInit } from "./coffinDrop";
import type { CoffinState } from "./coffinDrop";
import { deckItem } from "./decks";
import { reduceRoom } from "./engine";
import type { RoomState } from "./engine";
import { AnswerPayload, MarkPayload } from "./rememberWhen";
import { createRng } from "./rng";
import { WritePayload } from "./sinceWeLastSpoke";
import { ALL_KINDS, activeRoom, ctx0 } from "./testkit";
import type { TotRevealed } from "./trickOrTreat";

const coffinFrom = (cols: number[]): CoffinState =>
  cols.reduce<CoffinState>((g, c) => {
    const r = drop(g, g.turnSeat, c);
    if (!r.ok) throw new Error(r.code);
    return r.state;
  }, coffinInit());

describe("Kavya (DEMO GHOST · bot)", () => {
  it("is always labelled", () => {
    expect(KAVYA).toEqual({ name: "Kavya", label: "DEMO GHOST · bot", costumeId: "diya_spirit" });
  });

  it("thinks for the spec's ranges", () => {
    const rng = createRng(1);
    for (const kind of ALL_KINDS) {
      for (let i = 0; i < 200; i++) {
        const d = thinkDelayMs(kind, rng);
        expect(d).toBeGreaterThanOrEqual(THINK_MS[kind][0]);
        expect(d).toBeLessThanOrEqual(THINK_MS[kind][1]);
      }
    }
    expect(THINK_MS.coffin_drop).toEqual([600, 900]);
    expect(THINK_MS.trick_or_treat).toEqual([500, 900]);
    expect(THINK_MS.since_we_last_spoke).toEqual([400, 1200]);
  });
});

describe("Since We Last Spoke bot", () => {
  it("has 12 sets with exactly one fib each, incl. the spec's three", () => {
    const sets = kavyaSwlsSets("mixed");
    expect(sets).toHaveLength(12);
    expect(sets[0]?.statements[sets[0].fib]?.text.en).toMatch(/reality show/i);
    expect(sets[1]?.statements[sets[1].fib]?.text.en).toMatch(/Shah Rukh Khan/);
    expect(sets[2]?.statements[sets[2].fib]?.text.en).toMatch(/pie-eating/i);
    expect(kavyaSwlsSets("in").every((s) => s.locale !== "us")).toBe(true);
    expect(kavyaSwlsSets("us").every((s) => s.locale !== "in")).toBe(true);
  });
  it("writes valid payloads in every language", () => {
    for (const lang of ["en", "hinglish", "hi"] as const) {
      const rng = createRng(lang);
      for (let i = 0; i < 30; i++) expect(WritePayload.safeParse(kavyaSwlsWrite(rng, "mixed", lang).payload).success).toBe(true);
    }
  });
  it("guesses the most extreme statement, else at random", () => {
    const rng = createRng(3);
    expect(kavyaSwlsGuess(rng, ["I bake bread", "I met a celebrity on TV", "I moved flats"])).toEqual({ guess: 1 });
    expect(extremeness("I ran a marathon and won a million")).toBeGreaterThanOrEqual(3);
    const seen = new Set<number>();
    for (let i = 0; i < 100; i++) seen.add(kavyaSwlsGuess(rng, ["I bake bread", "I moved flats", "I drink tea"]).guess);
    expect(seen).toEqual(new Set([0, 1, 2]));
  });
  it("reacts with canned lines", () => {
    expect(kavyaReaction(createRng(1), "since_we_last_spoke")?.id).toMatch(/^kavya\.react\.swls\./);
    expect(kavyaReaction(createRng(1), "trick_or_treat", "mixed", "forgive")?.tags).toContain("forgive");
  });
});

describe("Remember When bot", () => {
  it("marks close 50 % / never 30 % / same 20 %", () => {
    const rng = createRng(42);
    const n = { close: 0, never: 0, same: 0 };
    for (let i = 0; i < 4000; i++) for (const m of kavyaRwMarks(rng).marks) n[m]++;
    const total = 12000;
    expect(n.close / total).toBeCloseTo(0.5, 1);
    expect(n.never / total).toBeCloseTo(0.3, 1);
    expect(n.same / total).toBeCloseTo(0.2, 1);
    expect(MarkPayload.safeParse(kavyaRwMarks(rng)).success).toBe(true);
  });
  it("gives slightly-off answers, prompt-specific when we wrote one", () => {
    const rng = createRng(7);
    const a = kavyaRwAnswers(rng, ["rw.warm.01", "rw.chaos.01", "rw.spec.03"]);
    expect(AnswerPayload.safeParse(a).success).toBe(true);
    expect(new Set(a.answers).size).toBe(3);
    const specific = ["rw.warm.01"].flatMap((p) =>
      ["en"].map(() => kavyaRwAnswers(createRng(1), [p, p, p]).answers[0]),
    );
    const item = [...Array(40).keys()].map((i) => deckItem(`kavya.rw.${String(i + 1).padStart(2, "0")}`)).find((x) => x?.tags?.includes("prompt:rw.warm.01"));
    if (item) expect(specific[0]).toBe(item.text.en);
    expect(AnswerPayload.safeParse(kavyaRwAnswers(rng, null, "in", "hi")).success).toBe(true);
  });
});

describe("Coffin Drop bot", () => {
  it("wins when it can", () => {
    // seat 1 (Kavya) has three in column 1; seat 0 to move elsewhere first.
    const g = coffinFrom([0, 1, 0, 1, 2, 1, 6]);
    expect(g.turnSeat).toBe(1);
    expect(kavyaCoffinMove(g, 1, createRng(1))).toEqual({ column: 1, reason: "win" });
  });
  it("blocks the opponent's immediate win", () => {
    const g = coffinFrom([0, 6, 0, 6, 0]);
    expect(kavyaCoffinMove(g, 1, createRng(1))).toEqual({ column: 0, reason: "block" });
  });
  it("prefers the centre, avoids gifting a win on top, and is sleepy about 20 % of the time", () => {
    const rng = createRng(9);
    let sleepy = 0;
    const counts = new Map<number, number>();
    for (let i = 0; i < 2000; i++) {
      const m = kavyaCoffinMove(coffinInit(), 0, rng);
      if (m.reason === "sleepy") sleepy++;
      else counts.set(m.column, (counts.get(m.column) ?? 0) + 1);
    }
    expect(sleepy / 2000).toBeCloseTo(0.2, 1);
    expect([...counts.keys()]).toEqual([3]);
    // Seat 0 holds row 1, cols 0–2; (0,3) is empty. If Kavya (seat 1) drops in col 3, seat 0 wins on top at (1,3).
    const trap = coffinFrom([2, 0, 0, 1, 1, 6, 2]);
    expect(trap.turnSeat).toBe(1);
    for (let i = 0; i < 200; i++) {
      const m = kavyaCoffinMove(trap, trap.turnSeat, rng);
      if (m.reason === "scored") expect(m.column).not.toBe(3);
    }
    expect(kavyaCoffinLine(createRng(2), "block")?.tags).toContain("block");
    expect(kavyaCoffinLine(createRng(2), "sleepy")?.tags).toContain("sleepy");
  });
});

describe("Trick or Treat bot", () => {
  const rev = (c0: "treat" | "trick"): TotRevealed[] => [{ round: 1, choices: [c0, "treat"], payoff: [0, 0], trustDelta: 0, trustAfter: 50 }];
  it("starts with Treat, copies you, forgives a Trick 10 % of the time", () => {
    const rng = createRng(5);
    expect(kavyaTotChoice([], 1, rng).choice).toBe("treat");
    expect(kavyaTotChoice(rev("treat"), 1, rng).choice).toBe("treat");
    let forgave = 0;
    for (let i = 0; i < 5000; i++) if (kavyaTotChoice(rev("trick"), 1, rng).choice === "treat") forgave++;
    expect(forgave / 5000).toBeCloseTo(0.1, 1);
  });
  it("never peeks at your sealed choice", () => {
    for (const human of ["treat", "trick"] as const) {
      const s = reduceRoom(activeRoom("trick_or_treat"), { type: "move", seat: 0, move: { type: "choose", round: 1, choice: human } }, ctx0);
      if (!s.ok) throw new Error(s.code);
      const plan = createBotSeat("trick_or_treat", { rng: createRng(11) }).plan(s.state);
      expect(plan?.kind === "move" && plan.move).toEqual({ type: "choose", round: 1, choice: "treat" });
    }
  });
});

describe("Tracking bot", () => {
  it("steers to hints after a 400 ms lag, with jitter, inside the dial", () => {
    const rng = createRng(3);
    let s = trackingBotHear(trackingBotInit(50), "right", 0);
    s = trackingBotStep(s, 300, 300, rng);
    expect(s.dir).toBe(0);
    s = trackingBotStep(s, 400, 100, rng);
    expect(s.dir).toBe(1);
    const before = s.value;
    s = trackingBotStep(s, 1400, 1000, rng);
    expect(s.value).toBeGreaterThan(before + 20);
    s = trackingBotHear(s, "hold", 1400);
    for (let t = 1500; t < 5000; t += 100) s = trackingBotStep(s, t, 100, rng);
    expect(s.dir).toBe(0);
    expect(s.value).toBeLessThanOrEqual(100);
  });
});

describe("BotSeat", () => {
  it("only plans when it owes a move and never for realtime rooms", () => {
    const bot = createBotSeat("coffin_drop", { rng: createRng(1) });
    const s: RoomState = activeRoom("coffin_drop");
    expect(bot.plan(s)).toBeNull(); // seat 0 moves first
    const after = reduceRoom(s, { type: "move", seat: 0, move: { type: "drop", column: 3 } }, ctx0);
    if (!after.ok) throw new Error(after.code);
    const plan = bot.plan(after.state);
    expect(plan?.kind).toBe("move");
    expect(plan?.delayMs).toBeGreaterThanOrEqual(600);
    expect(createBotSeat("tracking", { rng: createRng(1) }).plan(activeRoom("tracking"))).toBeNull();
  });
});
