# Implementation Plan: `game-trick-or-treat`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/game-trick-or-treat.md]] §5.

- [ ] 1. Run `pnpm new:game trick-or-treat` and time it (step 4.5)
  - Record the elapsed time in the module doc §6 (ADR-008)
  - Open: no scaffold time recorded (Notes still say "record here when built")

- [x] 2. Reducer
  - [x] 2.1 `choose`, `reduce`, `payoff`, `trustDelta`, `verdictFor` in `packages/games/src/trickOrTreat.ts`
    - _Requirements: FR-G-TOT-001, FR-G-TOT-002, FR-G-TOT-003_
  - [x] 2.2 Property tests
    - **Property P-GAME-tot-a, P-GAME-tot-b, P-GAME-tot-c** in `trickOrTreat.prop.test.ts`
    - _Requirements: FR-G-TOT-001, FR-G-TOT-003_

- [x] 3. Choice sequences fixture (§18.4) and Kavya bot script
  - Fixed sequence in `trickOrTreat.test.ts`; `kavyaTotChoice` in `packages/games/src/bot.ts`
  - _Requirements: FR-G-TOT-001, FR-G-TOT-003_

- [x] 4. `TrickOrTreatBoard` with keyboard play, trust meter, verdict, share line
  - `apps/web/src/features/arcade/boards/TrickOrTreatBoard.tsx`
  - _Requirements: FR-G-TOT-003_

- [x] 5. Arcade registry entry and keyboard map
  - `ARCADE_TILES` in `packages/games/src/registry.ts`

- [x] 6. E2E-19 green
  - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed
  - _Requirements: FR-G-TOT-001, FR-G-TOT-003_
