# Implementation Plan: `game-coffin-drop`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/game-coffin-drop.md]] §5.

- [ ] 1. Run `pnpm new:game coffin-drop` and time it (step 3.7)
  - Record the elapsed time in the module doc §6 (ADR-008)
  - Open: no scaffold time recorded (Notes still say "record here when built")

- [x] 2. Reducer
  - [x] 2.1 `drop`, `reduce`, `lineThrough`, `allLines` in `packages/games/src/coffinDrop.ts`
    - _Requirements: FR-G-COFFIN-001, FR-G-COFFIN-002, FR-G-COFFIN-003_
  - [x] 2.2 Property tests
    - **Property P-GAME-coffin-a, P-GAME-coffin-b, P-GAME-coffin-c, P-GAME-coffin-d, P-GAME-coffin-e** in
      `coffinDrop.prop.test.ts`
    - _Requirements: FR-G-COFFIN-001…003_

- [x] 3. Scripted fixtures (§18.4)
  - Vertical, horizontal, both diagonals, full-board draw in `coffinDrop.test.ts`
  - _Requirements: FR-G-COFFIN-002_

- [x] 4. `CoffinDropBoard` with keys 1–7 + Enter and per-move announcements (step 3.8)
  - `apps/web/src/features/arcade/boards/CoffinDropBoard.tsx`
  - _Requirements: FR-G-COFFIN-004, FR-A11Y-003_

- [x] 5. Arcade registry entry and keyboard map
  - `ARCADE_TILES` and `coffinKeyToColumn` in `packages/games/src/registry.ts`

- [x] 6. E2E-10 green
  - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed
  - _Requirements: FR-G-COFFIN-002, FR-G-COFFIN-003, FR-ENGINE-013_
