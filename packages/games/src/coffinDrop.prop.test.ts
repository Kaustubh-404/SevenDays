// Validates: FR-G-COFFIN-001, FR-G-COFFIN-002, FR-G-COFFIN-003, P-GAME-coffin-a, P-GAME-coffin-b, P-GAME-coffin-c, P-GAME-coffin-d, P-GAME-coffin-e
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CELLS, COLS, ROWS, allLines, checkInvariants, drop, init, landingRow, linesOf, pieceCount } from "./coffinDrop";
import type { Board, Cell, CoffinState } from "./coffinDrop";
import type { Seat } from "./types";

const seatArb = fc.constantFrom<Seat>(0, 1);
const columnsArb = fc.array(fc.integer({ min: -1, max: 7 }), { maxLength: 80 });

/** Brute force: owners of any of the 69 lines. */
function bruteOwners(b: Board): Set<Seat> {
  const owners = new Set<Seat>();
  for (const line of allLines()) {
    const first = b[line[0]?.[0] ?? 0]?.[line[0]?.[1] ?? 0] ?? null;
    if (first !== null && line.every(([r, c]) => b[r]?.[c] === first)) owners.add(first);
  }
  return owners;
}
const bruteLines = (b: Board, s: Seat) =>
  allLines()
    .filter((line) => line.every(([r, c]) => b[r]?.[c] === s))
    .map((l) => JSON.stringify(l))
    .sort();

/** Play a column script (the player to move always plays), recording every state. */
function run(cols: number[], firstSeat: Seat): { states: CoffinState[]; rejected: Array<{ g: CoffinState; code: string; col: number }> } {
  let g = init("s", { firstSeat });
  const states = [g];
  const rejected: Array<{ g: CoffinState; code: string; col: number }> = [];
  for (const c of cols) {
    const r = drop(g, g.turnSeat, c);
    if (r.ok) {
      g = r.state;
      states.push(g);
    } else rejected.push({ g, code: r.code, col: c });
  }
  return { states, rejected };
}

describe("Coffin Drop properties", () => {
  it("P-GAME-coffin-a: every placed piece has a piece or the floor below it", () => {
    fc.assert(
      fc.property(columnsArb, seatArb, (cols, first) => {
        for (const g of run(cols, first).states) {
          for (let r = 1; r < ROWS; r++)
            for (let c = 0; c < COLS; c++) if (g.board[r]?.[c] !== null) expect(g.board[r - 1]?.[c]).not.toBeNull();
          expect(checkInvariants(g)).toEqual([]);
        }
      }),
    );
  });

  it("P-GAME-coffin-b: seats strictly alternate and piece counts differ by at most 1", () => {
    fc.assert(
      fc.property(columnsArb, seatArb, (cols, first) => {
        const { states } = run(cols, first);
        for (let i = 1; i < states.length; i++) {
          const prev = states[i - 1] as CoffinState;
          const cur = states[i] as CoffinState;
          expect(cur.lastDrop?.seat).toBe(prev.turnSeat);
          if (i >= 2) expect(cur.lastDrop?.seat).not.toBe(prev.lastDrop?.seat);
          expect(Math.abs(pieceCount(cur.board, 0) - pieceCount(cur.board, 1))).toBeLessThanOrEqual(1);
        }
        // Out-of-turn drops are always refused.
        for (const g of states) if (g.winner === null && !g.draw) expect(drop(g, g.turnSeat === 0 ? 1 : 0, 3)).toEqual({ ok: false, code: "not_your_turn" });
      }),
    );
  });

  it("P-GAME-coffin-c: win detection equals a brute-force scan of all 69 lines (reachable boards)", () => {
    fc.assert(
      fc.property(columnsArb, seatArb, (cols, first) => {
        for (const g of run(cols, first).states) {
          const owners = bruteOwners(g.board);
          expect(owners.size).toBeLessThanOrEqual(1);
          expect(g.winner === null ? owners.size === 0 : owners.has(g.winner) && owners.size === 1).toBe(true);
        }
      }),
    );
  });

  it("P-GAME-coffin-c: run scanning finds exactly the brute-force lines on arbitrary random boards", () => {
    const cellArb = fc.constantFrom<Cell>(null, 0, 1);
    const boardArb = fc.array(fc.array(cellArb, { minLength: COLS, maxLength: COLS }), { minLength: ROWS, maxLength: ROWS });
    fc.assert(
      fc.property(boardArb, (b) => {
        for (const s of [0, 1] as const) {
          expect(linesOf(b, s).map((l) => JSON.stringify(l)).sort()).toEqual(bruteLines(b, s));
        }
      }),
    );
  });

  it("P-GAME-coffin-d: draw iff moves = 42 and no winner", () => {
    // Random full games: keep dropping into a random legal column until the end.
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: CELLS, maxLength: CELLS }), seatArb, (picks, first) => {
        let g = init("s", { firstSeat: first });
        for (const p of picks) {
          if (g.winner !== null || g.draw) break;
          const legal = [0, 1, 2, 3, 4, 5, 6].filter((c) => landingRow(g.board, c) >= 0);
          const r = drop(g, g.turnSeat, legal[p % legal.length] as number);
          if (!r.ok) throw new Error(r.code);
          g = r.state;
          expect(g.draw).toBe(g.moves === CELLS && g.winner === null);
        }
        expect(g.winner !== null || g.draw).toBe(true);
        expect(g.moves).toBeLessThanOrEqual(CELLS);
      }),
    );
  });

  it("P-GAME-coffin-e: no move is accepted after a win or draw; a full column returns column_full", () => {
    fc.assert(
      fc.property(columnsArb, seatArb, fc.integer({ min: 0, max: 6 }), (cols, first, c) => {
        const { states, rejected } = run(cols, first);
        const last = states[states.length - 1] as CoffinState;
        if (last.winner !== null || last.draw) {
          expect(drop(last, last.turnSeat, c)).toEqual({ ok: false, code: "illegal_move" });
          expect(drop(last, last.turnSeat === 0 ? 1 : 0, c)).toEqual({ ok: false, code: "illegal_move" });
        }
        for (const r of rejected) {
          const over = r.g.winner !== null || r.g.draw;
          if (over) expect(r.code).toBe("illegal_move");
          else if (r.col < 0 || r.col > 6) expect(r.code).toBe("illegal_move");
          else expect([r.code, landingRow(r.g.board, r.col)]).toEqual(["column_full", -1]);
        }
      }),
    );
  });
});
