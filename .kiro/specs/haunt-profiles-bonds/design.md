# Design Document: `haunt-profiles-bonds`

## Overview

The bond rules live in one pure reducer, `bondReducer` in `packages/haunt-core/src/bonds.ts`, with the handle,
profanity and search rules beside it; `now` and ids are injected. The routes and the database apply the same
rules: constraints, triggers and RLS hold the invariants even for writes that never pass through the reducer.
Routes validate with strict Zod contracts (`packages/contracts/src/haunt.ts`), check limits, write with the
service-role client and send whispers. Everything social is bonds-only, and search is exact-handle only (ADR-006).

Steering that applies: #[[file:.kiro/steering/privacy.md]] (bonds-only visibility, no listing or discovery),
#[[file:.kiro/steering/database.md]] (RLS helpers, triggers), #[[file:.kiro/steering/api-and-contracts.md]]
(strict schemas, error codes).

## Architecture

One `bonds` row per unordered pair moves through these states:

```mermaid
stateDiagram-v2
  [*] --> pending: request (handle_request, chain_pass)
  [*] --> pending: ghost_link_join, sender has no Haunt (auto_accept)
  [*] --> active: ghost_link_join, both have Haunts / invite_claim
  pending --> active: respond accept / activate_auto_accept
  pending --> ended: respond decline / expire (30 days)
  pending --> ended: end / block
  active --> ended: end / block
  ended --> pending: request (not within 7 days of a decline)
  ended --> active: invite_claim / ghost_link_join, both have Haunts
```

- `active` needs consent from both sides: an explicit accept, an `auto_accept` activation, or an origin in
  `BOTH_SIDES_CONSENT_ORIGINS` (`ghost_link`, `haunt_invite`).
- Activation sets the flame to 100, whispers `bond_formed` to both and logs a `formed` bond event. A request
  whispers `bond_request` to the addressee only. A decline, an end and a block notify nobody.
