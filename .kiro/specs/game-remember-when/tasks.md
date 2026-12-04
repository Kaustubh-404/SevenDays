# Implementation Plan: `game-remember-when`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/game-remember-when.md]] §5.

- [ ] 1. Run `pnpm new:game remember-when` and time it (step 4.5)
  - Record the elapsed time in the module doc §6 (ADR-008)
  - Open: no scaffold time recorded (Notes still say "record here when built")

- [x] 2. Reducer and seeded prompt selection
  - [x] 2.1 `reduce`, `promptIdsFor`, `deeperYes`, `combineMarks` in `packages/games/src/rememberWhen.ts`
    - _Requirements: FR-G-RW-001, FR-G-RW-002, FR-G-RW-003_
  - [x] 2.2 Property tests
    - **Property P-GAME-rw-a, P-GAME-rw-b, P-GAME-rw-c** in `rememberWhen.prop.test.ts`
    - _Requirements: FR-G-RW-001…003_

- [x] 3. Deck in 3 locales with tiers; G2 green
  - `packages/games/src/decks/rw.json`; tiers as `group`, Tender items `optIn: true`

- [x] 4. Kavya bot script
  - `kavyaRwAnswers`, `kavyaRwMarks`, `kavyaRwDeeper` in `packages/games/src/bot.ts`

- [x] 5. `RememberWhenBoard` with keyboard play; Memory Fight card
  - `apps/web/src/features/arcade/boards/RememberWhenBoard.tsx`, `apps/web/src/features/arcade/MemoryFightCard.tsx`
  - _Requirements: FR-G-RW-004_

- [x] 6. Arcade registry entry and keyboard map
  - `ARCADE_TILES` in `packages/games/src/registry.ts`

- [x] 7. E2E stub filled in
  - `e2e/remember-when.spec.ts`
  - _Requirements: FR-G-RW-001…004_
