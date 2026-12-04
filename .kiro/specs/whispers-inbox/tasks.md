# Implementation Plan: `whispers-inbox`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/whispers-inbox.md]] §5.

- [ ] 1. Module doc reviewed; P-BOND-g named
  - Open: doc exists and names P-BOND-g; owner review not recorded
  - _Requirements: FR-WHISPER-001…006_

- [x] 2. Whisper data and rules
  - [x] 2.1 Whisper effect type + dedupe key; P-BOND-g green
    - Effect in `packages/contracts/src/effects.ts`; `whisperDedupe`, `dedupeKey` in `packages/haunt-core/src/whispers.ts`
    - **Property P-BOND-g** in `packages/haunt-core/src/whispers.prop.test.ts`
    - _Requirements: FR-WHISPER-001, FR-WHISPER-002_
  - [x] 2.2 `whispers` table, payload check, broadcast trigger, `user:<id>` RLS
    - `0003_haunt.sql` (table, payload check, `whispers_dedupe_uidx`), `0007_triggers.sql` (`add_whisper`, `trg_whispers_broadcast`), `0008_rls.sql`
    - Payload key whitelist per spec decision #7
    - _Requirements: FR-WHISPER-001, FR-WHISPER-002_
  - [x] 2.3 `GET /api/whispers` and `POST /api/whispers/read`
    - _Requirements: FR-WHISPER-003_
  - [x] 2.4 30-day purge in the sweep
    - `sweep_run` in `supabase/migrations/0007_triggers.sql`
    - _Requirements: FR-WHISPER-004_

- [x] 3. (B) `WhisperBell`, `WhisperList`, deep links
  - Bell and unread badge in `apps/web/src/components/shell/AppChrome.tsx`; `apps/web/src/features/haunt/WhisperList.tsx`; `deepLink` in `packages/haunt-core/src/whispers.ts`
  - _Requirements: FR-WHISPER-005_

- [x] 4. Review: no email/SMS/push sender anywhere
  - ADR-010 (`docs/adr/ADR-010-no-web-push.md`)
  - _Requirements: FR-WHISPER-006_
