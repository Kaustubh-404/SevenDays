// Coffin Drop (§9.4): quick, alternating_turns, server-authoritative. 7 columns × 6 rows, row 0 = bottom.
import { err, ok } from "@sd/contracts";
import type { Move, ReducerResult } from "@sd/contracts";
import type { GameCtx, GameProjection, Seat } from "./types";

export const COFFIN_KIND = "coffin_drop" as const;
export const ROWS = 6;
export const COLS = 7;
export const CELLS = ROWS * COLS;
export const CONNECT = 4;

export type Cell = Seat | null;
/** board[row][col]; row 0 is the bottom (gravity pulls towards row 0). */
export type Board = Cell[][];
export type RC = [number, number];

export type CoffinState = {
  board: Board;
  turnSeat: Seat;
  moves: number;
  winner: Seat | null;
  draw: boolean;
  winningLine: RC[] | null;
  /** Seat that moved first (rematches swap it, FR-ENGINE-015). */
  firstSeat: Seat;
  lastDrop: { row: number; col: number; seat: Seat } | null;
};

export type CoffinInitOpts = { firstSeat?: Seat };

export const emptyBoard = (): Board => Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => null));

export function init(_seed?: string, opts: CoffinInitOpts = {}): CoffinState {
  const firstSeat = opts.firstSeat ?? 0;
  return {
    board: emptyBoard(),
    turnSeat: firstSeat,
    moves: 0,
    winner: null,
    draw: false,
    winningLine: null,
    firstSeat,
    lastDrop: null,
  };
}

export const cellAt = (b: Board, r: number, c: number): Cell | undefined => b[r]?.[c];

/** Lowest empty row in a column, or -1 when full. */
export function landingRow(b: Board, col: number): number {
  for (let r = 0; r < ROWS; r++) if (cellAt(b, r, col) === null) return r;
  return -1;
}

export const isFinished = (g: CoffinState): boolean => g.winner !== null || g.draw;

export function legalColumns(g: CoffinState): number[] {
  if (isFinished(g)) return [];
  const out: number[] = [];
  for (let c = 0; c < COLS; c++) if (landingRow(g.board, c) >= 0) out.push(c);
  return out;
}

// ---------- lines ----------

const DIRS: readonly RC[] = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // diagonal ↗
  [1, -1], // diagonal ↖
];

let ALL_LINES: RC[][] | null = null;
/** Every possible line of four on a 7×6 board: 24 horizontal + 21 vertical + 12 + 12 diagonal = 69. */
export function allLines(): RC[][] {
  if (ALL_LINES) return ALL_LINES;
  const lines: RC[][] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of DIRS) {
        const line: RC[] = [];
        for (let k = 0; k < CONNECT; k++) line.push([r + dr * k, c + dc * k]);
        if (line.every(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS)) lines.push(line);
      }
    }
  }
  ALL_LINES = lines;
  return lines;
}

/**
 * A line of four for `seat` through (row, col), scanning the four directions outward. Returns the first window
 * of four (lowest/leftmost start) that contains the cell, or null.
 */
export function lineThrough(b: Board, row: number, col: number, seat: Seat): RC[] | null {
  for (const [dr, dc] of DIRS) {
    let back = 0;
    while (cellAt(b, row - dr * (back + 1), col - dc * (back + 1)) === seat) back++;
    let fwd = 0;
    while (cellAt(b, row + dr * (fwd + 1), col + dc * (fwd + 1)) === seat) fwd++;
    if (back + fwd + 1 >= CONNECT) {
      const start = Math.max(-back, -(CONNECT - 1));
      const line: RC[] = [];
      for (let k = 0; k < CONNECT; k++) line.push([row + dr * (start + k), col + dc * (start + k)]);
      return line;
    }
  }
  return null;
}

/** Every 4-line on the board owned entirely by `seat`, found by run scanning (not the 69-line table). */
export function linesOf(b: Board, seat: Seat): RC[][] {
  const found: RC[][] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of DIRS) {
        let k = 0;
        while (k < CONNECT && cellAt(b, r + dr * k, c + dc * k) === seat) k++;
        if (k === CONNECT) found.push(Array.from({ length: CONNECT }, (_, i): RC => [r + dr * i, c + dc * i]));
      }
    }
  }
  return found;
}

/** Would `seat` win by dropping into `col` now? */
export function winsByDropping(b: Board, col: number, seat: Seat): boolean {
  const r = landingRow(b, col);
  if (r < 0) return false;
  const next = cloneBoard(b);
  (next[r] as Cell[])[col] = seat;
  return lineThrough(next, r, col, seat) !== null;
}

