// Validates: FR-G-RW-001, FR-G-RW-002, FR-G-RW-003, FR-G-RW-004
import type { Move } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import { deckItem } from "./decks";
import {
  AnswerPayload,
  DeeperPayload,
  MarkPayload,
  combineMarks,
  deeperYes,
  init,
  isTenderId,
  memoryFightLine,
  project,
  promptIdsFor,
  reduce,
  roundResult,
} from "./rememberWhen";
import type { RwState } from "./rememberWhen";
import { fakeEnv } from "./testkit";
import type { Seat } from "./types";

const seal = (phase: "answer" | "mark" | "deeper", round: number, m: string): Move => ({ type: "seal", phase, round, env: fakeEnv(m) });
function step(g: RwState, seat: Seat, m: Move): RwState {
  const r = reduce(g, seat, m);
  if (!r.ok) throw new Error(`${m.type}: ${r.code}`);
  return r.state;
}
function playRound(g: RwState): RwState {
  const r = g.round;
  g = step(g, 0, seal("answer", r, `a0${r}`));
  g = step(g, 1, seal("answer", r, `a1${r}`));
  g = step(g, 1, seal("mark", r, `m1${r}`));
  return step(g, 0, seal("mark", r, `m0${r}`));
}

describe("Remember When payloads", () => {
  it("validates answers (1–140 chars, trimmed), marks and the deeper choice", () => {
    expect(AnswerPayload.safeParse({ answers: ["Goa", "Lonavala", "the canteen"] }).success).toBe(true);
    expect(AnswerPayload.safeParse({ answers: ["", "a", "b"] }).success).toBe(false);
    expect(AnswerPayload.safeParse({ answers: ["x".repeat(141), "a", "b"] }).success).toBe(false);
    expect(AnswerPayload.safeParse({ answers: ["a", "b"] }).success).toBe(false);
    expect(MarkPayload.safeParse({ marks: ["same", "close", "never"] }).success).toBe(true);
    expect(MarkPayload.safeParse({ marks: ["same", "close", "maybe"] }).success).toBe(false);
    expect(DeeperPayload.safeParse({ deeper: true }).success).toBe(true);
    expect(DeeperPayload.safeParse({ deeper: "yes" }).success).toBe(false);
  });
});

describe("combination rule", () => {
  it("both Same → in sync; any Never → Memory Fight; otherwise close enough", () => {
    expect(combineMarks("same", "same")).toBe("in_sync");
    expect(combineMarks("same", "close")).toBe("close_enough");
    expect(combineMarks("close", "close")).toBe("close_enough");
    expect(combineMarks("never", "same")).toBe("memory_fight");
    expect(combineMarks("close", "never")).toBe("memory_fight");
    const r = roundResult({ marks: ["same", "never", "close"] }, { marks: ["same", "same", "same"] });
    expect(r).toEqual({ pairs: ["in_sync", "memory_fight", "close_enough"], inSync: 1, fights: [1] });
    expect(memoryFightLine("Goa", "Lonavala")).toBe("You say Goa. I say Lonavala. Settle this.");
  });
});

describe("prompt selection (FR-G-RW-002, FR-G-RW-003)", () => {
  it("is deterministic and draws the right tiers per round", () => {
    const r1 = promptIdsFor("room-abc", 1, false, "in");
    expect(promptIdsFor("room-abc", 1, false, "in")).toEqual(r1);
    const r2 = promptIdsFor("room-abc", 2, false, "in");
    const r3 = promptIdsFor("room-abc", 3, false, "in");
    for (const id of [...(r1 ?? []), ...(r2 ?? [])]) expect(id).toMatch(/^rw\.(warm|spec)\./);
    for (const id of r3 ?? []) expect(id).toMatch(/^rw\.chaos\./);
    expect(new Set([...(r1 ?? []), ...(r2 ?? [])]).size).toBe(6);
    for (const id of [...(r1 ?? []), ...(r2 ?? []), ...(r3 ?? [])]) expect(deckItem(id)?.locale).not.toBe("us");
  });

  it("returns Tender prompts in round 4 only when both said yes", () => {
    expect(promptIdsFor("room-abc", 4, false, "us")).toBeNull();
    const t = promptIdsFor("room-abc", 4, true, "us");
    expect(t?.every(isTenderId)).toBe(true);
    expect(promptIdsFor("room-abc", 5, true, "us")).toBeNull();
    expect(deeperYes({ deeper: true }, { deeper: true })).toBe(true);
    expect(deeperYes({ deeper: true }, { deeper: false })).toBe(false);
    expect(deeperYes({ deeper: true }, null)).toBe(false);
  });
});