- A re-request within 7 days of a decline is an `ok` no-op in the reducer; the route answers `429 rate_limited`
  (spec decision #43).
- Refused (state, event) pairs return an error code and leave the row unchanged.

Block cascade (silent, §8.10):

```
POST /api/blocks → insert blocks(blocker, blocked) → trg_blocks_cascade
  → end the bond (ended_reason='blocked') → summons_prune_unbonded (leave each other's open summons)
  → abandon shared rooms
```

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `bondReducer`, `pairKey`, `checkLimits`, `sortBondsForList` | `packages/haunt-core/src/bonds.ts` | Bond lifecycle as a pure function; 150 / 50 caps; list order |
| `validateHandleForClaim`, `canChangeHandle`, `isHandleHeld` | `packages/haunt-core/src/handles.ts` | Handle shape, reserved list and profanity; one `handle_invalid` code for all three |
| `checkTextAllowed`, `profanityMatch` | `packages/haunt-core/src/profanity.ts`, `profanity-lists.ts` | English, Hindi and Hinglish filter for handles, names and epitaphs |
| `normaliseSearch`, `searchVisible` | `packages/haunt-core/src/search.ts` | Exact normalised match; "not found", "blocked" and "hidden" look the same |
| `RESERVED_HANDLES`, `isReservedHandle` | `packages/contracts/src/reserved-handles.ts` | Staff and brand handles (FR-SAFE-008) |
| Claim, availability | `apps/web/src/app/api/haunt/{claim,available}/route.ts` | Create the profile; live handle check (spec decision #6) |
| Profile | `apps/web/src/app/api/profile/route.ts`, `apps/web/src/app/api/profile/[handle]/route.ts` | `PATCH` edit, `DELETE` Delete my Haunt; `GET` full profile, minimal card or `404` |
| Bonds | `apps/web/src/app/api/bonds/route.ts`, `apps/web/src/app/api/bonds/{request,respond,end,invite,invite/claim}/route.ts` | List with candles and `chain_pass` suggestions; request, respond, end; Haunt me links |
| Search | `apps/web/src/app/api/search/route.ts` | 5/min, 30/h; identical padded `404` for missing, blocked or hidden |
| Blocks, reports | `apps/web/src/app/api/blocks/route.ts`, `apps/web/src/app/api/reports/route.ts` | Block or unblock by handle; one report per reporter per target |
| Ghost-link Join | `apps/web/src/app/api/ghost-link/verify/route.ts` | `ghost_link` bond, `active` or `pending` with `auto_accept` (FR-BOND-006/007) |
| Server helpers | `apps/web/src/lib/server/social.ts`, `apps/web/src/lib/server/people.ts` | `upsertBond`, `activateBond`, `bondCounts`, `isBlockedEither`, `whisper`; `profileByHandle`, `minimalCard` |
| DB functions | `supabase/migrations/0007_triggers.sql`, `0010_extras.sql`, `0011_summon_reconfirm.sql` | `are_bonded`, `is_blocked_either`, `trg_bonds_activate_auto_accept`, `trg_blocks_cascade`, `trg_reports_thresholds`, `delete_haunt`, `summons_prune_unbonded` |
| Screens (B) | `apps/web/src/app/haunt/claim/`, `apps/web/src/app/u/[handle]/`, `apps/web/src/app/haunt/search/`, `apps/web/src/app/h/[token]/`, `apps/web/src/app/settings/` | `ClaimFlow`, `HandleField`, `ProfileView`, `MinimalCard`, `HandleSearch`, `HauntInvite`, `InviteCard`, `SettingsView` in `apps/web/src/features/haunt/`; `CostumePicker` in `apps/web/src/components/costumes/` |

Contracts: `packages/contracts/src/haunt.ts`. Error codes are `ErrorCode` values from
`packages/contracts/src/errors.ts`.

## Data Models

From `supabase/migrations/0003_haunt.sql`:

- `profiles`: `player_id`, `handle` (citext, unique; DDL check `^[a-z][a-z0-9_.]{2,19}$`, no `..`, no trailing
  `.`), `previous_handle` (held 30 days), `handle_changed_at`, `display_name` (2–30), `epitaph` (≤ 80, spec
  decision #16), `avatar_kind` (`costume | photo`), `costume_id` (12 DDL presets, spec decision #1),
  `avatar_path`, `tz`, `show_city`, `search_hidden_at` (set at 3 distinct profile reports), `claimed_at`, `is_demo`.
- `bonds`: `id`, `player_lo`, `player_hi` (`player_lo < player_hi`, unique pair), `requested_by`, `status`
  (`pending | active | ended`), `origin` (`chain_pass | ghost_link | haunt_invite | handle_request`),
  `auto_accept`, `stored_flame`, `last_event_at`, `last_band_notified`, `formed_at`, `ended_at`, `ended_by`,
  `ended_reason` (`ended | blocked | declined | expired`), `is_demo`, `created_at`. The candle columns belong
  to `candles`.
- `bond_events`: the relight log (see `candles`).
- `bond_invites`: `token_hash` (unique), `from_player_id`, `status`, `claimed_by`, `client_ref`, `expires_at`.
- `blocks(blocker_id, blocked_id)`: primary key on the pair; no self-block.
- `reports`: `reporter_id`, `target_type` (`profile | polaroid | room | summon | node`), `target_id`, `reason`
  (`report_reason`: `harassment | unwanted_contact | inappropriate_photo | impersonation | other`), `note`
  (≤ 280, team only), `status`; unique per (reporter, target). View `open_reports` counts distinct reporters.
- `whispers`: recipient, kind, actor, ref, whitelisted `payload` (spec decision #7), unique dedupe index.

RLS (`supabase/migrations/0008_rls.sql`): `profiles_visible` lets the owner, or an active and unblocked bond,
read a profile; minimal cards are served only by `GET /api/profile/[handle]` and `GET /api/search`. `bonds`,
`blocks` and `whispers` are readable only by their own members, blocker or recipient.

Delete my Haunt: `delete_haunt(p_player, p_tombstone)` runs in one transaction; it breaks any running curse,
re-points the player's nodes to the tombstone player, deletes shared rooms and then the player (everything else
cascades), and returns the storage paths that `DELETE /api/profile` removes.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier); P-BOND-e also runs against the real RLS.*

### Property P-BOND-a: One row per pair
*For any* random sequence of requests, responses and ends, there is at most one bond row per unordered pair of
players.
**Validates: FR-BOND-001** · `packages/haunt-core/src/bonds.prop.test.ts`

### Property P-BOND-b: Active needs both sides
*For any* such sequence, including ghost-link and Haunt me link origins, a bond is `active` only with consent
from both sides: an explicit accept, or an origin whose consent model counts as both.
**Validates: FR-BOND-003, FR-BOND-006, FR-BOND-008** · `packages/haunt-core/src/bonds.prop.test.ts`

### Property P-BOND-c: A block leaves no live bond
*For any* sequence with blocks, a block always results in no `active` or `pending` bond between the pair.
**Validates: FR-SAFE-004** · `packages/haunt-core/src/bonds.prop.test.ts`

### Property P-BOND-d: At most 150 active bonds
*For any* bulk sequence, every player's active bond count is ≤ 150.
**Validates: FR-BOND-009** · `packages/haunt-core/src/bonds.prop.test.ts`

### Property P-BOND-e: Readable iff owner or active bond
*For any* random bond graph and read attempts, profiles beyond the minimal card, Polaroids and reactor lists are
readable iff the viewer is the owner or has an active bond with the owner at read time.
**Validates: FR-PROF-006, FR-PROF-007, FR-WALL-005, FR-WALL-008** · `supabase/tests/wall.int.test.ts`,
`packages/haunt-core/src/wall.prop.test.ts` (integration: needs the real RLS)

### Property P-BOND-f: Exact search, no tells
*For any* handles and queries, handle search returns 0 or 1 result, only on an exact normalised match, with
identical responses for "no such handle" and "blocked".
**Validates: FR-BOND-011, FR-BOND-012, FR-BOND-013** · `packages/haunt-core/src/search.prop.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `handle_invalid` | 422 | A handle fails the shape rule, the reserved list or the filter; a display name or epitaph fails the filter | "That handle can't be used." |
| `handle_taken` | 409 | The handle is taken, or held for 30 days after a change | "That name is haunted already." |
| `handle_change_too_soon` | 422 | A second handle change within 30 days | "You can change your handle once every 30 days." |
| `not_found` | 404 | Unknown handle, blocked either way, or hidden from search (profile, search, request, block) | "No one by that name haunts here." |
| `invalid_handle_input` | 400 | The search query isn't handle-shaped | "That doesn't look like a handle." |
| `bond_exists` | 409 | An active bond or a pending request already exists | "You're already bonded (or a request is pending)." |
| `bond_limit` | 409 | 150 active bonds or 50 outgoing requests | "That's the limit for now." |
| `rate_limited` | 429 | Search over 5/min or 30/h; a re-request within 7 days of a decline (spec decision #43) | "Too much static. Try again in a bit." |
| `illegal_transition` | 422 | Responding to a request that isn't pending, or to your own | "That step isn't available right now." |
| `self_claim` | 422 | Claiming your own Haunt me link | `/h/[token]` shows its own-link view |
| `already_claimed` | 409 | The Haunt me link was already used | `/h/[token]` shows its expired view |
| `invite_expired` | 410 | The Haunt me link is past 7 days or no longer open | `/h/[token]` shows its expired view |

Declines, ends and blocks are silent (FR-BOND-004, FR-BOND-010, FR-SAFE-004): a declined requester still sees
"still pending" until the 30-day expiry, and a blocked player gets the same `404` as for a handle that doesn't
exist (E2E-16). The slur list ships empty on purpose until a reviewed list is added (spec decision #44).

## Testing Strategy

- **Properties** (P-BOND-a…d, P-BOND-f): fast-check against `bondReducer` and `search.ts`; examples in
  `bonds.test.ts`, `handles.test.ts`, `profanity.test.ts` and `search.test.ts`.
- **Integration** (P-BOND-e; the bond, search and delete paths): `supabase/tests/wall.int.test.ts` and
  `supabase/tests/ghost-haunt.int.test.ts` against local Supabase (`pnpm db:start && pnpm db:reset`).
- **Contracts**: `supabase/tests/routes.contract.test.ts` covers the haunt, profile, bonds, search and blocks routes.
- **E2E**: E2E-08 (bond via ghost link, `e2e/ghost-link.spec.ts`), E2E-09 (exact handle search), E2E-16 (block)
  and E2E-23 (Delete my Haunt), the last three in `e2e/haunt.spec.ts`.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
