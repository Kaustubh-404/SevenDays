# Requirements Document: `memory-wall`

## Introduction

The Memory Wall is where bonds share Polaroids: photos processed on the phone, stored privately, and shown only
to the author's active bonds, newest first, with no counts. This spec covers the image pipeline, upload and
posting, visibility, reactions, tags, deletion and reports.

| | |
|---|---|
| Owner | A (data, routes, storage policies) + B (UI, client image pipeline) |
| Priority | P2 |
| Product spec | §5.11, §8.8, §10.5.6, §12.4, §12.8, §13.4, §15.8 |
| Module doc | #[[file:docs/modules/memory-wall.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Polaroid**: a photo post with a caption and alt text, visible only to its author and the author's active bonds.
- **Wall**: `/wall`, the reverse-chronological feed of the viewer's own Polaroids and their bonds'.
- **Tag**: marking an active bond in a Polaroid; at most 5 per Polaroid.
- **Reaction**: `candle` 🕯, `laugh` 😂 or `boo` 👻, toggled per viewer.
- **Signed URL**: a time-limited Storage URL. The `polaroids` bucket is private and has no user policies.

## Requirements

### Requirement 1: Photos leave the phone clean

**User Story:** As a player sharing a photo with friends, I want it shrunk and stripped of location data on my
phone before it uploads, so that a Polaroid never reveals where I was.

#### Acceptance Criteria

1. `FR-WALL-001` WHEN a player picks a photo, THE SYSTEM SHALL resize it on the device to at most 1600 px on the long edge and re-encode it via canvas to WebP (JPEG fallback), stripping all EXIF and GPS metadata.
2. `FR-WALL-002` THE SYSTEM SHALL reject uploads over 2 MB after re-encoding, and any type other than `image/webp` or `image/jpeg`.
3. `FR-WALL-003` THE SYSTEM SHALL upload via a short-lived signed upload URL (`POST /api/polaroids/upload-url`, valid 60 s) into the private `polaroids` bucket at `polaroids/{player_id}/{uuid}.{ext}`, then create the post via `POST /api/polaroids`.

### Requirement 2: Post with a caption and tags

**User Story:** As a player, I want to add a short caption and tag the bonds in a photo, and, when tagged, to
remove my own tag, so that a Polaroid is a shared memory nobody is stuck in.

#### Acceptance Criteria

1. `FR-WALL-004` THE SYSTEM SHALL accept a caption of ≤ 280 characters and up to 5 tags, each an active bond of the author.
2. `FR-WALL-009` WHEN a player is tagged, THE SYSTEM SHALL send a `polaroid_tagged` whisper and let them remove their own tag.
3. `FR-WALL-012` THE SYSTEM SHALL limit posting to 10 Polaroids per player per day.

### Requirement 3: Bonds only, no counts

**User Story:** As a player, I want my Polaroids seen only by my bonds, in time order, with reactions only I can
see, so that the wall feels like friends and not an audience.

#### Acceptance Criteria

1. `FR-WALL-005` THE SYSTEM SHALL show a Polaroid only to its author and the author's active bonds at read time (bond ended or blocked → instantly hidden).
2. `FR-WALL-006` THE SYSTEM SHALL serve images only through signed read URLs valid 1 hour.
3. `FR-WALL-007` THE SYSTEM SHALL list `/wall` in reverse-chronological order, 20 per page (cursor), with no ranking and no counts.
4. `FR-WALL-008` THE SYSTEM SHALL support three reactions (`candle` 🕯, `laugh` 😂, `boo` 👻), toggleable per viewer; only the author sees who reacted; no one sees totals.

### Requirement 4: Delete and report

**User Story:** As a player, I want to delete my own Polaroid for good, and to stop seeing one I report straight
away, so that a bad photo doesn't stay up.

#### Acceptance Criteria

1. `FR-WALL-010` WHEN the author deletes a Polaroid, THE SYSTEM SHALL hard-delete the row, its tags and reactions, and the storage object within 1 minute.
2. `FR-WALL-011` WHEN a viewer reports a Polaroid, THE SYSTEM SHALL hide it for that viewer immediately; IF 3 distinct viewers report it, THEN THE SYSTEM SHALL hide it for everyone pending team review.
