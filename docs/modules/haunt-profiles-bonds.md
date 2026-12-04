# Module: `haunt-profiles-bonds`

| Field | Value |
|---|---|
| Owner | A (data, routes) + B (UI) |
| Priority | P1 |
| Depends on | 1 (`curse-chain-core`), 2 (`privacy-guard`), 3 (`safety-consent`) |
| Branch | `mod/haunt-profiles-bonds` |
| Code | `packages/haunt-core/src/bondReducer.ts`, `packages/contracts/src/haunt.ts`, `packages/contracts/src/reserved-handles.ts`, `apps/web/src/app/api/{haunt,bonds,search,blocks,reports,profile}/`, `apps/web/src/app/haunt/`, `apps/web/src/app/u/[handle]/`, `apps/web/src/app/h/[token]/`, `apps/web/src/features/haunt/`, `supabase/migrations/0003_haunt.sql`, `0007_triggers.sql`, `0008_rls.sql` |
| Spec | §5.7, §5.8, §5.17 (FR-SAFE-004/005/008), §5.16 (FR-PRIV-009), §8.1–§8.5, §8.10, §12.3, §13.3 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-PROF-001 | First **Open The Haunt** → `/haunt/claim` for handle, display name, avatar | M | P1 |
| FR-PROF-002 | Handle rules: 3–20 of `[a-z0-9_.]`, letter first, no trailing `.` or `..`, unique, not reserved | M | P1 |
| FR-PROF-003 | Handle change at most once per 30 days; old handle held 30 days | S | P1 |
| FR-PROF-004 | 12 costume presets + optional photo avatar (Polaroid pipeline, 512 px square) | M | P1 |
| FR-PROF-005 | Display name 2–30 chars (any script) and an epitaph ≤ 80 chars | M | P1 |
| FR-PROF-006 | Bonds see the full profile: avatar, name, epitaph, shared candle, mutual count, Polaroids | M | P1 |
| FR-PROF-007 | Non-bonds see only the minimal card (handle, name, costume) + **Request bond** | M | P1 |
| FR-PROF-008 | Blocked either way → `/u/[handle]` and `GET /api/profile/[handle]` behave as `404` | M | P1 |
| FR-PROF-009 | Profanity and slur filter on handles, names, epitaphs (English, Hindi, Hinglish) | M | P1 |
| FR-PROF-010 | **Save your Haunt** links email or Google to the same user ID without data loss | S | P1 |
| FR-PROF-011 | Unsaved Haunt banner: "This Haunt lives in this browser. Save it to keep it." | M | P1 |
| FR-BOND-001 | One bond row per unordered pair; status, requester, origin | M | P1 |
| FR-BOND-002 | Request → `pending` + `bond_request` whisper | M | P1 |
| FR-BOND-003 | Accept → `active`, flame 100, `bond_formed` whispers to both | M | P1 |
| FR-BOND-004 | Decline silently; requester sees "still pending" until 30-day expiry | M | P1 |
| FR-BOND-005 | Chain parent/child with Haunts get a `chain_pass` suggestion; both must accept | M | P1 |
| FR-BOND-006 | Ghost joins via remembered link and both have Haunts → `active` at once (`ghost_link`) | M | P1 |
| FR-BOND-007 | Sender without a Haunt → `pending` with `auto_accept`, activated when they claim | M | P1 |
| FR-BOND-008 | **Haunt me** link: single-use `/h/[token]`, 7 days; claim → `active` (`haunt_invite`) | M | P1 |
| FR-BOND-009 | Max 150 active bonds and 50 outstanding outgoing requests | M | P1 |
| FR-BOND-010 | Ending a bond: `ended`, visibility removed at once, nobody notified | M | P1 |
| FR-BOND-011 | Search matches only an exact normalised handle; at most one minimal card | M | P1 |
| FR-BOND-012 | Never search by display name, autocomplete or list players | M | P1 |
| FR-BOND-013 | Search 5/min and 30/h; identical responses for "not found" and "blocked" | M | P1 |
| FR-BOND-014 | `GET /api/bonds` sorted by candle state (Flickering, Embers first), then activity | M | P1 |
| FR-SAFE-004 | Block: end bond, leave summons, abandon rooms, hide both ways, refuse requests and search | M | P1 |
| FR-SAFE-005 | Report a profile, Polaroid, room or summon with a `report_reason` | M | P1 |
| FR-SAFE-008 | Reserve and filter staff/brand-impersonating handles | M | P1 |
| FR-PRIV-009 | **Delete my Haunt** removes all server data within 1 minute | S | P1 |

