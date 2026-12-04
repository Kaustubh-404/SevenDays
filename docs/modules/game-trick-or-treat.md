# Module: `game-trick-or-treat`

| Field | Value |
|---|---|
| Owner | C |
| Priority | P2 |
| Depends on | 13 (`game-engine`) |
| Branch | `mod/game-trick-or-treat` |
| Code | `packages/games/src/trickOrTreat.ts`, `packages/games/src/decks/trick-or-treat.json` (verdict lines), `apps/web/src/features/arcade/boards/TrickOrTreatBoard.tsx`, `e2e/arcade.spec.ts` (E2E-19) |
| Spec | §5.14 (FR-G-TOT), §9.6 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-G-TOT-001 | `sealed_rounds`, 5 rounds, server-authoritative, payoff table §9.6 | M | P2 |
| FR-G-TOT-002 | Each round's choices hidden from the other seat until both sealed | M | P2 |
| FR-G-TOT-003 | Trust meter 0–100 and a final verdict with a WhatsApp share line | M | P2 |

## 2. Design summary

- Quick game, plaintext, server-authoritative; the projection hides the other seat's sealed choice until both sealed (P-ENGINE-a).
- Payoffs per round: Treat/Treat 3/3, Treat/Trick 0/5, Trick/Treat 5/0, Trick/Trick 1/1.
- Trust meter starts at 50: both Treat +20, both Trick −10, mixed −25; clamped to 0–100; animates as a candle height.
- Ends after exactly 5 revealed rounds or a forfeit; verdict line from the deck; share line via `apps/web/src/lib/share/` (CP-GAME-06 for the round label).
- Built with `pnpm new:game trick-or-treat`; record the elapsed time below.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-GAME-tot-a | Payoffs match the table for all 4 combinations | `packages/games/src/trickOrTreat.prop.test.ts` |
| P-GAME-tot-b | `0 ≤ trust ≤ 100`; changes match outcomes (+20 / −10 / −25) | `packages/games/src/trickOrTreat.prop.test.ts` |
| P-GAME-tot-c | Finishes after exactly 5 revealed rounds (or a forfeit) | `packages/games/src/trickOrTreat.prop.test.ts` |
| P-ENGINE-a…g | Engine properties re-run with the Trick or Treat module | `packages/games/src/engine.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-19 | 5 rounds scored per the table; trust meter and verdict shown; share line offered |

## 5. Tasks

- [ ] 4.5 Run `pnpm new:game trick-or-treat` and time it — open: no scaffold time recorded (Notes still say "record here when built")
- [x] 4.5 Reducer; P-GAME-tot-a…c green (FR-G-TOT-001…003)
- [x] 4.5 Choice sequences fixture (§18.4) and Kavya bot script
- [x] `TrickOrTreatBoard` with keyboard play, trust meter, verdict, share line
- [x] Arcade registry entry and keyboard map
- [x] E2E-19 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- Cut order (§20.4): Trick or Treat is item 6; the 20:00 scope check on seeding day may drop it.
- Scaffold time: _record here when built_.
