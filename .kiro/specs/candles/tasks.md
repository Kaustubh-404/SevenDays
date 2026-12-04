# Implementation Plan: `candles`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/candles.md]] §5.

- [ ] 1. Module doc reviewed; P-CANDLE-a…i named
  - Open: doc exists and names P-CANDLE-a…i; owner review not recorded
  - _Requirements: FR-CANDLE-001…008_

- [x] 2. Flame maths
  - [x] 2.1 `candle.ts` flame maths and bands
    - **Property P-CANDLE-a, P-CANDLE-b, P-CANDLE-c, P-CANDLE-f, P-CANDLE-g** in `candle.prop.test.ts`
    - _Requirements: FR-CANDLE-001, FR-CANDLE-002_
  - [x] 2.2 SQL `candle_flame` / `candle_state_of` matching TS within 1e-9
    - _Requirements: FR-CANDLE-001, FR-CANDLE-002_

- [x] 3. Relights
  - [x] 3.1 `trg_bond_event_relight` with caps and idempotency
    - **Property P-CANDLE-d, P-CANDLE-e, P-CANDLE-i** in `candle.prop.test.ts`; SQL twin in `supabase/tests/rls-sweep.int.test.ts`
    - _Requirements: FR-CANDLE-003_
  - [x] 3.2 Relight route + WhatsApp nudge
    - `apps/web/src/app/api/bonds/[id]/relight/route.ts`
    - _Requirements: FR-CANDLE-006_

- [x] 4. Band-entry whispers in the sweep
  - **Property P-CANDLE-h** in `candle.prop.test.ts`
  - _Requirements: FR-CANDLE-004_

- [x] 5. `CandleCard` (owner B)
  - Screen-reader text, Ghosting visuals, **Send them a tape**
  - _Requirements: FR-CANDLE-007, FR-CANDLE-008_

- [x] 6. Copy review: no shaming words (G2 green)
  - _Requirements: FR-CANDLE-005_

- [x] 7. E2E-21 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
