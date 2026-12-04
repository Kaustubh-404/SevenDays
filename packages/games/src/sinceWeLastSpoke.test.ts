// Validates: FR-G-SWLS-001, FR-G-SWLS-002, FR-G-SWLS-003, FR-G-SWLS-004, FR-G-SWLS-005
import type { Move } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  GuessPayload,
  SWLS_MAX_ROUNDS,
  WritePayload,
  init,
  project,
  promptChipsFor,
  reduce,
  scoreSwls,
  seatsToAct,
  swlsOutcome,
  tellMeMoreText,
} from "./sinceWeLastSpoke";
import type { SwlsState } from "./sinceWeLastSpoke";
import { fakeEnv } from "./testkit";
import type { Seat } from "./types";

const seal = (phase: "write" | "guess", round: number, marker: string): Move => ({ type: "seal", phase, round, env: fakeEnv(marker) });
function step(g: SwlsState, seat: Seat, m: Move): SwlsState {
  const r = reduce(g, seat, m);
  if (!r.ok) throw new Error(r.code);
  return r.state;
}
const toReveal = (): SwlsState => {
  let g = init();
  g = step(g, 0, seal("write", 1, "w0"));
  g = step(g, 1, seal("write", 1, "w1"));
  g = step(g, 1, seal("guess", 1, "g1"));
  return step(g, 0, seal("guess", 1, "g0"));
};

describe("WritePayload (client validation before encryption)", () => {
  const good = { statements: ["I learned to bake bread", "I moved to Pune", "I adopted a cat"], fib: 1 };
  it("accepts 3 distinct statements and one fib, trimming whitespace", () => {
    const p = WritePayload.parse({ ...good, statements: ["  I learned to bake bread ", "I moved to Pune", "I adopted a cat"] });
    expect(p.statements[0]).toBe("I learned to bake bread");
  });
  it("rejects wrong counts, short/long statements, duplicates, bad fib, phone numbers and links", () => {
    expect(WritePayload.safeParse({ ...good, statements: good.statements.slice(0, 2) }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, statements: [...good.statements, "extra one"] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, statements: ["ab", "I moved to Pune", "I adopted a cat"] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, statements: ["x".repeat(121), "I moved to Pune", "I adopted a cat"] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, statements: ["I moved to Pune", " i moved  to pune", "I adopted a cat"] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, fib: 3 }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, fib: [0, 1] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, statements: ["Call me on 98765 43210", "I moved to Pune", "I adopted a cat"] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, statements: ["See www.example.com", "I moved to Pune", "I adopted a cat"] }).success).toBe(false);
    expect(WritePayload.safeParse({ ...good, extra: true }).success).toBe(false);
  });
  it("GuessPayload is a single index 0–2", () => {
    expect(GuessPayload.safeParse({ guess: 2 }).success).toBe(true);
    expect(GuessPayload.safeParse({ guess: 3 }).success).toBe(false);
  });
});

describe("scoreSwls", () => {
  const w = (fib: 0 | 1 | 2) => ({ statements: ["aaa", "bbb", "ccc"] as [string, string, string], fib });
  it("scores +1 for catching the fib and +1 when your fib fooled them", () => {
    expect(scoreSwls([w(0), w(1)], [{ guess: 1 }, { guess: 2 }])).toEqual([2, 0]);
    expect(scoreSwls([w(0), w(1)], [{ guess: 1 }, { guess: 0 }])).toEqual([1, 1]);
    expect(scoreSwls([w(0), w(1)], [{ guess: 2 }, { guess: 0 }])).toEqual([0, 2]);
    expect(swlsOutcome([1, 1])).toBe("tie");
  });
  it("builds the Tell me more line (FR-G-SWLS-004)", () => {
    expect(tellMeMoreText("adopted a cat")).toBe("WAIT. You adopted a cat?? Tell me everything.");
  });
});

