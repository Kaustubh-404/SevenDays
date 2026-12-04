# Design Document: `candles`

## Overview

The candle maths live in `packages/haunt-core/src/candle.ts` as pure functions with `now` injected. Decay is lazy
on read: nothing ticks, and `bonds.stored_flame` plus `bonds.last_event_at` are the only stored state. Relights
are rows inserted into `bond_events`; the `trg_bond_event_relight` trigger applies the §12.7 relight table with
caps and idempotency, mirroring `applyBondEvent` exactly. The sweep sends the one band-entry whisper. The SQL
twins (`candle_flame`, `candle_state_of`) agree with `flameNow` and `candleState` within 1e-9 (ADR-007).

Steering that applies: #[[file:.kiro/steering/tech.md]] (pure functions, injected clock),
#[[file:.kiro/steering/database.md]] (triggers, sweep), #[[file:.kiro/steering/voice-and-copy.md]] (no shaming
copy, banned list), #[[file:.kiro/steering/ui-and-accessibility.md]] (never colour alone, screen-reader text).

## Architecture

```mermaid
flowchart LR
  E["Qualifying event: game, Polaroid tag, reaction, summon, Relight"] --> I["insert bond_events kind, source_id"]
  I --> T{"trg_bond_event_relight"}
  T -- "repeat source_id, cap reached or bond not active" --> Z["delta_applied = 0; decay not reset"]
  T -- "applied" --> U["stored_flame = min 100 of flame_now + delta; last_event_at = at"]
  U --> R["read: flameNow / candle_flame, candleState / candle_state_of"]
  S["sweep_run step 5, every 5 minutes"] --> W["candle_flickering whisper, once per Lit to Flickering entry"]
```

Flame at read time: `flame_now = max(0, min(100, stored − 5 × max(0, days − 2)))`, with continuous days. Bands:
Lit ≥ 70, Flickering ≥ 40, Embers ≥ 10, Ghosting < 10.

Relight table (§12.7; caps are per bond, per UTC day, across both members):

| Event | Delta | Daily cap |
|---|---|---|
| `formed` | sets 100 | none |
| `game_move` | +10 | 1 |
| `game_finished` | +25 | none |
| `polaroid_tag` | +15 | none |
| `reaction` | +5 | 3 |
| `summon_vote` | +10 | none |
| `summon_confirmed` | +40 | none |
| `relight` | +15 | 1 |

§12.7 is the source of truth for the table; the trigger and `candle.ts` change together.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `flameNow`, `candleState`, `displayFlame` | `packages/haunt-core/src/candle.ts` | Flame at `now`, band, `floor` for display |
| `RELIGHT_TABLE`, `applyBondEvent`, `replay`, `sourceIdFor` | `packages/haunt-core/src/candle.ts` | Relight rules, caps and idempotency; replay from formation |
| `bandEntryWhisper` | `packages/haunt-core/src/candle.ts` | Whether a `candle_flickering` whisper is due (6–30 day sweep window) |
| `candleCopy`, `candleAriaLabel`, `CANDLE_FORBIDDEN_WORDS` | `packages/haunt-core/src/candle.ts` | State lines, screen-reader text, words candle copy never uses |
| SQL twins | `supabase/migrations/0007_triggers.sql` | `candle_flame`, `candle_state_of`, `trg_bond_event_relight`, `sweep_run` step 5 |
| Relight route | `apps/web/src/app/api/bonds/[id]/relight/route.ts` | Inserts a `relight` event with source `<bond id>:<UTC date>`; returns `flame`, `candle`, `capped`, `delta`, `shareText` |
| Bond list | `apps/web/src/app/api/bonds/route.ts` | `flameNow` and `candleState` per bond |
| `bondEvent` | `apps/web/src/lib/server/social.ts` | Inserts a bond event; returns the delta applied |
| `CandleCard`, `BondActions` (B) | `apps/web/src/features/haunt/CandleCard.tsx` | State by icon, label and value; **Relight**; Ghosting view with **Send them a tape** |
| `CandleFlame` (B) | `apps/web/src/components/candle/CandleFlame.tsx` | The flame graphic |
| Copy | `packages/copy/src/strings.en.ts` (CP-CANDLE-01…06), `packages/copy/src/banned.ts` | Candle lines; banned list checked by G2 |