export function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

// ---------- reducer ----------

/** `drop(seat, column)` (§9.4). Errors: illegal_move after the end or outside 0–6, not_your_turn, column_full. */
export function drop(g: CoffinState, seat: Seat, column: number): ReducerResult<CoffinState> {
  if (isFinished(g)) return err("illegal_move");
  if (seat !== g.turnSeat) return err("not_your_turn");
  if (!Number.isInteger(column) || column < 0 || column >= COLS) return err("illegal_move");
  const row = landingRow(g.board, column);
  if (row < 0) return err("column_full");
  const board = cloneBoard(g.board);
  (board[row] as Cell[])[column] = seat;
  const moves = g.moves + 1;
  const line = lineThrough(board, row, column, seat);
  const winner = line ? seat : null;
  const draw = !line && moves === CELLS;
  return ok({
    ...g,
    board,
    moves,
    winner,
    draw,
    winningLine: line,
    turnSeat: seat === 0 ? 1 : 0,
    lastDrop: { row, col: column, seat },
  });
}

export function reduce(g: CoffinState, seat: Seat, move: Move, _ctx?: GameCtx): ReducerResult<CoffinState> {
  if (move.type !== "drop") return err("illegal_move");
  return drop(g, seat, move.column);
}

export const winnerSeat = (g: CoffinState): Seat | null => g.winner;
export const turnSeat = (g: CoffinState): Seat | null => (isFinished(g) ? null : g.turnSeat);
export const seatsToAct = (g: CoffinState): Seat[] => (isFinished(g) ? [] : [g.turnSeat]);
export const pieceCount = (b: Board, seat: Seat): number => b.flat().filter((x) => x === seat).length;

/**
 * Viewer projection. Everything is public in Coffin Drop.
 * public: { board, turnSeat, moves, winner, draw, winningLine, lastDrop, legalColumns, firstSeat }
 * yours:  { piece: "lantern"|"ghost", seat }   theirs: { piece }   (never hidden)
 */
export function project(g: CoffinState, viewer: Seat): GameProjection {
  const piece = (s: Seat) => (s === 0 ? "lantern" : "ghost");
  return {
    phase: isFinished(g) ? "over" : "play",
    round: 1,
    turnSeat: turnSeat(g),
    public: {
      board: g.board.map((r) => [...r]),
      turnSeat: g.turnSeat,
      moves: g.moves,
      winner: g.winner,
      draw: g.draw,
      winningLine: g.winningLine,
      lastDrop: g.lastDrop,
      legalColumns: legalColumns(g),
      firstSeat: g.firstSeat,
    },
    yours: { seat: viewer, piece: piece(viewer) },
    theirs: { piece: piece(viewer === 0 ? 1 : 0) },
  };
}

/** Invariants (P-ENGINE-c, P-GAME-coffin-a/b/d). */
export function checkInvariants(g: CoffinState): string[] {
  const v: string[] = [];
  const b = g.board;
  if (b.length !== ROWS || b.some((r) => r.length !== COLS)) return ["board shape"];
  for (let r = 1; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (cellAt(b, r, c) !== null && cellAt(b, r - 1, c) === null) v.push(`floating piece at ${r},${c}`);
    }
  }
  const n0 = pieceCount(b, 0);
  const n1 = pieceCount(b, 1);
  if (n0 + n1 !== g.moves) v.push("moves ≠ pieces");
  const first = g.firstSeat;
  const nFirst = first === 0 ? n0 : n1;
  const nSecond = first === 0 ? n1 : n0;
  if (!(nFirst === nSecond || nFirst === nSecond + 1)) v.push("turn alternation broken");
  if (!isFinished(g)) {
    const expectedTurn: Seat = g.moves % 2 === 0 ? first : first === 0 ? 1 : 0;
    if (g.turnSeat !== expectedTurn) v.push("turnSeat out of sequence");
  }
  if (g.draw && (g.moves !== CELLS || g.winner !== null)) v.push("draw without a full board, or with a winner");
  if (!g.draw && g.winner === null && g.moves === CELLS) v.push("full board neither draw nor win");
  if (g.winner !== null && (!g.winningLine || g.winningLine.some(([r, c]) => cellAt(b, r, c) !== g.winner))) {
    v.push("winner without a matching line");
  }
  if (g.winner === null && (linesOf(b, 0).length > 0 || linesOf(b, 1).length > 0)) v.push("unclaimed line");
  return v;
}

export const MAX_MOVES = CELLS;