describe("Remember When reducer", () => {
  it("runs answer → reveal → mark for 3 rounds, then deeper, the Tender round and done", () => {
    let g = init("room-1", { deck: "mixed" });
    expect(g.promptIds).toHaveLength(3);
    expect(reduce(g, 0, seal("mark", 1, "early"))).toEqual({ ok: false, code: "round_not_sealed" });
    g = step(g, 0, seal("answer", 1, "a0"));
    expect(g.phase).toBe("answer");
    g = step(g, 1, seal("answer", 1, "a1"));
    expect(g.phase).toBe("reveal");
    g = step(g, 0, seal("mark", 1, "m0"));
    expect(g.phase).toBe("mark");
    expect(reduce(g, 0, seal("mark", 1, "again")).ok).toBe(false);
    g = step(g, 1, seal("mark", 1, "m1"));
    expect([g.round, g.phase, g.history.length]).toEqual([2, "answer", 1]);
    g = playRound(g);
    g = playRound(g);
    expect([g.round, g.phase, g.promptIds]).toEqual([3, "deeper", null]);
    g = step(g, 0, { type: "result", summary: { scores: [4, 4] } });
    g = step(g, 0, seal("deeper", 3, "d0"));
    g = step(g, 1, seal("deeper", 3, "d1"));
    expect([g.round, g.phase, g.promptIds]).toEqual([4, "answer", null]);
    expect(project(g, 0).theirs).toEqual({ deeper: fakeEnv("d1") });
    expect((project(g, 0).public as { tenderPending: boolean }).tenderPending).toBe(true);
    g = playRound(g);
    expect([g.phase, g.finished, g.history.length]).toEqual(["done", true, 4]);
    expect(reduce(g, 0, { type: "finish" }).ok).toBe(false);
  });

  it("lets either seat stop after round 3 or during the Tender round, but not earlier", () => {
    let g = init("room-2");
    expect(reduce(g, 0, { type: "finish" }).ok).toBe(false);
    g = playRound(playRound(playRound(g)));
    expect(step(g, 1, { type: "finish" }).finished).toBe(true);
    g = step(step(g, 0, seal("deeper", 3, "d0")), 1, seal("deeper", 3, "d1"));
    expect(step(g, 0, { type: "finish" }).phase).toBe("done");
  });

  it("projects history of completed rounds and hides the other seat's unsealed answer", () => {
    let g = init("room-3");
    g = step(g, 0, seal("answer", 1, "a0"));
    expect(project(g, 1).theirs).toBeNull();
    expect(JSON.stringify(project(g, 1))).not.toContain(fakeEnv("a0").ct);
    g = step(g, 1, seal("answer", 1, "a1"));
    expect(project(g, 1).theirs).toEqual({ answer: fakeEnv("a0") });
    g = step(step(g, 0, seal("mark", 1, "m0")), 1, seal("mark", 1, "m1"));
    const pub = project(g, 0).public as { history: Array<{ answer: unknown; mark: unknown }> };
    expect(pub.history[0]?.mark).toEqual([fakeEnv("m0"), fakeEnv("m1")]);
    expect(project(g, 0).theirs).toBeNull();
  });
});
