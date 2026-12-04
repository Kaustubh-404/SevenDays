# Implementation Plan: `game-since-we-last-spoke`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/game-since-we-last-spoke.md]] §5.

- [ ] 1. Module doc reviewed; properties named before code
  - Write `docs/modules/game-since-we-last-spoke.md`; name P-GAME-swls-a…c
  - Open: doc exists and names P-GAME-swls-a…c; owner review not recorded
  - _Requirements: FR-G-SWLS-001…005_

- [x] 2. Reducer and scoring
  - [x] 2.1 `reduce` with phases `write → guess → reveal`, `WritePayload`, `GuessPayload` and `scoreSwls` in
    `packages/games/src/sinceWeLastSpoke.ts`
    - _Requirements: FR-G-SWLS-001, FR-G-SWLS-002, FR-G-SWLS-003_
  - [x] 2.2 Property tests
    - **Property P-GAME-swls-a, P-GAME-swls-b, P-GAME-swls-c** in `sinceWeLastSpoke.prop.test.ts`
    - _Requirements: FR-G-SWLS-001…003_

- [x] 3. 48-starter deck in 3 locales; G2 green
  - `packages/games/src/decks/swls.json`; chips via `promptChipsFor`
  - _Requirements: FR-G-SWLS-005_

- [x] 4. Kavya bot script for the demo round
  - `kavyaSwlsWrite`, `kavyaSwlsGuess` in `packages/games/src/bot.ts`; sets in `packages/games/src/decks/bot-kavya.json`

- [x] 5. `SwlsBoard` with keyboard play and reveal animation (step 3.8)
  - `apps/web/src/features/arcade/boards/SwlsBoard.tsx`

- [x] 6. **Tell me more** WhatsApp hand-off
  - CP-WA-05 prefill built on the device; the statement never reaches the server
  - _Requirements: FR-G-SWLS-004_

- [x] 7. E2E-11, E2E-12, E2E-13 green
  - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed
  - _Requirements: FR-G-SWLS-004, FR-ENGINE-007, FR-ENGINE-008, FR-ENGINE-009, FR-ENGINE-010_
