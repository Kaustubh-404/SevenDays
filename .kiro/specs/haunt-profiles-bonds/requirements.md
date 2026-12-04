# Requirements Document: `haunt-profiles-bonds`

## Introduction

The Haunt is the friends space a player opens after the curse: a handle, a profile and bonds. Everything social
is visible only to a player's active bonds, a bond needs both sides, and a stranger can be found only by an
exact `@handle` (ADR-006). This spec covers claiming a Haunt, profiles, the bond lifecycle, search, blocking,
reporting, and saving or deleting a Haunt.

| | |
|---|---|
| Owner | A (data, routes) + B (UI) |
| Priority | P1 |
| Product spec | §5.7, §5.8, §5.16 (FR-PRIV-009), §5.17 (FR-SAFE-004/005/008), §8.1–§8.5, §8.10, §12.3, §13.3 |
| Module doc | #[[file:docs/modules/haunt-profiles-bonds.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Haunt**: a player's place in the friends layer: handle, profile and bonds. Claimed once at `/haunt/claim`.
- **Handle**: the public `@handle`, unique case-insensitively. The only way to look someone up.
- **Bond**: a mutual friendship. One row per unordered pair, `pending`, `active` or `ended`.
- **Origin**: how a bond started: `handle_request`, `chain_pass`, `ghost_link` or `haunt_invite`.
- **Minimal card**: what a non-bond sees: handle, display name, costume avatar and **Request bond**.
- **Haunt me link**: a single-use `/h/[token]` link, valid 7 days, that forms a bond when claimed.
- **Whisper**: an in-app notification.
- **Block**: immediate, silent and two-way; it ends the bond and cascades to summons and rooms.

## Requirements

### Requirement 1: Claim a Haunt and a handle

**User Story:** As a player who has just lifted a curse, I want to claim a handle in one step, so that the
friends I reconnect with can find me by an exact `@handle`.

#### Acceptance Criteria

1. `FR-PROF-001` WHEN a player taps Open The Haunt for the first time, THE SYSTEM SHALL route them to `/haunt/claim` to choose a handle, display name and avatar (`POST /api/haunt/claim`).
2. `FR-PROF-002` THE SYSTEM SHALL accept handles of 3–20 characters from `[a-z0-9_.]`, starting with a letter, not ending with `.`, without consecutive `..`, unique case-insensitively, and not on the reserved list (§8.2).
3. `FR-PROF-003` THE SYSTEM SHALL let a player change their handle at most once per 30 days; the old handle SHALL be unavailable to others for 30 days.
4. `FR-PROF-009` THE SYSTEM SHALL run handles, display names and epitaphs through a profanity and slur filter (English, Hindi, Hinglish lists) and reject matches.
5. `FR-SAFE-008` THE SYSTEM SHALL reserve and filter handles impersonating staff or brands (`admin`, `support`, `seven_days`, …).

### Requirement 2: A profile only bonds can see

**User Story:** As a player, I want my full profile shown only to my bonds and a minimal card to everyone else,
so that I never feel watched by strangers.

#### Acceptance Criteria

1. `FR-PROF-004` THE SYSTEM SHALL offer 12 costume avatar presets and an optional photo avatar (same pipeline as Polaroids, square-cropped to 512 px).
2. `FR-PROF-005` THE SYSTEM SHALL let the player set a display name (2–30 characters, letters, spaces, `'`, `-`, any script) and a one-line epitaph bio (≤ 80 characters).
3. `FR-PROF-006` WHEN a bond views `/u/[handle]`, THE SYSTEM SHALL show the full profile: avatar, display name, epitaph, the candle with the viewer, mutual bonds count, and the author's Polaroids.
4. `FR-PROF-007` WHEN a non-bond views `/u/[handle]`, THE SYSTEM SHALL show only the minimal card: handle, display name, costume avatar (never a photo avatar), and Request bond.
5. `FR-PROF-008` IF either party has blocked the other, THEN THE SYSTEM SHALL respond to `/u/[handle]` and `GET /api/profile/[handle]` exactly as for a non-existent handle (`404`).

### Requirement 3: Bonds need both sides

**User Story:** As a player, I want a bond to form only when we have both said yes, and to decline or end one
quietly, so that nobody is pulled into a friendship or told when it stops.

#### Acceptance Criteria

