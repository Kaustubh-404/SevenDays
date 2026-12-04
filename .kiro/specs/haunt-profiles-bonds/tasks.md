# Implementation Plan: `haunt-profiles-bonds`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/haunt-profiles-bonds.md]] §5.

- [ ] 1. Module doc reviewed; P-BOND-a…f named
  - Open: doc exists and names P-BOND-a…f; owner review not recorded
  - _Requirements: FR-PROF-001…011, FR-BOND-001…014, FR-SAFE-004, FR-SAFE-005, FR-SAFE-008, FR-PRIV-009_

- [x] 2. Database: `0003_haunt.sql` + RLS + triggers
  - Tables: profiles, bonds, bond_events, bond_invites, blocks, reports + `open_reports`, whispers
  - RLS in `0008_rls.sql`; triggers (auto-accept, block cascade, report thresholds) in `0007_triggers.sql`
  - _Requirements: FR-BOND-001, FR-BOND-007, FR-SAFE-004, FR-SAFE-005_

- [x] 3. `bondReducer` with fast properties
  - `packages/haunt-core/src/bonds.ts`; search rules in `search.ts`
  - **Property P-BOND-a, P-BOND-b, P-BOND-c, P-BOND-d** in `bonds.prop.test.ts`; **Property P-BOND-f** in `search.prop.test.ts`
  - _Requirements: FR-BOND-001…010_

- [x] 4. Routes
  - [x] 4.1 `/api/haunt/claim`, `/api/haunt/available` (spec decision #6), `/api/profile*`
    - _Requirements: FR-PROF-001…009, FR-SAFE-008_
  - [x] 4.2 `/api/bonds/*`, `/api/search` with limits
    - _Requirements: FR-BOND-002…014_
  - [x] 4.3 `/api/blocks`, `/api/reports`
    - _Requirements: FR-SAFE-004, FR-SAFE-005_
  - [x] 4.4 Auto-bond from ghost-link Join and accepted chain passes
    - _Requirements: FR-BOND-005…007_
  - [x] 4.5 `DELETE /api/profile` + `delete_haunt`; E2E-23 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
    - _Requirements: FR-PRIV-009_

- [x] 5. RLS integration green
  - **Property P-BOND-e** in `supabase/tests/wall.int.test.ts`, `packages/haunt-core/src/wall.prop.test.ts`
  - _Requirements: FR-PROF-006, FR-PROF-007_

- [x] 6. Screens (owner B)
  - [x] 6.1 `/haunt/claim`, `/u/[handle]`, `/haunt/search`, `/h/[token]`, unsaved banner
    - _Requirements: FR-PROF-011_
  - [x] 6.2 E2E-08, E2E-09 and E2E-16 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
    - _Requirements: FR-PROF-001, FR-PROF-008, FR-BOND-002, FR-BOND-003, FR-BOND-006, FR-BOND-007, FR-BOND-011, FR-BOND-013, FR-SAFE-004_

- [x] 7. **Save your Haunt** identity linking (timeboxed 30 min)
  - Email magic link or Google linked to the same user ID in `SettingsView`
  - _Requirements: FR-PROF-010_
