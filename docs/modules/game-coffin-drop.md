# Module: `game-coffin-drop`

| Field | Value |
|---|---|
| Owner | C |
| Priority | P1 |
| Depends on | 13 (`game-engine`) |
| Branch | `mod/game-coffin-drop` |
| Code | `packages/games/src/coffinDrop.ts`, `packages/games/src/decks/coffin-drop.json` (UI lines), `apps/web/src/features/arcade/boards/CoffinDropBoard.tsx`, `e2e/arcade.spec.ts` (E2E-10) |
| Spec | §5.14 (FR-G-COFFIN), §5.18 (FR-A11Y-003), §9.4 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-G-COFFIN-001 | `alternating_turns` on a 7 × 6 board with gravity | M | P1 |
| FR-G-COFFIN-002 | Four in a row horizontally, vertically, both diagonals; draw on a full board | M | P1 |
| FR-G-COFFIN-003 | Reject moves out of turn, into a full column, outside 0–6, or after the end | M | P1 |
| FR-G-COFFIN-004 | Keyboard play: 1–7 selects a column, Enter drops | M | P1 |
| FR-A11Y-003 | Text alternatives for candle states, Spread counters and game boards ("Column 4, row 2, your lantern") | M | P1 |

FR-A11Y-003 sits here because the board announcement is its named example; candle text is FR-CANDLE-008 (`candles`) and the Spread's alternative is `ListView` (`chain-map`).

## 2. Design summary

- Quick game, plaintext, server-authoritative: the route runs `coffinDrop.reduce` and stores the result (no encryption).
- State `CoffinState = { board: (0|1|null)[6][7], turnSeat, moves, winner, draw, winningLine }`, row 0 = bottom.
- Events `drop(seat, column)` and `forfeit(seat)`; `drop` places the piece at the lowest empty row and checks the four directions through that cell.
- Errors: `not_your_turn`, `column_full`, `illegal_move`, `game_over` (codes from §13.1.4).
- Seat 0 (🎃 lantern) moves first in game 1; rematches alternate (FR-ENGINE-015).
- UI: Web Audio thud + dust puff; winning line glows and rises 8 px; reduced motion removes the bounce; an `aria-live` region announces every move.
- Built with `pnpm new:game coffin-drop`; record the elapsed time in §6 below.
- Copy "FOUR IN A GRAVE. YOU WIN." (CP-GAME-05) is game flavour, allowed by the G2 deck allowance.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-GAME-coffin-a | Gravity: every piece has a piece or the floor below it | `packages/games/src/coffinDrop.prop.test.ts` |
| P-GAME-coffin-b | Seats strictly alternate; piece counts differ by ≤ 1 | `packages/games/src/coffinDrop.prop.test.ts` |
| P-GAME-coffin-c | Win detection equals a brute-force scan of all 69 lines | `packages/games/src/coffinDrop.prop.test.ts` |
| P-GAME-coffin-d | Draw iff 42 moves and no winner | `packages/games/src/coffinDrop.prop.test.ts` |
| P-GAME-coffin-e | No move after a win or draw; a full column returns `column_full` | `packages/games/src/coffinDrop.prop.test.ts` |
| P-ENGINE-a…g | Engine properties re-run with the Coffin Drop module | `packages/games/src/engine.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-10 | Two bonded contexts: scripted vertical win detected; full column → `column_full`; `game_finished` whisper; candle +25 both sides |

## 5. Tasks

- [ ] 3.7 Run `pnpm new:game coffin-drop` and time it — open: no scaffold time recorded (Notes still say "record here when built")
- [x] 3.7 Reducer; P-GAME-coffin-a…e green (FR-G-COFFIN-001…003)
- [x] 3.7 Scripted fixtures: vertical, horizontal, both diagonals, full-board draw (§18.4)
- [x] 3.8 `CoffinDropBoard` with keys 1–7 + Enter and per-move announcements (FR-G-COFFIN-004, FR-A11Y-003)
- [x] Arcade registry entry and keyboard map
- [x] E2E-10 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- Four-in-a-row mechanic under our own name and art; not the Connect Four brand (§15.11).
- Scaffold time: _record here when built_.
