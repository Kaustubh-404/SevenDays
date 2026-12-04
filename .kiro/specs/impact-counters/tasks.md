# Implementation Plan: `impact-counters`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/impact-counters.md]] §5.

- [x] 1. Counter storage
  - [x] 1.1 `stats` and `events` tables and the counter triggers, with the demo and bot exclusion
    - `stats`, `events` in `supabase/migrations/0002_curse.sql`; `trg_*_stats` and `recompute_stats()` in `0007_triggers.sql`
    - _Requirements: FR-SPREAD-004, FR-SPREAD-007_
  - [x] 1.2 P-STATS-a integration green on the local DB
    - **Property P-STATS-a** in `supabase/tests/curse-loop.int.test.ts`, `packages/chain-core/src/stats.prop.test.ts`
    - _Requirements: FR-SPREAD-004_

- [x] 2. Public routes
  - [x] 2.1 `/api/stats` and `/api/chain` with caching and the columnar projection
    - `spreadId`, `toSpreadNode`, `toColumns` in `packages/chain-core/src/spread.ts`; short ids per spec decision #9
    - _Requirements: FR-SPREAD-001_
  - [x] 2.2 Demo reel separation in the projection; P-STATS-b green
    - **Property P-STATS-b** in `packages/chain-core/src/stats.prop.test.ts`
    - _Requirements: FR-SPREAD-007_

- [x] 3. Live updates and reconciliation
  - [x] 3.1 Broadcast throttle on `spread` (spec decision #17)
    - `stats.last_broadcast_at`; `trg_stats_broadcast` skips broadcasts within 1 s
    - _Requirements: FR-SPREAD-001_
  - [x] 3.2 `stats-reconcile` cron and drift log
    - `cron_stats_reconcile()` and `stats_drift_log` in `supabase/migrations/0009_cron.sql`

- [x] 4. P-STATS-c green; deletions logged
  - Scope per `docs/spec-decisions.md` #57: `bonds` and `replies_self` are "right now" counters by §7.4
  - **Property P-STATS-c** in `supabase/tests/statsMonotone.int.test.ts`
  - _Requirements: FR-SPREAD-004_

- [x] 5. `pnpm stats:snapshot` writes `evidence/numbers/<timestamp>.json`
  - `scripts/capture-evidence.ts`
  - _Requirements: FR-OPS-005_

- [ ] 6. §18.5 item 8: spot-check `/api/stats` against the SQL recompute before each production deploy
  - Open: release-time check; no production deploy yet
  - _Requirements: FR-SPREAD-004_
