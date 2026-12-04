# Design Document: `memory-wall`

## Overview

Photos are processed on the device (`apps/web/src/lib/image/`) and uploaded straight into the private
`polaroids` bucket through a signed upload URL; `POST /api/polaroids` then re-checks the stored object before the
row goes live. Every read re-checks bonds and returns signed URLs valid 1 hour, and RLS on the tables mirrors
the same rule (P-BOND-e). Visibility, tag, caption, reaction and cursor rules are pure functions exported as
`wallRules` from `packages/haunt-core/src/wall.ts`. There is no public surface for a photo (ADR-006).

Steering that applies: #[[file:.kiro/steering/privacy.md]] (EXIF and GPS stripped on the device, bonds-only),
#[[file:.kiro/steering/database.md]] (private bucket, RLS), #[[file:.kiro/steering/ui-and-accessibility.md]]
(alt text required).

## Architecture

```mermaid
sequenceDiagram
  participant D as Device (lib/image)
  participant A as API (service role)
  participant S as Storage (private polaroids bucket)
  D->>D: decode with orientation, resize to ≤ 1600 px, re-encode WebP (JPEG fallback), metadata dropped
  D->>A: POST /api/polaroids/upload-url {ext, bytes, width, height, purpose}
  A-->>D: signed upload URL for {player_id}/{uuid}.{ext}
  D->>S: PUT bytes
  D->>A: POST /api/polaroids {path, caption, alt, tagHandles, width, height, clientRef}
  A->>S: verifyStoredImage: real WebP/JPEG, ≤ 1600 px, ≤ 2 MB, no EXIF or XMP
  A->>A: insert polaroids and polaroid_tags, polaroid_tag bond events, polaroid_tagged whispers
```

