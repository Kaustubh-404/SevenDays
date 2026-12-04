# Implementation Plan: `summons`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/summons.md]] §5.

- [ ] 1. Module doc reviewed; P-SUMMON-a…f named
  - Open: doc exists and names P-SUMMON-a…f; owner review not recorded
  - _Requirements: FR-SUMMON-001…010_

- [x] 2. `summonReducer` with fast properties
  - `packages/haunt-core/src/summons.ts`
  - **Property P-SUMMON-a, P-SUMMON-b, P-SUMMON-c, P-SUMMON-d, P-SUMMON-e** in `summons.prop.test.ts`
  - _Requirements: FR-SUMMON-001, FR-SUMMON-003…005, FR-SUMMON-007…009_

- [x] 3. Database
  - `0005_summons.sql` + triggers + RLS
  - _Requirements: FR-SUMMON-001, FR-SUMMON-003, FR-SUMMON-008_

- [x] 4. Routes and the sweep
  - [x] 4.1 `/api/summons*` routes including `resolve` (spec decision #15)
    - _Requirements: FR-SUMMON-001…010_
  - [x] 4.2 Rise and expire in the sweep
    - _Requirements: FR-SUMMON-007_

- [x] 5. Client (owner B)
  - [x] 5.1 Client `.ics` builder
    - `buildSummonIcs` in `packages/chain-core/src/ics.ts`, downloaded by `apps/web/src/lib/share/ics.ts`
    - **Property P-SUMMON-f** in `packages/chain-core/src/ics.prop.test.ts`
    - _Requirements: FR-SUMMON-002, FR-SUMMON-006_
  - [x] 5.2 `/summons`, `/s/[token]` UI with times shown as "your time · their time"
    - _Requirements: FR-SUMMON-002, FR-SUMMON-010_

- [x] 6. E2E-15 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
  - _Requirements: FR-SUMMON-003, FR-SUMMON-004, FR-SUMMON-006, FR-SUMMON-008_
