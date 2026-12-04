# Requirements Document: `game-coffin-drop`

## Introduction

Coffin Drop is the quick game bonds start in-app: two players take turns dropping coffins into a 7 × 6 graveyard,
and the first to get four in a row wins. It is a four-in-a-row mechanic under our own name and art, not the Connect
Four brand (§15.11). This spec also carries FR-A11Y-003, because the board announcement is its named example.

| | |
|---|---|
| Owner | C |
| Priority | P1 |
| Product spec | §5.14 (FR-G-COFFIN), §5.18 (FR-A11Y-003), §9.4 |
| Module doc | #[[file:docs/modules/game-coffin-drop.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Board**: 7 columns × 6 rows; row 0 is the bottom, and a dropped piece falls to the lowest empty row.
- **Line**: four pieces of one seat in a row horizontally, vertically or on either diagonal (69 possible lines).
- **Lantern**: seat 0's piece (🎃); seat 0 moves first in game 1, and rematches alternate (FR-ENGINE-015).
- **Draw**: a full board (42 moves) with no line.

## Requirements

### Requirement 1: Four in a row with gravity

**User Story:** As two bonded friends with a spare minute, I want a familiar drop-and-connect game, so that we can
play a quick round without reading any rules.

#### Acceptance Criteria

1. `FR-G-COFFIN-001` THE SYSTEM SHALL run Coffin Drop as `alternating_turns` on a 7-column × 6-row board with gravity (§9.4).
2. `FR-G-COFFIN-002` THE SYSTEM SHALL detect four in a row horizontally, vertically and on both diagonals, and a draw when the board is full with no line.

### Requirement 2: Refuse illegal moves

**User Story:** As a player, I want the server to refuse any move that breaks the rules, so that neither phone can
cheat or get the board out of step.

#### Acceptance Criteria

1. `FR-G-COFFIN-003` THE SYSTEM SHALL reject moves out of turn, into a full column, outside 0–6, or after the game ends.

### Requirement 3: Play by keyboard and screen reader

**User Story:** As a player who uses a keyboard or a screen reader, I want to choose a column with keys and hear
every move, so that I can play the whole game without a pointer or sight of the board.

#### Acceptance Criteria

1. `FR-G-COFFIN-004` THE SYSTEM SHALL support keyboard play (keys 1–7 select a column; Enter drops).
2. `FR-A11Y-003` THE SYSTEM SHALL provide text alternatives for candle states, Spread counters, game boards (Coffin Drop announces "Column 4, row 2, your lantern").

FR-A11Y-003 is shared: candle text is FR-CANDLE-008 (`candles`) and the Spread's alternative is `ListView`
(`chain-map`); this module owns the game-board part.