1. `FR-BOND-001` THE SYSTEM SHALL represent a bond as one row per unordered pair of players, with `status` in `pending`, `active`, `ended`, the requester, and an `origin`.
2. `FR-BOND-002` WHEN a player requests a bond (`POST /api/bonds/request`), THE SYSTEM SHALL create a `pending` bond and a `bond_request` whisper for the addressee.
3. `FR-BOND-003` WHEN the addressee accepts (`POST /api/bonds/respond`), THE SYSTEM SHALL set the bond `active`, set the flame to 100, and send `bond_formed` whispers to both.
4. `FR-BOND-004` WHEN the addressee declines, THE SYSTEM SHALL delete the pending request silently (the requester sees "still pending" until it expires after 30 days).
5. `FR-BOND-009` THE SYSTEM SHALL limit each player to 150 active bonds and 50 outstanding outgoing requests.
6. `FR-BOND-010` WHEN either member ends a bond (`POST /api/bonds/end`), THE SYSTEM SHALL set `ended`, remove mutual visibility immediately, and notify no one.

### Requirement 4: Bonds from the chain and from personal links

**User Story:** As a player who passed a tape, or a ghost who answered a reach-out, I want the bond from that
moment to form with no more steps than consent needs, so that the reconnection carries on in The Haunt.

#### Acceptance Criteria

1. `FR-BOND-005` WHEN two players with Haunts are parent and child in the chain, THE SYSTEM SHALL suggest "Bond with the person who passed you the tape" (origin `chain_pass`) to the child and the reverse suggestion to the parent; acceptance still requires both.
2. `FR-BOND-006` WHEN a ghost joins via a remembered link and both the ghost and the sender have Haunts, THE SYSTEM SHALL create the bond as `active` immediately (origin `ghost_link`; the sender consented by creating the link).
3. `FR-BOND-007` IF the sender has no Haunt yet when the ghost joins, THEN THE SYSTEM SHALL store the bond as `pending` with `auto_accept = true`, activating it when the sender claims a Haunt.
4. `FR-BOND-008` WHEN a player creates a Haunt me link (`POST /api/bonds/invite`), THE SYSTEM SHALL create a single-use `/h/[token]` link valid 7 days; WHEN another player claims it (`POST /api/bonds/invite/claim`), THE SYSTEM SHALL create an `active` bond (origin `haunt_invite`).

### Requirement 5: Exact-handle search and the bond list

**User Story:** As a player, I want to find a friend only by their exact handle and see the bonds that need
attention first, so that strangers can't browse me and fading friendships come to the top.

#### Acceptance Criteria

1. `FR-BOND-011` WHEN a player searches (`GET /api/search?handle=`), THE SYSTEM SHALL match only an exact, normalised handle (lowercased, leading `@` removed) and return at most one minimal card.
2. `FR-BOND-012` THE SYSTEM SHALL never search by display name, never autocomplete, and never list players.
3. `FR-BOND-013` THE SYSTEM SHALL rate-limit search to 5 per minute and 30 per hour per player, and SHALL return identical responses for "not found" and "blocked".
4. `FR-BOND-014` THE SYSTEM SHALL list a player's bonds (`GET /api/bonds`) sorted by candle state (Flickering and Embers first), then by last activity.

### Requirement 6: Block, report, save or delete

**User Story:** As a player, I want to block or report someone silently and to keep or delete my Haunt whenever
I choose, so that I stay safe and in control of my data.

#### Acceptance Criteria

1. `FR-SAFE-004` WHEN a player blocks another (`POST /api/blocks`), THE SYSTEM SHALL end any bond, remove both from each other's summons, abandon shared rooms, hide all content both ways, and refuse future requests and searches both ways.
2. `FR-SAFE-005` THE SYSTEM SHALL let any player report a profile, Polaroid, room or summon (`POST /api/reports`) with a reason from `report_reason`.
3. `FR-PROF-011` WHILE a Haunt is unsaved, THE SYSTEM SHALL show a gentle banner: "This Haunt lives in this browser. Save it to keep it."
4. `FR-PROF-010` WHEN an anonymous player with a Haunt taps Save your Haunt, THE SYSTEM SHALL link an email magic link or Google identity to the same user ID, without data loss.
5. `FR-PRIV-009` THE SYSTEM SHALL let a player delete their Haunt and all their server data (`DELETE` via profile settings), completing within 1 minute.
