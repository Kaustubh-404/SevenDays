# Module: `whispers-inbox`

| Field | Value |
|---|---|
| Owner | A (B builds `WhisperBell`, `WhisperList`, `NeedsYouCard`) |
| Priority | P1 |
| Depends on | 10 (`haunt-profiles-bonds`) |
| Branch | `mod/whispers-inbox` |
| Code | `packages/haunt-core/src/whispers.ts`, `apps/web/src/app/api/whispers/` (`route.ts`, `read/route.ts`), `apps/web/src/components/haunt/` (`WhisperBell`, `WhisperList`, `NeedsYouCard`), `supabase/migrations/0003_haunt.sql` (`whispers`), `0007_triggers.sql` (`trg_whispers_broadcast`), `0008_rls.sql` (`user:<id>` topic) |
| Spec | §5.10, §8.7, §12.3, §12.10, §13.3, §13.6 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-WHISPER-001 | A whisper for each §8.7 trigger, delivered on `user:<id>` (`whisper_new`) and via `GET /api/whispers` | M | P1 |
| FR-WHISPER-002 | Deduplicate by `(recipient, kind, subject_id, dedupe_bucket)` | M | P1 |
| FR-WHISPER-003 | Unread badge on the Haunt tab; mark read via `POST /api/whispers/read` | M | P1 |
| FR-WHISPER-004 | Delete whispers 30 days after creation | M | P1 |
| FR-WHISPER-005 | Every whisper deep-links to its subject (room, profile, Polaroid, summon, curse) | M | P1 |
| FR-WHISPER-006 | No delivery outside the app (no email, SMS or push) in the MVP | M | P1 |

## 2. Design summary

- Whispers are effects (`{ kind: "whisper", to, whisperKind }`) returned by reducers in `packages/haunt-core` and `packages/games`; route handlers insert them after the DB write succeeds.
- `whispers.payload` keys are whitelisted: `game_kind, rise, flame, round, cancelled, lapsed, day, count, response` (spec decision #7), enforced by Zod and a DB check. Whispers hold IDs and kinds only, never text.
- Dedupe bucket per kind (e.g. per UTC day for reactions) computed by `whispers.dedupeKey()` and backed by a unique index.
- `trg_whispers_broadcast` sends `{id, kind}` on the private `user:<uuid>` topic; RLS on `realtime.messages` lets only that user receive it.
- Deep links resolve from `kind` + `ref_id` in `apps/web/src/features/haunt/whisperLinks.ts`.
- Retention: the sweep deletes whispers older than 30 days (§12.11).
- No outbound channel exists (ADR-010: no web push; reminders are in-app + `.ics` + WhatsApp self-message).

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-BOND-g | A whisper reaches only its recipient, for an event they may see, deduplicated by the 4-tuple | `packages/haunt-core/src/whispers.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-10 | A `game_finished` whisper arrives after a Coffin Drop win |
| E2E-08 | `bond_formed` whispers after a ghost-link join (with `haunt-profiles-bonds`) |

## 5. Tasks

- [ ] 3.3 Module doc reviewed; P-BOND-g named — open: doc exists and names P-BOND-g; owner review not recorded
- [x] 3.3 Whisper effect type + dedupe key; P-BOND-g green (FR-WHISPER-001, FR-WHISPER-002)
- [x] 3.3 `whispers` table, payload check, broadcast trigger, `user:<id>` RLS
- [x] 3.3 `GET /api/whispers` and `POST /api/whispers/read` (FR-WHISPER-003)
- [x] 3.3 30-day purge in the sweep (FR-WHISPER-004)
- [x] 3.4 (B) `WhisperBell`, `WhisperList`, deep links (FR-WHISPER-005)
- [x] Review: no email/SMS/push sender anywhere (FR-WHISPER-006)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #7: the payload key whitelist.
- Spec decision #11: quick games created with `bondId` whisper `your_turn` to the opponent.
