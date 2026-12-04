# Design Document: `curse-chain-core`

## Overview

All curse rules live in one pure reducer in `packages/chain-core`. Route handlers validate the request with a
strict Zod schema, load the node, call the reducer, write the result with the service-role client, and then
perform the effects the reducer described. The same reducer runs in the client (optimistic UI) and in
`chain-sim`, so the rules can't drift.

Steering that applies: #[[file:.kiro/steering/tech.md]] (pure reducers, GET never mutates),
#[[file:.kiro/steering/privacy.md]] (the ghost's name never reaches the server).

## Architecture

```mermaid
stateDiagram-v2
  [*] --> received: T1 claim (pass) / T2 root / T3 demo
  received --> warmed: T4 warm (passes_used ≥ 1)
  warmed --> summoned: T6 summon
  summoned --> lifted: T8 reached_out
  received --> lapsed: T11 deadline
  warmed --> lapsed: T11 deadline
  summoned --> lapsed: T11 deadline
  rewound --> lapsed: T11 deadline
  lapsed --> rewound: T12 rewind (rewinds_used = 0)
  rewound --> lifted: T9 reached_out (warmed_at, summoned_at set)
  received --> broken: T13 break
  warmed --> broken: T13 break
  summoned --> broken: T13 break
  rewound --> broken: T13 break
  lifted --> lifted: T10 ghost_replied (≤ 30 days)
```

T5 and T7 (`warm` and `summon` while `rewound`) record progress without leaving `rewound`. Every other
(state, event) pair is T14: `illegal_transition`, state unchanged.

Request flow for a write:

