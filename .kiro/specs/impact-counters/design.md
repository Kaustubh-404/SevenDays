# Design Document: `impact-counters`

## Overview

The counters live in the database. Statement-level triggers keep one `stats` row current on every write to `nodes`,
`invites`, `ghost_links`, `bonds` and `rooms`, and every definition skips `is_demo` rows and `is_bot` players. The same
§7.4 definitions exist in TypeScript (`statsProjection`), so property tests can recompute the counters from raw rows and
compare. An hourly `stats-reconcile` job recomputes everything and logs any drift, as a guard against trigger bugs.

The Spread reads two public routes: `GET /api/stats` (CDN-cached 5 s) and `GET /api/chain`, a columnar projection with
10-char base62 ids (spec decision #9). Demo and bot nodes carry `demo = 1`, so clients draw them only in the demo reel.
Changes arrive live on the public `spread` channel; `stats` broadcasts are throttled to one per second (spec decision #17).

Steering that applies: #[[file:.kiro/steering/database.md]] (triggers, cron, the single-row counter table),
#[[file:.kiro/steering/privacy.md]] (the projection carries no player ids, names, tokens, deadlines or cities),
#[[file:.kiro/steering/api-and-contracts.md]] (public routes, caching, strict contracts).

## Architecture

```mermaid
flowchart LR
  W["writes: nodes, invites, ghost_links, bonds, rooms"] --> T["trg_*_stats (per statement)"]
  T --> S[("stats row, id = 1")]
  S --> B["trg_stats_broadcast (at most 1/s)"]
  B --> SP[["spread channel"]]
  W --> NB["trg_nodes_broadcast: node_added / node_updated"] --> SP
  S --> GS["GET /api/stats (s-maxage=5)"]
  N[("nodes")] --> GC["GET /api/chain (columnar, spreadId)"]
  RC["stats-reconcile (hourly pg_cron)"] --> RS["recompute_stats()"] --> S
  RS --> DL[("stats_drift_log")]
  S --> CE["pnpm stats:snapshot"] --> EV["evidence/numbers/*.json"]
```

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `statsProjection`, `statsDiff` | `packages/chain-core/src/stats.ts` | The §7.4 definitions in TypeScript, with the demo and bot exclusions; the difference between two snapshots |
| `spreadId`, `toSpreadNode`, `toColumns` | `packages/chain-core/src/spread.ts` | The §7.1 projection of one node; 10-char base62 ids; `demo = 1` for demo nodes and bot-owned nodes |
| `GET /api/stats` | `apps/web/src/app/api/stats/route.ts` | Public; reads the `stats` row; `public, s-maxage=5, stale-while-revalidate=30`; 120/min per IP |
| `GET /api/chain` | `apps/web/src/app/api/chain/route.ts` | Public; the columnar projection; `since` returns only rows changed after it; cursor paging; the same 5 s cache; 120/min per IP |
| `POST /api/events` | `apps/web/src/app/api/events/route.ts` | Public, rate-limited; accepts only `tape_opened`, `bot_game`, `demo_complete` (spec decision #4) |
| Counter triggers | `supabase/migrations/0007_triggers.sql` | `trg_nodes_stats`, `trg_invites_stats`, `trg_ghost_links_stats`, `trg_bonds_stats`, `trg_rooms_stats`, `recompute_stats()`, `trg_stats_broadcast`, `spread_id(uuid)`, `trg_nodes_broadcast` |
| `stats-reconcile` | `supabase/migrations/0009_cron.sql` | `cron_stats_reconcile()` at `7 * * * *`; inserts into `stats_drift_log` when `recompute_stats()` reports drift |
| Snapshot script | `scripts/capture-evidence.ts` (`pnpm stats:snapshot`) | Writes `evidence/numbers/<timestamp>.json`: every §21.4 counter, the derived metrics, the timestamp and the Git SHA |

Contracts: `StatsDto`, `SpreadNode`, `ChainQuery`, `ChainResponse` in `packages/contracts/src/curse.ts`;
`NodeAddedMsg`, `NodeUpdatedMsg`, `StatsMsg` and `statsFromRow` in `packages/contracts/src/realtime.ts`. The module doc
names `statsProjection.ts`; the function lives in `stats.ts`.

## Data Models

- `stats` (`supabase/migrations/0002_curse.sql`): one row (`id = 1`) with `cursed`, `passed`, `reached_out`,
  `verified`, `replies_self`, `replies_verified`, `ghosts_joined`, `lifted`, `max_depth`, `bonds`, `games_finished`,
  `cities`, `updated_at` and `last_broadcast_at` (the broadcast throttle). `StatsDto` adds
  `replies = repliesSelf + repliesVerified`; a node counts once, as verified if the ghost answered, otherwise as
  self-reported.
- `events` (`0002_curse.sql`): `id`, `type`, `node_id`, `player_id`, `client_event_id`, `result`, `at`, `meta`,
  `is_demo`. A check constraint whitelists `meta` keys to `channel`, `lang`, `game_kind`, `step`, `found`
  (FR-PRIV-005). Event types are the §12.1 list plus the additions in spec decision #4.
- `stats_drift_log` (`0009_cron.sql`): `id`, `at`, `diff`.
- `GET /api/chain` response: `cols` with index-aligned `id`, `p`, `d`, `s`, `e`, `t`, `lt`, `rp`, `v`, `demo`, plus
  `nextSince`, `nextCursor`, `serverTime`. It never carries a city: city bubbles are a separate aggregate
  (`GET /api/cities`, spec decision #56, owned by `chain-map`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. The pure halves are fast-check tests (200 cases in
the fast tier, 20,000 in the nightly deep tier); the database halves run as integration tests against local Supabase.*

### Property P-STATS-a: Counters equal their definitions
*For any* random history, every counter equals its §7.4 definition recomputed from raw rows, and demo and bot nodes
never contribute.
**Validates: FR-SPREAD-004** · `packages/chain-core/src/stats.prop.test.ts`, `supabase/tests/curse-loop.int.test.ts`

### Property P-STATS-b: Demo stays in the demo reel
*For any* history mixing demo and real activity, including concurrent activity, demo and bot nodes appear in
`/api/chain` only inside the demo reel.
**Validates: FR-SPREAD-007, FR-DEMO-002** · `packages/chain-core/src/stats.prop.test.ts`

### Property P-STATS-c: Public counters never decrease
*For any* random history, the public counters are non-decreasing over time; deletions via `DELETE /api/profile` are
excepted and logged.
**Validates: FR-SPREAD-004, FR-PRIV-009** · `supabase/tests/statsMonotone.int.test.ts`

Scope (spec decision #57): `bonds` and `replies_self` are "right now" counters under §7.4, so ending or blocking a bond,
a verified reply superseding a self-report, or a "yes" taken back may lower them. Every cumulative counter is covered;
a Haunt deletion's share of `bonds`, `gamesFinished` and `cities` is logged as `haunt_deleted`.

## Error Handling

| Case | Behaviour |
|---|---|
| Over 120 requests a minute per IP on `/api/stats` or `/api/chain` | `429 rate_limited` |
| The `stats` row can't be read | `500 internal` |
| A trigger miscounts | The hourly `stats-reconcile` recomputes from raw rows and writes the diff to `stats_drift_log` |
| Realtime is down | Clients poll; `/api/stats` is CDN-cached for 5 s so polling stays cheap (spec decision #17) |

Numbers quoted in the README or launch materials come only from `evidence/numbers/` files, labelled self-reported or
verified (§19.6).

## Testing Strategy

- **Properties**: P-STATS-a and P-STATS-b (pure halves) in `packages/chain-core/src/stats.prop.test.ts`; unit tests in
  `stats.test.ts` and `spread.test.ts`.
- **Integration**: P-STATS-a in `supabase/tests/curse-loop.int.test.ts`; P-STATS-c in
  `supabase/tests/statsMonotone.int.test.ts` (`pnpm db:start && pnpm db:reset`).
- **E2E**: E2E-01 step 5 (`cursed`, `reached_out`, `lifted` each +1 on `/api/stats`); E2E-24 (Realtime off, `/spread`
  polls and still shows counters; with `chain-map`).
- **Release check**: before each production deploy, spot-check `/api/stats` against the SQL recompute (§18.5 item 8).
