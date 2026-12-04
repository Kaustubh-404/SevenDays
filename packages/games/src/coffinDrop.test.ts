// Validates: FR-G-COFFIN-001, FR-G-COFFIN-002, FR-G-COFFIN-003, FR-G-COFFIN-004, FR-ENGINE-015
import { describe, expect, it } from "vitest";
import { COLS, ROWS, allLines, drop, init, legalColumns, linesOf, project } from "./coffinDrop";
import type { CoffinState } from "./coffinDrop";
import { coffinKeyToColumn } from "./registry";
import type { Seat } from "./types";

function play(cols: number[], g: CoffinState = init()): CoffinState {
  let s = g;
  for (const c of cols) {
    const r = drop(s, s.turnSeat, c);
    if (!r.ok) throw new Error(`drop ${c}: ${r.code}`);
    s = r.state;
  }
  return s;
}

describe("Coffin Drop", () => {
  it("has a 7×6 board, row 0 at the bottom, gravity", () => {
    const g = play([3, 3]);
    expect(g.board.length).toBe(ROWS);
    expect(g.board[0]?.length).toBe(COLS);
    expect(g.board[0]?.[3]).toBe(0);
    expect(g.board[1]?.[3]).toBe(1);
    expect(g.lastDrop).toEqual({ row: 1, col: 3, seat: 1 });
  });

  it("detects a horizontal win", () => {
    const g = play([0, 0, 1, 1, 2, 2, 3]);
    expect(g.winner).toBe(0);
    expect(g.winningLine).toEqual([[0, 0], [0, 1], [0, 2], [0, 3]]);
  });

  it("detects a vertical win", () => {
    const g = play([0, 1, 0, 1, 0, 1, 0]);
    expect(g.winner).toBe(0);
    expect(g.winningLine).toEqual([[0, 0], [1, 0], [2, 0], [3, 0]]);
  });

  it("detects a ↗ diagonal win", () => {
    // seat 0 builds (0,0) (1,1) (2,2) (3,3)
    const g = play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
    expect(g.winner).toBe(0);
    expect(g.winningLine?.map(([r, c]) => r - c)).toEqual([0, 0, 0, 0]);
  });

  it("detects a ↖ diagonal win", () => {
    // mirror of the above: (0,6) (1,5) (2,4) (3,3)
    const g = play([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]);
    expect(g.winner).toBe(0);
    expect(g.winningLine?.map(([r, c]) => r + c)).toEqual([6, 6, 6, 6]);
  });

  it("finds the window through the last piece when it completes five in a row", () => {
    const g = play([0, 0, 1, 1, 3, 3, 4, 4, 2]);
    expect(g.winner).toBe(0);
    expect(g.winningLine?.some(([r, c]) => r === 0 && c === 2)).toBe(true);
    expect(g.winningLine).toHaveLength(4);
  });

  it("is a draw on a full board with no line", () => {
    // Column pattern that never makes four: fill columns in pairs with alternating blocks.
    const order = [0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6];
    const g = play(order);
    expect(g.moves).toBe(42);
    expect(g.winner).toBeNull();
    expect(g.draw).toBe(true);
    expect(legalColumns(g)).toEqual([]);
  });

  it("rejects out of turn, outside 0–6, full columns and moves after the end", () => {
    const g = init();
    expect(drop(g, 1, 3)).toEqual({ ok: false, code: "not_your_turn" });
    expect(drop(g, 0, 7)).toEqual({ ok: false, code: "illegal_move" });
    expect(drop(g, 0, -1)).toEqual({ ok: false, code: "illegal_move" });
    const full = play([2, 2, 2, 2, 2, 2]);
    expect(drop(full, full.turnSeat, 2)).toEqual({ ok: false, code: "column_full" });
    const won = play([0, 1, 0, 1, 0, 1, 0]);
    expect(drop(won, won.turnSeat, 5)).toEqual({ ok: false, code: "illegal_move" });
  });

  it("lets the rematch start with seat 1 (seats swapped)", () => {
    const g = init("x", { firstSeat: 1 });
    expect(g.turnSeat).toBe(1);
    expect(drop(g, 0, 3).ok).toBe(false);
    expect(drop(g, 1, 3).ok).toBe(true);
  });

  it("has exactly 69 lines of four", () => {
    const lines = allLines();
    expect(lines).toHaveLength(69);
    expect(new Set(lines.map((l) => JSON.stringify(l))).size).toBe(69);
  });

  it("linesOf agrees with a hand-made board", () => {
    const g = play([0, 0, 1, 1, 2, 2, 3]);
    expect(linesOf(g.board, 0 as Seat)).toHaveLength(1);
    expect(linesOf(g.board, 1 as Seat)).toHaveLength(0);
  });

  it("projects everything publicly", () => {
    const g = play([3]);
    const p = project(g, 1);
    expect(p.theirs).toEqual({ piece: "lantern" });
    expect(p.yours).toEqual({ seat: 1, piece: "ghost" });
    expect(p.turnSeat).toBe(1);
    expect((p.public as { legalColumns: number[] }).legalColumns).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("maps keys 1–7 to columns (FR-G-COFFIN-004)", () => {
    expect(coffinKeyToColumn("1")).toBe(0);
    expect(coffinKeyToColumn("7")).toBe(6);
    expect(coffinKeyToColumn("8")).toBeNull();
    expect(coffinKeyToColumn("Enter")).toBeNull();
  });
});
