# Design Document: `game-coffin-drop`

## Overview

A quick game on the shared engine (#[[file:.kiro/specs/game-engine/design.md]]): plaintext and server-authoritative.
The move route runs `coffinDrop.reduce` through `reduceRoomAt` and stores the result; nothing is encrypted. The
reducer places the piece at the lowest empty row of the column and checks the four directions through that cell
only.

Steering that applies: #[[file:.kiro/steering/games.md]], #[[file:.kiro/steering/ui-and-accessibility.md]] (keyboard
play, announcements, calm mode), #[[file:.kiro/steering/voice-and-copy.md]] (deck lines, G2).

## Architecture

```
POST /api/rooms/[id]/move {version, move: {type: "drop", column}} → DropMove (int 0–6)
  → engine: status, seat and version checks → coffinDrop.drop(state, seat, column)
      finished? → illegal_move · seat ≠ turnSeat → not_your_turn · column ∉ 0–6 → illegal_move
      landingRow < 0 → column_full · else place, moves + 1, lineThrough(row, col) → winner | draw | next turn
  → room finished on a win or draw → performGameEffects (game_finished whispers, bond events)
```

- Seat 0 (🎃 lantern) moves first in game 1; rematches alternate via `firstSeat` (FR-ENGINE-015).
- Forfeit is engine-level: the waiting seat may `claim_forfeit` after 72 h without a move, and an abandon in a quick
  game gives the other seat the win (FR-ENGINE-011).
- UI: the piece falls in 350 ms with a Web Audio thud (`coffinDrop` in `apps/web/src/lib/sound/synth.ts`); the
  winning line glows and rises 8 px; calm mode places the piece and shows a static outline instead of motion. A
  polite live region announces every move.
- "FOUR IN A GRAVE. YOU WIN." (CP-GAME-05) is game flavour, allowed by the G2 deck allowance.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `init`, `drop`, `reduce`, `project`, `checkInvariants` | `packages/games/src/coffinDrop.ts` | Gravity, turns, win and draw; `MAX_MOVES` = 42 |
| `landingRow`, `lineThrough`, `allLines`, `linesOf`, `legalColumns`, `winsByDropping` | `packages/games/src/coffinDrop.ts` | Board queries; `allLines()` is the 69-line brute-force reference |
| `coffinKeyToColumn` | `packages/games/src/registry.ts` | Keys 1–7 to columns 0–6 |
| Kavya | `packages/games/src/bot.ts` (`kavyaCoffinMove`, `kavyaCoffinLine`) | Win, block or "sleepy" move, plus a line from the deck |
| Deck | `packages/games/src/decks/coffin.json` | UI lines: taunt, bot, win, draw, rematch, share, full, forfeit |
| Board | `apps/web/src/features/arcade/boards/CoffinDropBoard.tsx` | Tap or keys 1–7 / ←→ then Enter; per-move announcements |
| Board strings | `apps/web/src/features/arcade/strings.ts` | `yourLanded` ("Your coffin landed in column {c}, row {r}"), `theirLanded`, `columnFree`, `columnFull` |
| Arcade tile | `packages/games/src/registry.ts` (`ARCADE_TILES`) | Registry entry and keyboard map |

## Data Models

- `CoffinState`: `board` (`(0 | 1 | null)[6][7]`, row 0 = bottom), `turnSeat`, `moves`, `winner`, `draw`,
  `winningLine`, `firstSeat`, `lastDrop` (`{ row, col, seat }`).
- Moves (`packages/contracts/src/rooms.ts`): `{ type: "drop", column: 0–6 }`; `{ type: "claim_forfeit" }` (engine).
- `room_moves.payload` holds the plaintext move; `rooms.state` holds the engine state with the board.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 in the deep tier (`FC_TIER=deep`).*

### Property P-GAME-coffin-a: Gravity
*For any* random move sequence on 7 × 6, every placed piece has a piece or the floor below it.
**Validates: FR-G-COFFIN-001** · `packages/games/src/coffinDrop.prop.test.ts`

### Property P-GAME-coffin-b: Turn alternation
*For any* random move sequence, seats strictly alternate and the two piece counts differ by at most 1.
**Validates: FR-G-COFFIN-003** · `packages/games/src/coffinDrop.prop.test.ts`

### Property P-GAME-coffin-c: Win detection
*For any* random board, win detection equals a brute-force scan of all 69 lines.
**Validates: FR-G-COFFIN-002** · `packages/games/src/coffinDrop.prop.test.ts`

### Property P-GAME-coffin-d: Draw
*For any* random full game, the game is a draw if and only if `moves = 42` and there is no winner.
**Validates: FR-G-COFFIN-002** · `packages/games/src/coffinDrop.prop.test.ts`

### Property P-GAME-coffin-e: Nothing after the end
*For any* random moves, no move is accepted after a win or draw, and a full column returns `column_full`.
**Validates: FR-G-COFFIN-003** · `packages/games/src/coffinDrop.prop.test.ts`

### Property P-ENGINE-a…g: Engine properties with the Coffin Drop module
*For any* engine property defined in `game-engine`, it holds when the engine runs the Coffin Drop module.
**Validates: FR-ENGINE-001, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-007, FR-ENGINE-010, FR-ENGINE-011, FR-ENGINE-012** ·
`packages/games/src/engine.prop.test.ts` (P-ENGINE-e in `crypto.prop.test.ts`, P-ENGINE-f in `bot.prop.test.ts`)

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `not_your_turn` | 400 | A drop by the seat that isn't on turn | "It's not your turn yet." |
| `column_full` | 422 | The column has no empty row | "That column is full." |
| `illegal_move` | 422 | A column outside 0–6 (reducer), or any drop after a win or draw | "That move isn't allowed." |
| `invalid_request` | 422 | A request body with a column outside 0–6 fails the `DropMove` schema | "Something in that request wasn't right." |

The module doc also lists `game_over` (from §13.1.4); `packages/contracts/src/errors.ts` defines no such code, and a
drop after the end returns `illegal_move`.

## Testing Strategy

- **Properties**: P-GAME-coffin-a…e in `coffinDrop.prop.test.ts`; the engine properties re-run with this module.
- **Unit**: scripted fixtures in `coffinDrop.test.ts`: vertical, horizontal, both diagonals, full-board draw (§18.4),
  the rejection cases, the swapped-seat rematch and the keys 1–7 map.
- **Integration**: `supabase/tests/arcade-summons.int.test.ts` (bonded quick game, stale version 409, `column_full`,
  vertical win, +25 relight and whispers).
- **E2E**: E2E-10 in `e2e/arcade.spec.ts`: two bonded contexts play a scripted vertical win; a full column gets
  `column_full`; a `game_finished` whisper arrives; the candle shows +25 on both sides. Per spec decision #49 a game
  also emits one capped `game_move` (+10/day), so E2E-10 asserts the single +25 `game_finished` event and that both
  players see the same flame.