describe("Since We Last Spoke reducer", () => {
  it("runs write → guess → reveal and refuses early or repeated seals", () => {
    let g = init();
    expect(reduce(g, 0, seal("guess", 1, "x"))).toEqual({ ok: false, code: "round_not_sealed" });
    g = step(g, 0, seal("write", 1, "w0"));
    expect(reduce(g, 0, seal("write", 1, "again"))).toEqual({ ok: false, code: "illegal_move" });
    expect(g.phase).toBe("write");
    g = step(g, 1, seal("write", 1, "w1"));
    expect(g.phase).toBe("guess");
    expect(reduce(g, 0, seal("write", 1, "late"))).toEqual({ ok: false, code: "illegal_move" });
    expect(reduce(g, 0, { type: "finish" })).toEqual({ ok: false, code: "round_not_sealed" });
    g = step(g, 1, seal("guess", 1, "g1"));
    g = step(g, 0, seal("guess", 1, "g0"));
    expect(g.phase).toBe("reveal");
  });

  it("needs both seats for the next round; either seat can finish", () => {
    let g = toReveal();
    g = step(g, 0, { type: "next_round" });
    expect(g.round).toBe(1);
    expect(reduce(g, 0, { type: "next_round" }).ok).toBe(false);
    g = step(g, 1, { type: "next_round" });
    expect(g.round).toBe(2);
    expect(g.phase).toBe("write");
    expect(g.envelopes.write).toEqual([null, null]);
    const f = step(toReveal(), 1, { type: "finish" });
    expect(f.finished).toBe(true);
    expect(reduce(f, 0, seal("write", 1, "after")).ok).toBe(false);
  });

  it("caps rounds at SWLS_MAX_ROUNDS", () => {
    let g: SwlsState = { ...toReveal(), round: SWLS_MAX_ROUNDS };
    expect(reduce(g, 0, { type: "next_round" })).toEqual({ ok: false, code: "illegal_move" });
    g = step(g, 0, { type: "finish" });
    expect(g.finished).toBe(true);
  });

  it("accepts one score report per seat per round, bounded by 2 × round", () => {
    let g = toReveal();
    expect(reduce(g, 0, { type: "result", summary: { scores: [3, 0] } }).ok).toBe(false);
    g = step(g, 0, { type: "result", summary: { scores: [2, 0] } });
    expect(reduce(g, 0, { type: "result", summary: { scores: [2, 0] } }).ok).toBe(false);
    expect(g.reported[0]).toEqual({ round: 1, scores: [2, 0] });
  });

  it("projects theirs = null in write, {write} in guess, {write, guess} in reveal", () => {
    let g = init();
    g = step(g, 0, seal("write", 1, "w0"));
    expect(project(g, 1).theirs).toBeNull();
    expect(project(g, 0).yours.write).toEqual(fakeEnv("w0"));
    g = step(g, 1, seal("write", 1, "w1"));
    expect(project(g, 0).theirs).toEqual({ write: fakeEnv("w1") });
    g = step(g, 0, seal("guess", 1, "g0"));
    expect(project(g, 1).theirs).toEqual({ write: fakeEnv("w0") });
    g = step(g, 1, seal("guess", 1, "g1"));
    expect(project(g, 0).theirs).toEqual({ write: fakeEnv("w1"), guess: fakeEnv("g1") });
  });

  it("reports which seats owe a move", () => {
    let g = init();
    expect(seatsToAct(g)).toEqual([0, 1]);
    g = step(g, 0, seal("write", 1, "w0"));
    expect(seatsToAct(g)).toEqual([1]);
  });

  it("rejects moves from other games", () => {
    expect(reduce(init(), 0, { type: "drop", column: 1 }).ok).toBe(false);
    expect(reduce(init(), 0, { type: "seal", phase: "answer", round: 1, env: fakeEnv("a") }).ok).toBe(false);
  });
});

describe("prompt chips (FR-G-SWLS-005)", () => {
  it("are deterministic, locale-filtered and change with the round", () => {
    const a = promptChipsFor("room-1", 1, "in", 0);
    expect(a).toHaveLength(6);
    expect(promptChipsFor("room-1", 1, "in", 0).map((x) => x.id)).toEqual(a.map((x) => x.id));
    expect(a.every((x) => x.locale !== "us")).toBe(true);
    expect(new Set(a.map((x) => x.group)).size).toBe(6);
    expect(promptChipsFor("room-1", 2, "in", 0).map((x) => x.id)).not.toEqual(a.map((x) => x.id));
    expect(promptChipsFor("room-1", 1, "us", 1).every((x) => x.locale !== "in")).toBe(true);
  });
});