## 2. Design summary

- `bondReducer` (request, respond, end, block, invite claim, auto-accept) in `packages/haunt-core`; pure, `now` injected; caps from FR-BOND-009.
- Tables (`0003_haunt.sql`): `profiles`, `bonds` (`player_lo < player_hi`, unique pair), `bond_events`, `bond_invites`, `blocks`, `reports` + `open_reports` view, `whispers`.
- RLS (`0008_rls.sql`): profiles readable by owner or an active, unblocked bond; minimal cards only via `/api/profile/[handle]` and `/api/search`; helpers `are_bonded`, `is_blocked_either`.
- Handles: regex check in DDL; reserved list `packages/contracts/src/reserved-handles.ts`; profanity filter in the route; availability via `GET /api/haunt/available` (spec decision #6).
- Search: constant-time padding and identical `null` for missing and blocked; rate limited (T6).
- Auto-bond: `trg_bonds_activate_auto_accept` on profile insert (FR-BOND-007); ghost-link Join path in `/api/ghost-link/verify`.
- Block cascade: `trg_blocks_cascade` (§8.10); silent.
- Delete my Haunt: `delete_haunt(player)` RPC + storage object removal in `DELETE /api/profile`; nodes re-pointed to the tombstone player.
- UI (B): `/haunt/claim` (`HandleField`, `CostumePicker`, `EpitaphField`), `/u/[handle]` (`ProfileHeader`, `MinimalCard`, `BondActions`), `/haunt/search`, `/h/[token]`, `InviteCard`.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-BOND-a | At most one bond row per unordered pair | `packages/haunt-core/src/bonds.prop.test.ts` |
| P-BOND-b | `active` requires consent from both sides (or a consent-equivalent origin) | `packages/haunt-core/src/bonds.prop.test.ts` |
| P-BOND-c | A block always leaves no `active` or `pending` bond | `packages/haunt-core/src/bonds.prop.test.ts` |
| P-BOND-d | Active bonds ≤ 150 per player | `packages/haunt-core/src/bonds.prop.test.ts` |
| P-BOND-e | Profiles, Polaroids, reactor lists readable iff owner or active bond at read time | `supabase/tests/wall.int.test.ts`, `packages/haunt-core/src/wall.prop.test.ts` |
| P-BOND-f | Search returns 0 or 1 exact match; identical for "no such handle" and "blocked" | `packages/haunt-core/src/search.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-08 | Bond via ghost link: Join → claim → bond `active` (or pending until the sender opens The Haunt) |
| E2E-09 | Exact handle search, request, accept; prefix returns nothing; 6th search in a minute limited |
| E2E-16 | Block ends the bond, profile 404 copy, rooms abandoned, re-request impossible |
| E2E-23 | Delete my Haunt removes profile, bonds, Polaroids, whispers; node anonymised |

## 5. Tasks

- [ ] 3.1 Module doc reviewed; P-BOND-a…f named — open: doc exists and names P-BOND-a…f; owner review not recorded
- [x] 3.1 `0003_haunt.sql` + RLS + triggers (auto-accept, block cascade, report thresholds)
- [x] 3.1 `bondReducer` + P-BOND-a…d, P-BOND-f green (FR-BOND-001…010)
- [x] 3.1 `/api/haunt/claim`, `/api/haunt/available`, `/api/profile*` (FR-PROF-001…009, FR-SAFE-008)
- [x] 3.1 `/api/bonds/*`, `/api/search` with limits (FR-BOND-002…014)
- [x] 3.1 `/api/blocks`, `/api/reports` (FR-SAFE-004, FR-SAFE-005)
- [x] 3.1 Auto-bond from ghost-link Join and accepted chain passes (FR-BOND-005…007)
- [x] 3.1 `DELETE /api/profile` + `delete_haunt`; E2E-23 green (FR-PRIV-009) (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
- [x] 3.1 RLS integration green; P-BOND-e
- [x] 3.4 (B) `/haunt/claim`, `/u/[handle]`, `/haunt/search`, `/h/[token]`, unsaved banner (FR-PROF-011)
- [x] 3.4 E2E-08, 09, 16 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
- [x] (timeboxed 30 min) **Save your Haunt** identity linking (FR-PROF-010)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #1: costume IDs from the DDL (12 presets).
- Spec decision #6: `GET /api/haunt/available` for live handle checks.
- Spec decision #16: epitaph ≤ 80 characters.
- Spec decision #20: avatar uploads count toward the upload-url limit only.
