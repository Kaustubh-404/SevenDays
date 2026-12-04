# Design Document: `summons`

## Overview

The summon rules are one pure reducer, `summonReducer` in `packages/haunt-core/src/summons.ts` (create, vote,
confirm, auto-confirm, cancel, add options, rise, expire, member removal), with `now` and ids injected. The
database applies the same rules: the `create_summon` and `cast_votes` RPCs, guard triggers, the
`status = 'confirmed'` iff `confirmed_option_id` check, the rise and expire step in the sweep, and
`summon_reconfirm` for member removal (spec decision #41). The `.ics` file is built on the client from the
confirmed option; there is no `.ics` endpoint.

Steering that applies: #[[file:.kiro/steering/tech.md]] (pure reducers, injected clock),
#[[file:.kiro/steering/database.md]] (RPCs, triggers, sweep), #[[file:.kiro/steering/api-and-contracts.md]]
(strict schemas, error codes).

## Architecture

```mermaid
stateDiagram-v2
  [*] --> open: create (1–5 bonded invitees, 2–4 future options)
  open --> open: vote / add_options / rise (rise_count ≤ 3) / member_removed
  open --> confirmed: every member yes on an option (earliest) / creator confirms
  open --> cancelled: creator cancels / only the creator is left
  open --> expired: 7 days after rise 3
```

- Rises fall at +7, +14 and +21 days with a `summon_new` whisper carrying `rise`; at +28 days the summon
  expires with no whisper.
- A vote upserts and auto-confirms in the same transaction (`cast_votes`). Confirmation, automatic or by the
  creator, sends `summon_confirmed` whispers to every member and a `summon_confirmed` bond event (+40) for each
  active bond among members. Each invitee's vote adds a `summon_vote` bond event (+10) on their bond with the
  creator.
- A block or an ended bond removes the pair from each other's open summons; a summon left with only its creator
  is cancelled, otherwise the earliest future all-yes option confirms now (spec decision #41).
- Cancelling sends members a `summon_new` whisper with payload `{ cancelled: true }`.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `summonReducer`, `autoConfirmOption`, `allOptionsPast`, `futureOptions` | `packages/haunt-core/src/summons.ts` | Summon lifecycle as a pure function |
| `formatOptionForViewer`, `handoffText` | `packages/haunt-core/src/summons.ts` | "Sat 7:30 pm your time · 9:00 am in Toronto"; WhatsApp hand-off text |
| `buildSummonIcs` | `packages/chain-core/src/ics.ts` | One VEVENT, DTSTART in UTC, the option's duration |
| `downloadSummonIcs` | `apps/web/src/lib/share/ics.ts` | Builds and downloads the `.ics` in the browser |
| Create, list | `apps/web/src/app/api/summons/route.ts` | Validate, `create_summon` RPC, `summon_new` whispers to invitees |
| Vote | `apps/web/src/app/api/summons/[id]/vote/route.ts` | `cast_votes` RPC; bond event; confirmation effects |
| Confirm, cancel, add options | `apps/web/src/app/api/summons/[id]/{confirm,cancel,options}/route.ts` | Creator only |
| Resolve | `apps/web/src/app/api/summons/resolve/route.ts` | `/s/[token]` → `{summonId}` for members, `404` otherwise (spec decision #15) |
| `oneSummon`, `onConfirmed` | `apps/web/src/lib/server/summons.ts` | Load a summon for a viewer; whispers and bond events on confirmation |
| DB | `supabase/migrations/0005_summons.sql`, `0007_triggers.sql`, `0010_extras.sql`, `0011_summon_reconfirm.sql` | Tables; `create_summon`, `cast_votes`, `trg_summon_votes_check`, `trg_summon_limits`, `sweep_run` step 4; `summons_prune_unbonded`, `summon_reconfirm` |
| Screens (B) | `apps/web/src/app/summons/page.tsx`, `apps/web/src/app/s/[token]/page.tsx`, `apps/web/src/features/summons/` | `SummonsPage`, `SummonComposer`, `SummonCard`, `VoteButtons`, `SummonLink` |

Contracts: `packages/contracts/src/summons.ts`.

## Data Models

From `supabase/migrations/0005_summons.sql`:

- `summons`: `id`, `creator_id`, `creator_tz`, `kind` (`call | meet | game_night | watch`), `title` (1–60),
  `status` (`open | confirmed | cancelled | expired`), `confirmed_option_id`, `token_hash` (unique; `/s/[token]`),
  `rise_count` (0–3), `next_rise_at` (creation + 7 days), `client_ref`, `is_demo`, `created_at`,
  `confirmed_at`, `cancelled_at`, `expired_at`. Check `(status = 'confirmed') = (confirmed_option_id is not null)`
  (P-SUMMON-a).
- `summon_members(summon_id, player_id, is_creator)`.
- `summon_options`: `id`, `summon_id`, `starts_at` (UTC), `duration_min` (15–600, column default 60). When an
  option has no duration the create route uses `SUMMON_DEFAULT_DURATION` for the kind (call 30, meet 120,
  game_night 60, watch 150). Options must start at least 30 minutes ahead (`SUMMON_MIN_LEAD_MS`).
- `summon_votes(option_id, voter_id, value, updated_at)`: `value` is `yes | maybe | no`.
- Guards: `trg_summon_votes_check` refuses non-member votes, votes on an expired or no-longer-open summon and
  votes on past options; `trg_summon_limits` refuses more than 4 options or 5 invitees; `create_summon` refuses
  fewer than 2 options.
- RLS (`supabase/migrations/0008_rls.sql`): every summon table is readable by members only (`is_summon_member`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier).*

### Property P-SUMMON-a: One valid confirmed option
*For any* `fc.commands` run, a confirmed summon has exactly one confirmed option, and it was a valid future
option at confirmation time.
**Validates: FR-SUMMON-005, FR-SUMMON-008** · `packages/haunt-core/src/summons.prop.test.ts`

### Property P-SUMMON-b: Auto-confirm on a common yes
*For any* `yes`/`maybe`/`no` votes, auto-confirm happens iff all members voted `yes` on a common option, and it
chooses the earliest such option.
**Validates: FR-SUMMON-003, FR-SUMMON-004** · `packages/haunt-core/src/summons.prop.test.ts`

### Property P-SUMMON-c: Three rises, then expiry
*For any* clock sequence, `rise_count ≤ 3`, and the status reaches `expired` only after rise 3 + 7 days.
**Validates: FR-SUMMON-007** · `packages/haunt-core/src/summons.prop.test.ts`

### Property P-SUMMON-d: Members are bonds
*For any* random bond graph, every member is an active bond of the creator at creation, and a block or an ended
bond removes the member.
**Validates: FR-SUMMON-001, FR-SAFE-004** · `packages/haunt-core/src/summons.prop.test.ts`

### Property P-SUMMON-e: Only members vote, only while open
*For any* random votes, votes come only from members, and cancelled and expired summons accept no votes.
**Validates: FR-SUMMON-003, FR-SUMMON-009** · `packages/haunt-core/src/summons.prop.test.ts`

### Property P-SUMMON-f: The `.ics` parses
*For any* options and time zones, the client-generated `.ics` for a confirmed summon parses as a VCALENDAR with
one VEVENT, DTSTART in UTC and the option's duration.
**Validates: FR-SUMMON-002, FR-SUMMON-006** · `packages/chain-core/src/ics.prop.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `not_bonded` | 403 | An invitee isn't an active, unblocked bond of the creator | "You can only do that with your bonds." |
| `invalid_request` | 422 | Title fails the text filter; invitee or option count out of range; an unknown option | "Something in that request wasn't right." |
| `option_past` | 422 | A vote or confirm on a past option; a new option less than 30 minutes ahead | "That time has already passed." |
| `forbidden` | 403 | A non-member votes; a non-creator confirms, cancels or adds options | "That isn't yours to change." |
| `already_confirmed` | 409 | A vote on a confirmed or cancelled summon; a confirm on a confirmed one | "This plan is already confirmed." |
| `summon_expired` | 410 | A vote on an expired summon; a confirm or new options on one that isn't open | "This plan went back to its grave." |
| `not_found` | 404 | `/api/summons/resolve` for an unknown token or a non-member (spec decision #15) | The link never grants membership |

When every option of an open summon is past, the creator is asked for new times on the next visit
(`POST /api/summons/[id]/options`); adding times notifies nobody.

## Testing Strategy

- **Properties** (P-SUMMON-a…e): fast-check against `summonReducer`, model-based with `fc.commands`; examples in
  `summons.test.ts`.
- **Properties** (P-SUMMON-f): `packages/chain-core/src/ics.prop.test.ts`, parsed with
  `packages/chain-core/src/testkit/ics-parse.ts`.
- **Integration** (P-SUMMON-a…c against the RPCs, triggers and sweep): `supabase/tests/arcade-summons.int.test.ts`
  against local Supabase (`pnpm db:start && pnpm db:reset`).
- **Contracts**: `supabase/tests/routes.contract.test.ts` covers `/api/summons` and `/api/summons/resolve`.
- **E2E**: E2E-15 (3 options, both vote `yes` on option 2 → auto-confirm, `.ics` downloads, WhatsApp prefill,
  past option → `option_past`) in `e2e/summons.spec.ts`.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
