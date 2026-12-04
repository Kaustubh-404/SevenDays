# Module: `chain-sim`

| Field | Value |
|---|---|
| Owner | C |
| Priority | P1 (built on the first night) |
| Depends on | 1 (`curse-chain-core`) |
| Branch | `mod/chain-sim` |
| Code | `packages/chain-sim/src/` (`index.ts`, `simulate.ts`, `plan.ts`, `fit.ts`, `check.ts`, `cli.ts`), `apps/web/src/app/lab/page.tsx` (S), `docs/launch/` |
| Spec | §19.4, §21.1, §21.3 |

## 1. Requirements

No `FR-` rows in §5: `chain-sim` is an internal planning and checking tool. Its requirements come from §19.4:

| Command | Must do |
|---|---|
| `pnpm sim run` | Simulate N seeds with open / pass / lift / reply / bond rates and delays over a horizon; report percentiles, extinction probability, mean offspring R, a time series and 3 ASCII tree shapes |
| `pnpm sim plan` | Seeds needed for a target (cursed, reach-outs) by a time with a confidence level; uses fitted rates with `--observed` |
| `pnpm sim fit` | Rates with 80% intervals and R from the public `/api/stats` only |
| `pnpm sim check` | Replay an anonymous event export through `chain-core` and report P-CORE-a…f violations with minimal slices |

It imports `packages/chain-core`, so the simulation can never drift from the real rules. It reads only public aggregates or anonymous exports; it never touches personal data.

## 2. Design summary

- `simulate.ts`: a seeded branching process (no `Math.random`; RNG from `--rng-seed`) that drives the real `nodeReducer` and `inviteRules` with an injected clock.
- Pass distribution `--pass-dist p0,p1,p2,p3` caps at 3 passes per node (D2).
- `plan.ts`: searches the seed count that meets the target at the given confidence across `--runs` (default 2000).
- `fit.ts`: reads `GET /api/stats` (`--stats-url`), estimates rates with 80% intervals and R.
- `check.ts`: replays `--events file`; reuses the P-CORE invariant checkers exported from `packages/chain-core`.
- `cli.ts`: argument parsing with no extra dependencies; run with `pnpm sim …` (tsx).
- `/lab` (S) wraps `simulate` in the browser behind the `lab` flag.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-CORE-a…f | Reused by `pnpm sim check` and by simulated runs (every simulated forest satisfies them) | `packages/chain-sim/src/sim.test.ts` |

Unit tests: deterministic output for a fixed `--rng-seed` (`packages/chain-sim/src/sim.test.ts`).

## 4. E2E scenarios

None. `/lab` (S) gets a smoke test only if it ships.

## 5. Tasks

- [x] 1.13 Package + CLI (`run`, `plan`) importing `chain-core`
- [ ] 1.13 Run `sim run` + `sim plan` with priors (open 0.7, pass 0.5, 1.8 passes); save to `docs/launch/seeding-plan-day1.md`; confirm the seed count — open: run and plan outputs are saved; the team's seed-count decision line is still blank
- [ ] `sim fit` against `/api/stats` (first check at 12:00 on seeding day) — open: needs live production /api/stats on seeding day
- [ ] §21.3 reseed decisions at 15:00 and 20:00 → `docs/launch/day2-20.md` — open: launch-day task; docs/launch/day2-20.md is an unfilled template
- [ ] `sim check` on an anonymous staging export — open: needs a staging export (`sim check` exists)
- [ ] Launch-day `sim fit` for R per generation — open: launch-day task; needs live counters
- [x] `docs/launch/` note on branching processes and the chain-letter study (PNAS 2008)
- [x] (S) `/lab` page behind the `lab` flag

## 6. Notes, decisions and `fix-<slug>` entries

- Simulated figures are inferences; label them as such wherever they are quoted.
