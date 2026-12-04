# Module: `memory-wall`

| Field | Value |
|---|---|
| Owner | A (data, routes, storage policies) + B (UI, client image pipeline) |
| Priority | P2 |
| Depends on | 10 (`haunt-profiles-bonds`), 11 (`candles`) |
| Branch | `mod/memory-wall` |
| Code | `packages/haunt-core/src/wallRules.ts`, `apps/web/src/app/api/polaroids/` (`upload-url`, `route.ts`, `[id]`), `apps/web/src/app/api/wall/`, `apps/web/src/app/api/reactions/`, `apps/web/src/lib/image/`, `apps/web/src/app/wall/`, `apps/web/src/components/wall/` (`PolaroidCard`, `ReactionBar`, `PolaroidComposer`, `TagPicker`), `supabase/migrations/0004_wall.sql` |
| Spec | §5.11, §8.8, §10.5.6, §12.4, §12.8, §13.4, §15.8 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-WALL-001 | Resize on device to ≤ 1600 px, re-encode to WebP (JPEG fallback), strip EXIF/GPS | M | P2 |
| FR-WALL-002 | Reject > 2 MB after re-encode and any type other than WebP/JPEG | M | P2 |
| FR-WALL-003 | Upload via a 60 s signed upload URL into private `polaroids`, then create the post | M | P2 |
| FR-WALL-004 | Caption ≤ 280 chars; ≤ 5 tags, each an active bond of the author | M | P2 |
| FR-WALL-005 | Visible only to the author and their active bonds at read time | M | P2 |
| FR-WALL-006 | Images only via signed read URLs valid 1 hour | M | P2 |
| FR-WALL-007 | `/wall` reverse-chronological, 20 per page (cursor), no ranking, no counts | M | P2 |
| FR-WALL-008 | Reactions 🕯 😂 👻, toggleable; only the author sees who reacted; no totals | M | P2 |
| FR-WALL-009 | Tagging sends `polaroid_tagged`; the tagged person can remove their tag | M | P2 |
| FR-WALL-010 | Author delete hard-deletes the row, tags, reactions and object within 1 minute | M | P2 |
| FR-WALL-011 | A report hides it for the reporter at once; 3 distinct reports hide it for everyone | M | P2 |
| FR-WALL-012 | Max 10 Polaroids per player per day | M | P2 |

## 2. Design summary

- Client pipeline `apps/web/src/lib/image/`: decode → orient → resize to ≤ 1600 px → canvas re-encode to WebP (JPEG fallback); re-encoding drops all metadata. Shared with photo avatars (512 px square, FR-PROF-004).
- `POST /api/polaroids/upload-url` (service role) issues `createSignedUploadUrl` for a fixed path `{player_id}/{uuid}.{ext}`; the browser PUTs bytes only.
- `POST /api/polaroids` verifies object metadata (type, ≤ 2 MB, ≤ 1600 px), validates caption, alt text and tags with `wallRules`, inserts the row, emits `polaroid_tag` bond events and whispers.
- Bucket `polaroids`: private, 2 MB, `image/webp` + `image/jpeg`; no storage policies for `anon` / `authenticated` (§12.8).
- Reads: `GET /api/wall` checks bonds per request and returns signed URLs valid 1 h; RLS on `polaroids` mirrors it (P-BOND-e).
- Reports: `trg_reports_thresholds` sets `hidden_at` at 3 distinct reporters; moderation steps in `docs/runbooks/abusive-photo.md`.
- Delete: removes the object and sets `deleted_at`; the sweep removes orphaned uploads after 24 h.
- `polaroids.alt` (≤ 200) is required by the composer (spec decision #8); captions and alt text are the author's own words.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-BOND-e | Polaroids and reactor lists readable iff owner or active bond at read time | `supabase/tests/wall.int.test.ts`, `packages/haunt-core/src/wall.prop.test.ts` |
| P-BOND-h | ≤ 5 tags per Polaroid, each an active bond of the author | `packages/haunt-core/src/wall.prop.test.ts` |
| P-PRIV-f | Processed images: no EXIF, ≤ 1600 px, ≤ 2 MB, WebP or JPEG | `packages/privacy/test/exif.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-14 | JPEG with EXIF GPS posted; a bond sees it; a non-bond gets 403; downloaded bytes have no EXIF; > 2 MB rejected |
| E2E-20 | Report → hidden for the reporter; after 3 distinct reports hidden for everyone |

## 5. Tasks

- [ ] 4.1 Module doc reviewed; P-BOND-e, P-BOND-h, P-PRIV-f named — open: doc exists and names P-BOND-e, P-BOND-h, P-PRIV-f; owner review not recorded
- [x] 4.1 `0004_wall.sql` (polaroids incl. `alt`, tags, reactions) + bucket + RLS
- [x] 4.1 `wallRules` + P-BOND-h green (FR-WALL-004)
- [x] 4.1 `/api/polaroids/upload-url`, `/api/polaroids`, `DELETE /api/polaroids/[id]` (FR-WALL-002, 003, 010, 012)
- [x] 4.1 `/api/wall` with signed URLs and cursor paging; P-BOND-e green (FR-WALL-005…007)
- [x] 4.1 `/api/reactions` and tag removal (FR-WALL-008, FR-WALL-009)
- [x] 4.2 (B) Client image pipeline; P-PRIV-f green (FR-WALL-001)
- [x] 4.2 (B) `/wall`, `/wall/new` with alt text, consent line CP-SAFE-05, tagging, reactions
- [x] Report flow + auto-hide (FR-WALL-011)
- [x] E2E-14 and E2E-20 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #8: `polaroids.alt` added and listed in §15.3.
- Spec decision #20: avatar uploads count only toward the upload-url limit.
- No automated NSFW classification in the MVP; stated in the README limits.
