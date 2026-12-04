# Design Document: `game-trick-or-treat`

## Overview

A quick game on the shared engine (#[[file:.kiro/specs/game-engine/design.md]]): plaintext and server-authoritative.
Each `choose` move seals immediately; when both seats have sealed, the round is revealed, scored from the payoff
table, and the trust meter moves. The projection hides the other seat's sealed choice until both have sealed
(P-ENGINE-a).

Steering that applies: #[[file:.kiro/steering/games.md]], #[[file:.kiro/steering/voice-and-copy.md]] (verdict and
share lines, G2), #[[file:.kiro/steering/ui-and-accessibility.md]] (keyboard play, text alongside the candle).

## Architecture

```
round r (1–5): both seats owe a choice
  choose(seat, r, choice) → sealed[seat] = true (the other seat sees only that you sealed)
  both sealed → reveal: scores += payoff(c0, c1); trust = clamp(trust + delta, 0, 100)
    r < 5 → round r + 1 · r = 5 → finished; winner = higher score (null on a tie)
```

- Payoffs per round: Treat/Treat 3/3, Treat/Trick 0/5, Trick/Treat 5/0, Trick/Trick 1/1.
- Trust starts at 50: both Treat +20, both Trick −10, mixed −25; clamped to 0–100; drawn as a candle height.
- The game ends after exactly 5 revealed rounds or a forfeit (an abandon in a quick game gives the other seat the
  win, FR-ENGINE-011).
- Verdict from the final trust: ≥ 80, 50–79, 20–49, < 20, each mapped to a deck line. The share line is built on the
  device and opened through `apps/web/src/lib/share/`; CP-GAME-06 labels each round ("Trick or Treat? Round {n} of 5").

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `init`, `choose`, `reduce`, `project`, `checkInvariants` | `packages/games/src/trickOrTreat.ts` | Sealing, reveal, scoring, trust; `MAX_MOVES` = 10 |
| `payoff`, `trustDelta`, `clampTrust`, `outcomeOf` | `packages/games/src/trickOrTreat.ts` | Payoff table and trust changes |
| `verdictFor`, `VERDICT_DECK_ID`, `revealedRounds`, `winnerSeat` | `packages/games/src/trickOrTreat.ts` | Verdict thresholds, revealed history, winner |
| Deck | `packages/games/src/decks/tot.json` | Door, verdict, betrayal, mutual treat, mutual trick and share lines |
| Kavya | `packages/games/src/bot.ts` (`kavyaTotChoice`) | Reads only revealed rounds; occasional forgiveness |
| Board | `apps/web/src/features/arcade/boards/TrickOrTreatBoard.tsx` | Keyboard play, trust candle (`TrustCandle`), verdict, share line |
| WhatsApp hand-off | `apps/web/src/features/arcade/boards/fx.tsx` (`WhatsAppLink`), `apps/web/src/lib/share/index.ts` (`whatsappUrl`) | Share line opened on the device |
| Arcade tile | `packages/games/src/registry.ts` (`ARCADE_TILES`) | Registry entry and keyboard map |

## Data Models

- `TotState`: `round` (1–5), `choices` (per round, `[seat0, seat1]`, `treat | trick | null`), `sealed` (per seat),
  `scores` (per seat), `trust` (0–100), `trustLog` (applied change per revealed round, after clamping), `finished`.
- Move (`packages/contracts/src/rooms.ts`): `{ type: "choose", round: 1–5, choice: "treat" | "trick" }`.
- The retention summary keeps `scores` (`summarise` in `packages/games/src/engine.ts`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 in the deep tier (`FC_TIER=deep`).*

### Property P-GAME-tot-a: Payoff table
*For any* random choice sequence, payoffs match the table for all 4 combinations (Treat/Treat 3/3, Treat/Trick 0/5,
Trick/Treat 5/0, Trick/Trick 1/1).
**Validates: FR-G-TOT-001** · `packages/games/src/trickOrTreat.prop.test.ts`

### Property P-GAME-tot-b: Trust stays in range
*For any* random choice sequence, `0 ≤ trust ≤ 100`, and the trust changes match the outcomes (+20 / −10 / −25).
**Validates: FR-G-TOT-003** · `packages/games/src/trickOrTreat.prop.test.ts`

### Property P-GAME-tot-c: Exactly five rounds
*For any* random choice sequence, the game finishes after exactly 5 revealed rounds (or a forfeit).
**Validates: FR-G-TOT-001** · `packages/games/src/trickOrTreat.prop.test.ts`

### Property P-ENGINE-a…g: Engine properties with the Trick or Treat module
*For any* engine property defined in `game-engine`, it holds when the engine runs the Trick or Treat module.
**Validates: FR-ENGINE-001, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-007, FR-ENGINE-010, FR-ENGINE-011, FR-ENGINE-012** ·
`packages/games/src/engine.prop.test.ts` (P-ENGINE-e in `crypto.prop.test.ts`, P-ENGINE-f in `bot.prop.test.ts`)

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `illegal_move` | 422 | A wrong round, a second choice in the same round, a move other than `choose`, or any move after the end | "That move isn't allowed." |

## Testing Strategy

- **Properties**: P-GAME-tot-a…c in `trickOrTreat.prop.test.ts`; the engine properties re-run with this module
  (P-ENGINE-a has a Trick or Treat case: the other seat's current choice is invisible until both chose).
- **Unit**: `trickOrTreat.test.ts`, including a fixed choice sequence (§18.4) through trust clamping, verdict and
  winner, and the hidden-choice projection (FR-G-TOT-002).
- **E2E**: E2E-19 in `e2e/arcade.spec.ts`: 5 rounds scored per the table; the trust meter and verdict are shown; a
  share line is offered.
