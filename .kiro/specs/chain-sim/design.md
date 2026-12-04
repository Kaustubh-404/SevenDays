# Design Document: `chain-sim`

## Overview

`packages/chain-sim` (`@sd/chain-sim`) is a seeded branching process that drives the real rules from
`packages/chain-core` (`createNode`, `checkClaim`, `recordPass`, `nodeReducer`) with an injected clock, so a simulated
chain can only do what the app allows: pass 1 before the ghost step, passes 2–3 only after a lift, invites that expire
after 7 days, lapses at the deadline. The core files are pure and browser-safe (no `node:` imports, no clock reads, no
`Math.random`; randomness comes from `Rng` seeded by `--rng-seed`). `cli.ts` is the only file that touches files, the
network or the process.

Simulated figures are inferences; they are labelled as such wherever they are quoted. The CLI help opens with "Output is
SIMULATED unless a command says it reads observed data."

Steering that applies: #[[file:.kiro/steering/tech.md]] (pure, deterministic packages),
#[[file:.kiro/steering/privacy.md]] (public aggregates and anonymous exports only),
#[[file:.kiro/steering/testing.md]] (the P-CORE invariants).

## Architecture

```mermaid
flowchart LR
  P["priors or --observed fit"] --> RUN["sim run / sim plan (sim.ts)"]
  STATS["GET /api/stats (public)"] --> FIT["sim fit (fit.ts)"]
  EXP["anonymous export (JSON lines)"] --> CHECK["sim check (check.ts)"]
  CORE["packages/chain-core: createNode, checkClaim, recordPass, nodeReducer, checkForest"]
  CORE --> RUN
  CORE --> CHECK
  RUN --> OUT1["percentiles, extinction, R, time series, ASCII trees, seed plan"]
  FIT --> OUT2["rates with 80% intervals, R"]
  CHECK --> OUT3["P-CORE-a…f violations with minimal slices"]
```

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `simulate`, `simulateRun`, `checkParams`, `theory`, `DEFAULT_PARAMS` | `packages/chain-sim/src/sim.ts` | The branching process over the real reducers; percentiles, extinction, R, the time series |
| `planSeeds` | `packages/chain-sim/src/sim.ts` | Searches the seed count that meets a target (cursed, reach-outs) by a time at a confidence level |
| `fitFromStats`, `wilson`, `paramsFromObserved`, `asStats` | `packages/chain-sim/src/fit.ts` | Rates with 80% intervals and R from `/api/stats` only |
| `parseEventLines`, `checkEvents` | `packages/chain-sim/src/check.ts` | Replays an anonymous export through `createNode`, `recordPass`, `nodeReducer`; runs `checkForest`; reports violations with the minimal event slice (other illegal transitions as P-CORE-i) |
| `renderRun`, `renderTree`, `renderPlan` | `packages/chain-sim/src/report.ts` | Text reports and the ASCII tree shapes |
| `Rng`, `mixSeed`, `lognormalCdf` | `packages/chain-sim/src/rng.ts` | Seeded randomness; log-normal claim delays |
| CLI | `packages/chain-sim/src/cli.ts` | `pnpm sim <run\|plan\|fit\|check>` with no extra dependencies, run with tsx |
| `checkForest` | `packages/chain-core/src/invariants.ts` | The static P-CORE-a…f checks, shared with the chain-core property tests |
| `/lab` (S) | `apps/web/src/app/lab/page.tsx`, `apps/web/src/features/lab/` | Curse Lab behind the `lab` flag; runs `simulate()` in a Web Worker (`sim.worker.ts`) |
| Launch notes | `docs/launch/seeding-plan-day1.md`, `docs/launch/day2-20.md` | The Day 1 simulated plan (with the branching-process note) and the reseed decision template |

The module doc names `simulate.ts` and `plan.ts`; both live in `sim.ts`. It says `sim plan` uses `--runs` 2000 by
default; `cli.ts` sets 1000 for `plan` (2000 is the `run` default).

## Data Models

- **`SimParams`** (`DEFAULT_PARAMS`): `seeds` 24, `openRate` 0.7, `passDist` `[0.5, 0.2, 0.2, 0.1]` (P(0…3 passes),
  capped at 3 per node, D2), `liftRate` 0.4, `replyRate` 0.4, `bondRate` 0.25, `delayMedianH` 6, `delayP90H` 18,
  `horizonH` 32, `runs` 2000, `rngSeed` 1.
