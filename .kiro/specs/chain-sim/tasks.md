# Implementation Plan: `chain-sim`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/chain-sim.md]] §5. `chain-sim` has no FR IDs; `_Requirements:_` lines point at
the numbered criteria in `requirements.md`.

- [x] 1. Package + CLI (`run`, `plan`) importing `chain-core`
  - `packages/chain-sim/src/` (`sim.ts`, `cli.ts`, `report.ts`, `rng.ts`); deterministic for a fixed `--rng-seed`
  - **Property P-CORE-a…f** hold for every simulated forest (`packages/chain-sim/src/sim.test.ts`)
  - _Requirements: 1.1, 2.1, 5.1, 5.2_

- [ ] 2. Run `sim run` + `sim plan` with priors (open 0.7, pass 0.5, 1.8 passes); save to `docs/launch/seeding-plan-day1.md`; confirm the seed count
  - Open: run and plan outputs are saved; the team's seed-count decision line is still blank
  - _Requirements: 1.1, 2.1_

- [ ] 3. `sim fit` against `/api/stats` (first check at 12:00 on seeding day)
  - Open: needs live production /api/stats on seeding day
  - _Requirements: 3.1_

- [ ] 4. §21.3 reseed decisions at 15:00 and 20:00 → `docs/launch/day2-20.md`
  - Open: launch-day task; docs/launch/day2-20.md is an unfilled template
  - _Requirements: 2.1, 3.1_

- [ ] 5. `sim check` on an anonymous staging export
  - Open: needs a staging export (`sim check` exists)
  - **Property P-CORE-a…f** reported with minimal slices by `checkEvents` (`packages/chain-sim/src/check.ts`)
  - _Requirements: 4.1–4.7, 5.2_

- [ ] 6. Launch-day `sim fit` for R per generation
  - Open: launch-day task; needs live counters
  - _Requirements: 3.1_

- [x] 7. `docs/launch/` note on branching processes and the chain-letter study (PNAS 2008)
  - In `docs/launch/seeding-plan-day1.md`

- [x]* 8. (S) `/lab` page behind the `lab` flag
  - `apps/web/src/app/lab/page.tsx`, `apps/web/src/features/lab/` (`simulate()` in a Web Worker)
  - _Requirements: 1.1_
