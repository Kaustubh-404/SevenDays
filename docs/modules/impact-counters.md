# Module: `impact-counters`

| Field | Value |
|---|---|
| Owner | A |
| Priority | P0 |
| Depends on | 1 (`curse-chain-core`) |
| Branch | `mod/impact-counters` |
| Code | `packages/chain-core/src/statsProjection.ts`, `apps/web/src/app/api/stats/route.ts`, `apps/web/src/app/api/chain/route.ts`, `supabase/migrations/0002_curse.sql` (`stats`, `events`), `0007_triggers.sql` (`trg_*_stats`, `trg_stats_broadcast`), `0009_cron.sql` (`stats-reconcile`), `scripts/capture-evidence.ts`, `evidence/numbers/` |
| Spec | §5.6 (FR-SPREAD-001/004/007), §5.19 (FR-OPS-005), §6.5, §7.1, §7.4, §21.4, §21.5 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-SPREAD-001 | Anonymised projection of all nodes via `GET /api/chain` (§7.1 fields only) + live updates on `spread` | M | P0 |
| FR-SPREAD-004 | Counters exactly as §7.4; self-reported and verified replies shown separately | M | P0 |
| FR-SPREAD-007 | Demo nodes in a separate hollow, dotted demo reel, excluded from every counter | M | P0 |
| FR-OPS-005 | A script snapshots the public counters to `evidence/numbers/<timestamp>.json` | M | P1 |

## 2. Design summary

- `stats` is a single row maintained by triggers (`trg_nodes_stats`, `trg_invites_stats`, `trg_ghost_links_stats`, `trg_bonds_stats`, `trg_rooms_stats`); every trigger skips `is_demo` nodes and `is_bot` players.
- `statsProjection.ts` holds the same definitions in TypeScript, so P-STATS-a can recompute counters from raw rows and compare.
- `trg_stats_broadcast` sends `stats` on the public `spread` channel at most once per second (`stats.last_broadcast_at`, spec decision #17); `/api/stats` is CDN cached (`s-maxage=5`).
- `GET /api/chain` returns the compact columnar projection with 10-char base62 ids (`spreadId`, spec decision #9); demo nodes are only inside the demo reel.
- Hourly `stats-reconcile` (pg_cron) recomputes counters and logs drift.
- `scripts/capture-evidence.ts` (`pnpm stats:snapshot`) writes every §21.4 counter, the derived metrics, the timestamp and the Git SHA. README and launch materials quote only these files, labelled self-reported vs verified.
- Events: `events.meta` whitelist (FR-PRIV-005) and the event type list from spec decision #4.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-STATS-a | Every counter equals its §7.4 definition recomputed from raw rows; demo and bot rows never count | `supabase/tests/curse-loop.int.test.ts`, `packages/chain-core/src/stats.prop.test.ts` |
| P-STATS-b | Demo and bot nodes appear in `/api/chain` only inside the demo reel, even under concurrency | `packages/chain-core/src/stats.prop.test.ts` |
| P-STATS-c | Public counters never decrease (Haunt deletions excepted and logged) | `supabase/tests/statsMonotone.int.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-01 | Step 5 checks `/api/stats`: `cursed`, `reached_out`, `lifted` each +1 |
| E2E-24 | Realtime off → `/spread` polls and still shows counters (with `chain-map`) |

## 5. Tasks

- [x] 1.4 `stats` + `events` tables and counter triggers; demo/bot exclusion
- [x] 1.4 P-STATS-a integration green on the local DB (FR-SPREAD-004)
- [x] 1.5 `/api/stats` and `/api/chain` with caching and the columnar projection (FR-SPREAD-001)
- [x] 1.12 Demo reel separation in the projection; P-STATS-b green (FR-SPREAD-007)
- [x] Broadcast throttle on `spread` (decision #17)
- [x] `stats-reconcile` cron and drift log
- [x] P-STATS-c green; deletions logged (scope per docs/spec-decisions.md #57: `bonds` and `replies_self` are "right now" counters by §7.4)
- [x] `pnpm stats:snapshot` writes `evidence/numbers/<timestamp>.json` (FR-OPS-005)
- [ ] §18.5 item 8: spot-check `/api/stats` against the SQL recompute before each production deploy — open: release-time check; no production deploy yet

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #4: analytics event types and the public `POST /api/events` whitelist.
- Spec decision #9: columnar Spread payload with short ids.
- Spec decision #17: `stats.last_broadcast_at` throttle.
- Numbers are generated, never typed (§19.6).
