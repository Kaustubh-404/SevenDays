# Implementation Plan: `memory-wall`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/memory-wall.md]] §5.

- [ ] 1. Module doc reviewed; P-BOND-e, P-BOND-h, P-PRIV-f named
  - Open: doc exists and names P-BOND-e, P-BOND-h, P-PRIV-f; owner review not recorded
  - _Requirements: FR-WALL-001…012_

- [x] 2. Database
  - `0004_wall.sql`: polaroids (including `alt`, spec decision #8), tags, reactions, the private `polaroids` bucket; RLS
  - _Requirements: FR-WALL-003, FR-WALL-005_

- [x] 3. `wallRules` with fast properties
  - `packages/haunt-core/src/wall.ts`
  - **Property P-BOND-h** in `wall.prop.test.ts`
  - _Requirements: FR-WALL-004_

- [x] 4. Routes
  - [x] 4.1 `/api/polaroids/upload-url`, `/api/polaroids`, `DELETE /api/polaroids/[id]`
    - _Requirements: FR-WALL-002, FR-WALL-003, FR-WALL-010, FR-WALL-012_
  - [x] 4.2 `/api/wall` with signed URLs and cursor paging
    - **Property P-BOND-e** in `supabase/tests/wall.int.test.ts`, `packages/haunt-core/src/wall.prop.test.ts`
    - _Requirements: FR-WALL-005…007_
  - [x] 4.3 `/api/reactions` and tag removal
    - _Requirements: FR-WALL-008, FR-WALL-009_

- [x] 5. Client (owner B)
  - [x] 5.1 Client image pipeline
    - `apps/web/src/lib/image/index.ts`
    - **Property P-PRIV-f** in `packages/privacy/test/exif.test.ts`
    - _Requirements: FR-WALL-001_
  - [x] 5.2 `/wall`, `/wall/new` with alt text, consent line CP-SAFE-05, tagging, reactions
    - _Requirements: FR-WALL-004, FR-WALL-007, FR-WALL-008, FR-WALL-009_

- [x] 6. Report flow + auto-hide
  - _Requirements: FR-WALL-011_

- [x] 7. E2E-14 and E2E-20 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
  - _Requirements: FR-WALL-001, FR-WALL-002, FR-WALL-005, FR-WALL-006, FR-WALL-011_
