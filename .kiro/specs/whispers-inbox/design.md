# Design Document: `whispers-inbox`

## Overview

Whispers are effects. Reducers in `packages/haunt-core` return `{ kind: "whisper", to, whisperKind }`, and the game
engine's `turn` and `finished` effects from `packages/games` become `your_turn` and `game_finished` whispers in
`performGameEffects` (`apps/web/src/lib/server/rooms.ts`). Route handlers insert them through `add_whisper` only after
the database write succeeds. Some whispers start in SQL: bond activation (`bond_formed`) and the sweep
(`curse_reminder`, `summon_new`, `candle_flickering`). Every insert is deduplicated by a unique index on the 4-tuple,
so a repeat is a no-op.

A row holds ids, a kind and whitelisted payload keys only (spec decision #7), never text; `packages/copy` renders the
words on the device. `trg_whispers_broadcast` sends `{id, kind}` on the private `user:<uuid>` topic, where RLS lets
only that player receive. There is no outbound channel at all: no email, SMS or push (ADR-010).

Steering that applies: #[[file:.kiro/steering/privacy.md]] (ids and kinds only, no free text),
#[[file:.kiro/steering/database.md]] (the dedupe index, payload check, RLS and the sweep),
#[[file:.kiro/steering/api-and-contracts.md]] (effects performed after the write; strict contracts).

## Architecture

```mermaid
flowchart LR
  RD["haunt-core whisper effects, games turn/finished effects"] --> RH["route handler, after the write: whisper()"]
  RH --> AW["add_whisper() — on conflict do nothing"]
  SQL["trg_bonds_activate_auto_accept, sweep_run()"] --> AW
  AW --> WT[("whispers")]
  WT --> TB["trg_whispers_broadcast"] --> U[["private user topic: whisper_new"]]
  U --> HH["The Haunt refreshes GET /api/whispers"]
  SW["sweep_run(): delete after 30 days"] --> WT
```

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `whisperDedupe`, `dedupeKey`, `dedupeBucketOf`, `subjectIdOf` | `packages/haunt-core/src/whispers.ts` | The 4-tuple key and the per-kind bucket from §8.7 |
| `deepLink` | `packages/haunt-core/src/whispers.ts` | The §8.7 deep link for each kind |
| `unreadBadge` | `packages/haunt-core/src/whispers.ts` | The unread count on the Haunt tab, capped at "9+" |
| Whisper effect | `packages/contracts/src/effects.ts` | `{ kind: "whisper", to, whisperKind, refId?, payload? }` |
| Contracts | `packages/contracts/src/haunt.ts`, `enums.ts`, `realtime.ts` | `WhisperPayload` (strict), `WhisperItem`, `WhisperListResponse`, `WhisperReadRequest`, `WhisperKind`, `WhisperNewMsg` |
| `whisper()` | `apps/web/src/lib/server/social.ts` | Calls the `add_whisper` RPC (ids and kind only) |
| `performGameEffects` | `apps/web/src/lib/server/rooms.ts` | Turns game `turn` and `finished` effects into `your_turn` and `game_finished` whispers |
| `GET /api/whispers` | `apps/web/src/app/api/whispers/route.ts` | The inbox, newest first, 30 per page with a cursor; hides whispers from blocked actors; returns the unread count |
| `POST /api/whispers/read` | `apps/web/src/app/api/whispers/read/route.ts` | Marks `{ ids }` or `{ all: true }` read; returns the unread count |
| `add_whisper`, `trg_whispers_broadcast`, `sweep_run` | `supabase/migrations/0007_triggers.sql` | Deduplicated insert; broadcast on `user:<uuid>`; reminders, rises, band entries and the 30-day purge |
| `whispers` table | `supabase/migrations/0003_haunt.sql` | Rows, payload check, dedupe and recipient indexes |
| RLS | `supabase/migrations/0008_rls.sql` | `whispers_own` (select own rows); `rt_receive_user` (only that user receives on `user:<uuid>`) |
| `WhisperList` | `apps/web/src/features/haunt/WhisperList.tsx` | Renders text from `packages/copy`; each row deep-links via `deepLink` |
| Haunt home | `apps/web/src/features/haunt/HauntHome.tsx` | The inbox and the "needs you" section; refreshes on `whisper_new` |
| Bell and badge | `apps/web/src/components/shell/AppChrome.tsx` | The whispers bell and the unread badge on the Haunt tab (count from `GET /api/me`) |

The module doc names `WhisperBell`, `NeedsYouCard` and `apps/web/src/features/haunt/whisperLinks.ts`. None exists as a
file: the bell and badge are in `AppChrome.tsx`, "needs you" is a section of `HauntHome.tsx`, and deep links come
from `deepLink` in `packages/haunt-core/src/whispers.ts`. The module doc also places the components under
`apps/web/src/components/haunt/`; `WhisperList` is in `apps/web/src/features/haunt/`.

## Data Models

- `whispers` (`0003_haunt.sql`): `id`, `recipient_id`, `kind` (`whisper_kind`), `actor_id`, `ref_id` (bond, room,
  Polaroid, summon or node), `payload`, `dedupe_bucket` (≤ 120 chars), `created_at`, `read_at`.
- `payload` keys are limited to `game_kind`, `rise`, `flame`, `round`, `cancelled`, `lapsed`, `day`, `count`,
  `response` by a DB check and by the strict Zod `WhisperPayload` (spec decision #7).
- Unique index `whispers_dedupe_uidx` on `(recipient_id, kind, coalesce(ref_id, zero uuid), dedupe_bucket)` backs
  FR-WHISPER-002.
- Dedupe buckets per kind (§8.7): `your_turn` by room version, `reaction` by UTC hour, `summon_new` by rise number,
  `candle_flickering` by band-entry count, `curse_reminder` by day; the other kinds fire at most once per subject.
- Kinds: `bond_request`, `bond_formed`, `your_turn`, `game_finished`, `polaroid_tagged`, `reaction`, `summon_new`,
  `summon_confirmed`, `candle_flickering`, `curse_reminder`, `ghost_lit`.

## Correctness Properties

*A property is a statement that must hold for every valid execution. P-BOND-g is a fast-check test (200 cases in the
fast tier, 20,000 in the nightly deep tier).*

### Property P-BOND-g: Whispers reach only their recipient, once
*For any* random events over random social graphs, a whisper is delivered only to its recipient, for an event the
recipient may see, and is deduplicated by `(recipient, kind, subject_id, dedupe_bucket)`.
**Validates: FR-WHISPER-001, FR-WHISPER-002** · `packages/haunt-core/src/whispers.prop.test.ts`

## Error Handling

| Case | Behaviour |
|---|---|
| A player without a Haunt calls `/api/whispers` | `403 handle_required` ("Claim a Haunt first.") |
| More than 240 inbox reads or 120 mark-read calls an hour per player | `429 rate_limited` |
| The same whisper twice | `add_whisper` inserts nothing (`on conflict do nothing`) and returns null |
| A payload key outside the whitelist | Rejected by `WhisperPayload` and by the DB check |
| A whisper whose actor is blocked either way | Left out of `GET /api/whispers` |
| A whisper missing the data for its deep link | Links to `/haunt` |

Nothing is ever sent outside the app. There is no email, SMS or push sender to protect; reviewers check that none
appears (FR-WHISPER-006, ADR-010).

## Testing Strategy

- **Property**: P-BOND-g in `packages/haunt-core/src/whispers.prop.test.ts`.
- **Unit**: `packages/haunt-core/src/whispers.test.ts` (dedupe keys, deep links, the unread badge).
- **Integration**: `supabase/tests/rls-sweep.int.test.ts` reads `GET /api/whispers` after the sweep (one band-entry
  whisper per member per entry, P-CANDLE-h).
- **E2E**: E2E-10 (a `game_finished` whisper after a Coffin Drop win) in `e2e/arcade.spec.ts`; E2E-08 (`bond_formed`
  whispers after a ghost-link join, with `haunt-profiles-bonds`) in `e2e/ghost-link.spec.ts`.
- `docs/TRACE.md` lists no automated test for FR-WHISPER-004 (the purge in `sweep_run`) or FR-WHISPER-006 (checked by
  review).