## Data Models

- `bonds` (`supabase/migrations/0003_haunt.sql`): `stored_flame` (numeric 0–100, continuous, default 100),
  `last_event_at`, `last_band_notified` (`candle_state`: `lit | flickering | embers | ghosting`).
- `bond_events`: `id`, `bond_id`, `actor_id`, `kind` (`bond_event_kind`), `source_id` (≤ 160, the idempotency
  key), `delta_applied` (0 when repeated, capped or the bond isn't active), `at`.
- A relight back into Lit resets `last_band_notified` to `lit`, so the next Lit → Flickering entry whispers again.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier).*

### Property P-CANDLE-a: Bounds
*For any* event log over 0–60 days, `0 ≤ flame_now ≤ 100`.
**Validates: FR-CANDLE-001** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-b: Monotone decay
*For any* clock sequence with no events, `flame_now(t2) ≤ flame_now(t1)` whenever `t2 ≥ t1`.
**Validates: FR-CANDLE-001** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-c: Grace, then −5 per day
*For any* clock sequence, `flame_now = stored_flame` while `now − last_event_at ≤ 2 days`; after that it falls by
5 per day, continuously.
**Validates: FR-CANDLE-001** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-d: Idempotent relights
*For any* duplicated event, applying the same `(kind, source_id)` twice equals applying it once.
**Validates: FR-CANDLE-003** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-e: Daily caps
*For any* bursty event log, within one UTC day per bond the applied `game_move` is ≤ 10, `reaction` ≤ 15 and
`relight` ≤ 15, and capped events don't reset decay.
**Validates: FR-CANDLE-003, FR-CANDLE-006** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-f: Symmetry
*For any* event log and two readers, both members' reads at the same `now` return the identical value and state.
**Validates: FR-CANDLE-002** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-g: A relight never lowers the flame
*For any* event log, applying a relight never lowers the flame.
**Validates: FR-CANDLE-003** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-h: One Flickering whisper per entry
*For any* event log that oscillates around 70, there is at most one `candle_flickering` whisper per member per
Lit → Flickering entry.
**Validates: FR-CANDLE-004** · `packages/haunt-core/src/candle.prop.test.ts`

### Property P-CANDLE-i: Replay reproduces the stored state
*For any* event log, replaying `bond_events` from formation reproduces the stored flame and `last_event_at` exactly.
**Validates: FR-CANDLE-001** · `packages/haunt-core/src/candle.prop.test.ts` (replay),
`supabase/tests/rls-sweep.int.test.ts` (the SQL twin agrees)

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `not_bonded` | 403 | **Relight** by someone who isn't a member, or on a bond that isn't `active` | "You can only do that with your bonds." |
| `rate_limited` | 429 | More than 30 relight calls an hour from one player | "Too much static. Try again in a bit." |

A second **Relight** on the same bond and UTC day is not an error: the route returns `capped: true` and
`delta: 0`, and the flame is unchanged. Candle copy never shames (FR-CANDLE-005): "life's been busy", never
"neglected", "dying" or "dead"; `CANDLE_FORBIDDEN_WORDS` and the G2 banned-list guard enforce it.

## Testing Strategy

- **Properties** (P-CANDLE-a…i): fast-check against `candle.ts`; examples in `candle.test.ts`.
- **Integration**: `supabase/tests/rls-sweep.int.test.ts` (SQL twin, band-entry whispers in the sweep:
  P-CANDLE-f, P-CANDLE-h, P-CANDLE-i) and `supabase/tests/ghost-haunt.int.test.ts` (trigger caps and
  idempotency, the relight route: P-CANDLE-d, P-CANDLE-e), against local Supabase
  (`pnpm db:start && pnpm db:reset`).
- **E2E**: E2E-10 (Coffin Drop win shows +25 on both sides, with `game-coffin-drop`; spec decision #49) and
  E2E-21 (`/haunt` loads offline with cached candles and the `OfflineBanner`, `e2e/offline.spec.ts`).
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