- **Anonymous export** (`AnonEvent`, JSON lines): `at`, `type`, `node`, optional `player`, `parent`, `value`, `depth`.
  Types: `claimed`, `root_started`, `orphan_restart`, `demo_joined`, `ghost_joined`, `pass_created`, `warmed`,
  `summoned`, `reached_out`, `ghost_replied`, `lapsed`, `rewound`, `broken`. Ids are opaque aliases, never real ids or
  names.
- **Fit input**: the public `StatsDto` from `GET /api/stats` (`--stats-url`) or a saved copy (`--stats-file`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. These are the curse-chain-core properties; here
they hold for every simulated forest and are what `pnpm sim check` reports on a replayed export.*

### Property P-CORE-a: One parent, depth + 1
*For any* simulated forest or replayed export, every non-root node has exactly one parent and
`depth = parent.depth + 1`; roots have depth 0.
**Validates: FR-CURSE-002, FR-CURSE-008** · `packages/chain-sim/src/sim.test.ts`

### Property P-CORE-b: The forest is acyclic
*For any* simulated forest or replayed export, including claims by ancestors, no node is its own ancestor and `path`
is consistent with the parent chain.
**Validates: FR-CURSE-007** · `packages/chain-sim/src/sim.test.ts`

### Property P-CORE-c: Pass windows
*For any* simulated forest or replayed export, `0 ≤ passes_used ≤ 3`; pass 1 only before `summoned`; passes 2–3 only
after `lifted`.
**Validates: FR-CURSE-009, FR-CURSE-010** · `packages/chain-sim/src/sim.test.ts`

### Property P-CORE-d: One active curse per player
*For any* simulated forest or replayed export, a player has at most one node in an active state at any time.
**Validates: FR-CURSE-005** · `packages/chain-sim/src/sim.test.ts`

### Property P-CORE-e: Lift only through summon, once
*For any* simulated forest or replayed export, `lifted` is reachable only through `summoned` (or `rewound` with
`warmed_at` and `summoned_at` set), and no node is lifted twice.
**Validates: FR-CURSE-011, FR-CURSE-012** · `packages/chain-sim/src/sim.test.ts`

### Property P-CORE-f: One rewind
*For any* simulated forest or replayed export, `rewinds_used ∈ {0,1}` and rewind succeeds only from `lapsed` with
`rewinds_used = 0`.
**Validates: FR-CURSE-015, FR-CURSE-016, FR-CURSE-017** · `packages/chain-sim/src/sim.test.ts`

## Error Handling

| Case | Behaviour |
|---|---|
| A rate outside 0–1, `pass-dist` not four non-negative numbers, or summing more than 0.02 away from 1 | `RangeError` naming the flag |
| `pass-dist` sums to within 0.02 of 1 | Normalised, with the warning "pass-dist normalised to sum to 1" |
| A lift rate the pass windows make impossible | Raised to p2+p3 (or lowered to 1−p0) with a warning that says why |
| `sim fit` without `--stats-url` or `--stats-file` | "fit needs --stats-url <https://site/api/stats> or --stats-file <file>" |
| `/api/stats` unreachable | "could not read <url>: …" with the hint to save the JSON and use `--stats-file` |
| `sim check` without `--events` | "check needs --events <export.jsonl>" |
| An export line that is not JSON, lacks `at`/`type`/`node`, or has an unparseable time | Reported per line and skipped |
| `sim check` finds violations | Listed with their minimal slices; exit code 2 |

## Testing Strategy

- **Unit and properties**: `packages/chain-sim/src/sim.test.ts`: deterministic output for a fixed `--rng-seed`; R
  matches the branching-process maths; late claims expire through the real claim check; no node has two or more
  children unless it is lifted; impossible lift rates are raised; `plan` meets its target; `check` reports P-CORE-b and
  P-CORE-e with minimal slices and finds nothing in a clean history; `fit` returns 80% intervals.
- The header of `sim.test.ts` names P-CORE-b, c, e and f. P-CORE-a and P-CORE-d are checked by `checkForest` and
  exercised only by the clean-history case.
- **E2E**: none. `/lab` (S) gets a smoke test only if it ships.
- **Launch use**: `pnpm sim run` and `pnpm sim plan` with the priors → `docs/launch/seeding-plan-day1.md`;
  `pnpm sim fit` against production `/api/stats` and the reseed decisions → `docs/launch/day2-20.md`.