```
client (lib/api.ts chokepoint) → POST /api/curse/<action> → Zod (strict) → load node
  → nodeReducer(node, event, { now, actor }) → write (service role) → perform effects → respond
```

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `nodeReducer` | `packages/chain-core/src/node.ts` | T4–T14 as a pure function; returns `{ ok, state, effects }` or `{ ok: false, code }` |
| `createNode` | `packages/chain-core/src/node.ts` | T1–T3 plus ghost joins (`claim`, `root`, `demo`, `ghost`) |
| `checkClaim`, `checkRoot`, `passWindow`, `recordPass` | `packages/chain-core/src/invite-rules.ts` | Claim refusals in a fixed order; root cooldown (24 h); pass windows |
| `applyOnce`, `dedupeKey` | `packages/chain-core/src/idempotency.ts` | `clientEventId` replay returns the stored result |
| `remainingMs`, `countdownParts` | `packages/chain-core/src/countdown.ts` | Countdown from server time plus the client's measured offset |
| `statsProjection` | `packages/chain-core/src/stats.ts` | What counts as real (shared with `impact-counters`) |
| Routes | `apps/web/src/app/api/curse/{claim,root,demo,pass,advance,rewind}/route.ts` | Validate, reduce, write, effect |
| `GET /api/me` | `apps/web/src/app/api/me/route.ts` | Active node and step for resume (spec decision #5) |
| Sweep | `apps/web/src/app/api/cron/sweep/route.ts` | Lapse, expire, rise; guarded by a lease row (spec decision #18) |
| `claim_invite` RPC | `supabase/migrations/0007_triggers.sql` | Atomic claim; one winner under concurrency |

Contracts: `packages/contracts/src/curse.ts`. Error codes are `ErrorCode` values returned unchanged by the API.

## Data Models

- `nodes`: `id`, `player_id`, `parent_id`, `path` (ltree), `depth`, `edge` (`root | pass | demo | ghost`),
  `state`, `passes_used` (0–3), `rewinds_used` (0–1), `cursed_at`, `warmed_at`, `summoned_at`,
  `reached_out_at`, `lifted_at`, `lapsed_at`, `broken_at`, `deadline_at`, `ghost_replied`, `is_demo`.
- Unique index `nodes_one_active_per_player` backs "one active curse per player" (`supabase/migrations/0002_curse.sql`).
- `events(player_id, client_event_id)` is unique; the stored `result` is replayed on a duplicate.
- **No name or phone column anywhere.** `players` has no name; the curser's name rides only in the `#f=` URL
  fragment (§15.3). Guard G1 fails a migration that adds one.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier).*

### Property P-CORE-a: One parent, depth + 1
*For any* sequence of claims and passes across 1–200 players, every non-root node has exactly one parent and
`depth = parent.depth + 1`; roots have depth 0.
**Validates: FR-CURSE-002, FR-CURSE-008** · `packages/chain-core/src/forest.prop.test.ts`

### Property P-CORE-b: The forest is acyclic
*For any* history, including claims attempted by ancestors, no node is its own ancestor and `path` matches the
parent chain.
**Validates: FR-CURSE-007** · `packages/chain-core/src/forest.prop.test.ts`

### Property P-CORE-c: Pass windows
*For any* event sequence (including invalid ones), `0 ≤ passes_used ≤ 3`; pass 1 only before `summoned`;
passes 2–3 only after `lifted`.
**Validates: FR-CURSE-009, FR-CURSE-010** · `packages/chain-core/src/node.prop.test.ts`

### Property P-CORE-d: One active curse per player
*For any* multi-player sequence, a player has at most one node in an active state.
**Validates: FR-CURSE-005** · `packages/chain-core/src/forest.prop.test.ts`

### Property P-CORE-e: Lift only through summon, once
*For any* `fc.commands` run with an injected clock, `lifted` is reachable only through `summoned` (or `rewound`
with `warmed_at` and `summoned_at` set), and no node is lifted twice.
**Validates: FR-CURSE-011, FR-CURSE-012** · `packages/chain-core/src/node.prop.test.ts`

### Property P-CORE-f: One rewind
*For any* clock jumps past deadlines, `rewinds_used ∈ {0,1}` and rewind succeeds only from `lapsed` with
`rewinds_used = 0`.
**Validates: FR-CURSE-015, FR-CURSE-016, FR-CURSE-017** · `packages/chain-core/src/node.prop.test.ts`

### Property P-CORE-g: Deadlines never move backwards
*For any* clock sequence with skew and jumps, `deadline_at` never moves backwards except by a successful rewind,
and the remaining time shown never increases otherwise.
**Validates: FR-CURSE-021, FR-TAPE-008** · `packages/chain-core/src/node.prop.test.ts`

### Property P-CORE-h: Idempotent events
*For any* duplicated event, applying the same `clientEventId` twice yields the same state as applying it once.
**Validates: FR-CURSE-020** · `packages/chain-core/src/idempotency.prop.test.ts`

### Property P-CORE-i: Illegal transitions are no-ops
*For every* (state, event) pair not in the table, the reducer returns `illegal_transition` and the state is
unchanged.
**Validates: FR-CURSE-009, FR-CURSE-010, FR-CURSE-018** · `packages/chain-core/src/node.prop.test.ts`

### Property P-CORE-j: One winner per invite
*For any* set of parallel claims on one invite, exactly one wins; the others get `409 already_claimed`; a
self-claim gets `422 self_claim`; a player with an active curse gets `already_cursed`.
**Validates: FR-CURSE-003, FR-CURSE-004, FR-CURSE-005, FR-CURSE-006** · `supabase/tests/curse-loop.int.test.ts`,
`supabase/tests/claimLimits.int.test.ts` (integration: needs the real `claim_invite` RPC)

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `already_claimed` | 409 | Invite claimed, or `claims ≥ max_claims` | "This tape already found its person" + Start your own tape |
| `self_claim` | 422 | The claimer created the invite | "You can't curse yourself. Send it to a friend." |
| `already_cursed` | 409 | The claimer has an active node; the invite stays `open` | "Finish your own tape first — then come back to this link." |
| `illegal_transition` | 422 | Ancestor claim, or any T14 pair | A fresh root is offered instead |
| `rate_limited` | 429 | A second root within 24 h | When the next tape is ready |
| `forbidden` | 403 | `actor` does not own the node | Shared error copy |

Nothing is ever sent to another person on lapse, break or a missed deadline (FR-CURSE-019). There is no
outbound channel to protect; reviewers check that none appears.

## Testing Strategy

- **Properties** (P-CORE-a…i): fast-check against the real reducer, model-based with `fc.commands` for the lifecycle.
- **Integration** (P-CORE-j, P-STATS-a): `supabase/tests/*.int.test.ts` against local Supabase (`pnpm db:start && pnpm db:reset`).
- **Contracts**: `supabase/tests/routes.contract.test.ts` checks every route against `packages/contracts`.
- **E2E**: E2E-01 (core loop), E2E-06 (claim errors), E2E-17 (day-7 lapse with an injected clock).
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
