# Implementation Plan: `demo-mode`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/demo-mode.md]] §5.

- [x] 1. P0 skeleton
  - [x] 1.1 (A) Demo partition in `seed.sql`, demo invite, `POST /api/curse/demo` with 20/h per IP
    - `supabase/seed.sql`, `scripts/seed-demo.ts`, `apps/web/src/app/api/curse/demo/route.ts`
    - _Requirements: FR-DEMO-002_
  - [x] 1.2 (B) `/demo` beats 0–30 s with stubs for the rest; `DemoBadge` everywhere
    - _Requirements: FR-DEMO-001, FR-DEMO-003_
  - [x] 1.3 E2E-02 ≤ 60 s with stubs for later beats
    - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed
    - _Requirements: FR-DEMO-001_

- [x] 2. Cached example drafts and polling fallback
  - _Requirements: FR-DEMO-006, FR-AI-010_

- [x] 3. P1 full path
  - [x] 3.1 Beats 30–60 s: the game, The Spread, the demo Haunt
    - _Requirements: FR-DEMO-004_
  - [x] 3.2 **Curse a real friend**
    - Retires the running demo node, creates a normal root (spec decision #54)
    - _Requirements: FR-DEMO-005_
  - [x] 3.3 Keyboard pass and focus order
    - E2E-02 drives the whole demo by keyboard and checks focus order
    - _Requirements: FR-A11Y-002_
  - [x] 3.4 G5 green at both viewports (E2E-02/03)
    - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed
    - _Requirements: FR-DEMO-001_

- [ ] 4. Two human dry runs on a cold load before launch (§23.2 question 6)
  - Open: needs two human dry runs
  - _Requirements: FR-DEMO-001_