Reads: `GET /api/wall` → `visiblePolaroids` (own, plus active and unblocked bonds', not deleted, not hidden
except to the author, not reported by this viewer) → newest first, 20 per page → `signedUrls` (3600 s).

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `processImage` | `apps/web/src/lib/image/index.ts` | Device pipeline; ≤ 1600 px long edge, avatars a 512 px square (FR-PROF-004) |
| `wallRules` (`canSeePolaroid`, `validateTags`, `validateCaption`, `reactionVisibility`, `wallPageCursor`) | `packages/haunt-core/src/wall.ts` | Pure visibility, tag, caption, reaction and cursor rules |
| `verifyStoredImage` | `apps/web/src/lib/server/image-check.ts` | Re-checks the stored object with `hasMetadata` and `imageDimensions` from `packages/privacy` |
| Upload URL | `apps/web/src/app/api/polaroids/upload-url/route.ts` | Signed upload URL for `{player_id}/{uuid}.{ext}`; 20 a day, avatars included (spec decision #20) |
| Post | `apps/web/src/app/api/polaroids/route.ts` | Verify, validate caption, alt and tags, insert, bond events and whispers; 10 a day |
| Delete | `apps/web/src/app/api/polaroids/[id]/route.ts` | Author only: removes the object, then the row (tags and reactions cascade) |
| Untag | `apps/web/src/app/api/polaroids/untag/route.ts` | The tagged player removes their own tag |
| Wall | `apps/web/src/app/api/wall/route.ts` | Cursor-paged feed; `visiblePolaroids`, `polaroidDtos` in `apps/web/src/lib/server/people.ts`; `signedUrls` in `apps/web/src/lib/server/storage.ts` |
| Reactions | `apps/web/src/app/api/reactions/route.ts` | Toggle 🕯 😂 👻; `reaction` bond event (+5, ≤ 3 a day per bond) |
| Reports | `apps/web/src/app/api/reports/route.ts`; `trg_reports_thresholds` in `supabase/migrations/0007_triggers.sql` | One report per reporter per target; auto-hide at 3 distinct reporters |
| Screens (B) | `apps/web/src/app/wall/page.tsx`, `apps/web/src/app/wall/new/page.tsx`, `apps/web/src/features/wall/` | `WallPage`, `NewPolaroidPage`; consent line CP-SAFE-05 |
| Components (B) | `apps/web/src/components/wall/` | `PolaroidCard`, `PolaroidComposer`, `PolaroidMenu`, `ReactionBar`, `TagPicker` |

Contracts: `packages/contracts/src/wall.ts` (`UploadUrlRequest`, `PolaroidCreateRequest`, `WallQuery`,
`ReactionRequest`, `UntagRequest`).

## Data Models

From `supabase/migrations/0004_wall.sql`:

- `polaroids`: `id`, `author_id`, `storage_path` (unique, `{player_id}/{uuid}.{webp|jpg}`), `width` and
  `height` (1–1600), `bytes` (1–2,097,152), `caption` (≤ 280), `alt` (≤ 200; required by the composer, spec
  decision #8), `report_count`, `hidden_at`, `hidden_reason`, `deleted_at`, `client_ref` (unique per author),
  `is_demo`, `created_at`.
- `polaroid_tags(polaroid_id, tagged_id)`: `trg_polaroid_tags_check` refuses a sixth tag and any tag that isn't
  an active, unblocked bond of the author.
- `reactions(polaroid_id, player_id, kind)`: `kind` is `reaction_kind` (`candle | laugh | boo`).
- Bucket `polaroids`: private, 2 MB, `image/webp` and `image/jpeg` only; no storage policies for `anon` or
  `authenticated` (§12.8).
- RLS (`supabase/migrations/0008_rls.sql`): `polaroids_visible` (the author, or a viewer with an active,
  unblocked bond while the Polaroid isn't hidden), `polaroid_tags_visible` (through `can_see_polaroid`),
  `reactions_visible` (your own reactions, or every reaction on your own Polaroid).
- Sweep retention (`sweep_run`): hard-deletes Polaroids hidden for more than 30 days and any with `deleted_at`,
  and removes uploads never posted after 24 h.

Spec decision #42: the server and RLS still show an auto-hidden Polaroid to its author, marked hidden, so they
can delete it.

## Correctness Properties

*A property is a statement that must hold for every valid execution. P-BOND-e and P-BOND-h are fast-check tests
that run 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier), and also run against the real RLS
and triggers; P-PRIV-f runs over crafted fixture images.*

### Property P-BOND-e: Readable iff owner or active bond
*For any* random bond graph and read attempts, Polaroids and reactor lists (and profiles beyond the minimal
card) are readable iff the viewer is the owner or has an active bond with the owner at read time.
**Validates: FR-PROF-006, FR-PROF-007, FR-WALL-005, FR-WALL-008** · `supabase/tests/wall.int.test.ts`,
`packages/haunt-core/src/wall.prop.test.ts`

### Property P-BOND-h: At most 5 tags, all bonds
*For any* tag set, a Polaroid tags at most 5 players, each an active bond of the author.
**Validates: FR-WALL-004** · `packages/haunt-core/src/wall.prop.test.ts`

### Property P-PRIV-f: Processed images are clean
*For any* fixture image with EXIF GPS, in varied sizes and orientations, a processed Polaroid (or photo avatar)
has no EXIF block (no GPS, no device tags), a long edge ≤ 1600 px, ≤ 2 MB, and is WebP or JPEG.
**Validates: FR-WALL-001, FR-WALL-002, FR-PROF-004** · `packages/privacy/test/exif.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `payload_too_large` | 413 | Over 2 MB at upload-url time or in the stored object; over the per-player storage quota | "That's too big to develop." |
| `unsupported_media_type` | 415 | The stored object isn't a real WebP or JPEG | "That photo type won't develop. Try a JPG or PNG." |
| `caption_has_url` | 422 | The caption contains a link | "Captions can't contain links." |
| `invalid_request` | 422 | Caption or alt text fails the text filter; more than 5 tags | "Something in that request wasn't right." |
| `not_bonded` | 403 | A tag that isn't an active, unblocked bond of the author | "You can only do that with your bonds." |
| `not_found` | 404 | Deleting someone else's Polaroid; reacting to one you can't see; an upload path that isn't yours | Shared error copy |
| `rate_limited` | 429 | An 11th Polaroid in a day (FR-WALL-012), or a 21st upload URL | "Too much static. Try again in a bit." |

A non-bond requesting an image gets `403` from the signed read URL (E2E-14). A report hides the Polaroid for the
reporter at once and, at 3 distinct reporters, for everyone pending review; moderation steps are in
`docs/runbooks/abusive-photo.md`. There is no automated NSFW classification in the MVP.

## Testing Strategy

- **Properties** (P-BOND-e, P-BOND-h): fast-check against `wallRules` in `wall.prop.test.ts`; examples in
  `wall.test.ts`.
- **Fixtures** (P-PRIV-f): `packages/privacy/test/exif.test.ts` on crafted JPEG, WebP and PNG files.
- **Integration** (P-BOND-e, P-BOND-h against RLS, triggers and the bucket): `supabase/tests/wall.int.test.ts`
  against local Supabase (`pnpm db:start && pnpm db:reset`).
- **Contracts**: `supabase/tests/routes.contract.test.ts` covers `/api/polaroids/upload-url` and `/api/wall`.
- **E2E**: E2E-14 (JPEG with EXIF GPS posted, bond sees it, non-bond `403`, no EXIF in the bytes, > 2 MB refused)
  and E2E-20 (report hides it for the reporter, then for everyone after 3), both in `e2e/wall.spec.ts`.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
