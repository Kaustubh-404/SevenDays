# Requirements Document: `invite-links-og`

## Introduction

Every curse travels as a link pasted into WhatsApp, so the links have to be unguessable, safe for crawlers to
open and good-looking in a preview. This spec covers link tokens, the `/t/[token]` and `/r/[token]` pages and
their Open Graph cards, Pass the tape and its share hand-offs, and the remembered link a player can add for
their ghost, with the ghost's four answers. FR-GHOST-007/008 (unwanted contact) are specified in
`safety-consent`.

| | |
|---|---|
| Owner | C (pages, OG, share); A owns `/api/ghost-link*` routes and tables |
| Priority | P0 |
| Product spec | §5.3, §5.4, §10.5.4, §13.1.7, §13.7, §13.9, §17.2.2–§17.2.6 |
| Module doc | #[[file:docs/modules/invite-links-og.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Link token**: the 22-character base64url segment of `/t/`, `/r/`, `/h/`, `/g/` and `/s/` links. Only its
  SHA-256 hash is stored.
- **Pass invite**: a one-time `/t/[token]` link that creates a child node when claimed.
- **Remembered link**: an optional `/r/[token]` candle link appended to the opener for the ghost.
- **OG card**: the Open Graph image a chat app shows in the link preview.
- **Verification levels**: L1 the ghost lit the candle; L2b "It made my day" (verified reply); L3 the ghost
  joined.

## Requirements

### Requirement 1: Links that are safe to paste anywhere

**User Story:** As the product owner, I want unguessable, hashed, expiring tokens and pages that never change
anything on a GET, so that a crawler or a guessed URL can never claim a tape.

#### Acceptance Criteria

1. `FR-LINK-001` THE SYSTEM SHALL create every link token (`/t/`, `/r/`, `/h/`, `/g/`, `/s/`) from 128 random bits, base64url-encoded (22 chars), and store only its SHA-256 hash.
2. `FR-LINK-002` THE SYSTEM SHALL never change state on a `GET` of any link page; all claims, verifications and joins SHALL be `POST`s triggered by a human tap.
3. `FR-LINK-010` THE SYSTEM SHALL expire pass invites 7 days after creation, and ghost links 30 days after creation.

### Requirement 2: Previews that look right in a chat

**User Story:** As a player passing the tape, I want the preview in my friend's chat to be a clean card with no
names, so that it reads "You've been cursed. 7 days." even when the image can't render.

#### Acceptance Criteria

1. `FR-LINK-003` THE SYSTEM SHALL serve server-rendered `og:title`, `og:description`, `og:image` (absolute URL), `og:url`, `og:type` and `twitter:card=summary_large_image` for `/t/[token]` and `/r/[token]`.
2. `FR-LINK-004` THE SYSTEM SHALL render OG images at 1200×630, PNG or JPEG, ≤ 300 KB, served with `Cache-Control: public, max-age=31536000, immutable`.
3. `FR-LINK-005` THE SYSTEM SHALL keep OG copy generic and free of personal data: the tape card reads "You've been cursed. 7 days." with the tape counter; the ghost card reads "Someone remembered you 🕯".
4. `FR-LINK-011` IF an OG image fails to render, THEN THE SYSTEM SHALL serve a static fallback card of the same size.

### Requirement 3: Pass the tape in one tap

**User Story:** As a cursed player, I want Pass the tape to open my best share option with the message ready,
so that passing to a friend takes one tap and my name stays off the server.

#### Acceptance Criteria

1. `FR-LINK-006` WHEN the player taps Pass the tape, THE SYSTEM SHALL create one invite via `POST /api/curse/pass` and open, in order of availability: the Web Share API, `https://wa.me/?text=` with prefilled copy + link, Copy link, and `sms:`.
2. `FR-LINK-007` THE SYSTEM SHALL append `#f=<urlencoded display name>` to a pass link only when the sender has set a display name locally, and SHALL never send that fragment to the server.
3. `FR-LINK-008` WHERE the Contact Picker API is available (Android Chrome), THE SYSTEM MAY let the player pick the recipient's name to label the pass locally; the name SHALL stay in IndexedDB.
4. `FR-LINK-009` THE SYSTEM SHALL keep `wa.me` prefilled text under 2,000 characters.

### Requirement 4: A little candle for the ghost

**User Story:** As a player reaching out to my ghost, I want to add a little candle to my message, so that they
land on a warm page that tells them someone remembered them, and nothing more.

#### Acceptance Criteria

1. `FR-GHOST-001` WHEN a `summoned` or `lifted` player toggles Add a little candle to my message, THE SYSTEM SHALL create a remembered link via `POST /api/ghost-link` (max 3 per node) and append it to the opener.
2. `FR-GHOST-002` THE SYSTEM SHALL render `/r/[token]` as a warm candle page that shows no sender text, no sender identity beyond the first name the sender chose to put in the fragment, and no request for the ghost's data.

### Requirement 5: The ghost answers on their own terms

**User Story:** As a ghost who opened a remembered link, I want to light the candle, say it made my day, join or
say not now, so that I answer how I choose and a later tap never undoes a warmer one.

#### Acceptance Criteria

1. `FR-GHOST-003` WHEN the ghost first taps Light the candle on `/r/[token]`, THE SYSTEM SHALL call `POST /api/ghost-link/verify` with `response='none'` and set `verified_at` (verification level L1).
2. `FR-GHOST-004` WHEN the ghost taps It made my day, THE SYSTEM SHALL set `response='heart'` (L2b, verified reply) and notify the sender in-app (`ghost_lit` whisper when the sender has a Haunt; otherwise the curse screen candle turns green on next visit).
3. `FR-GHOST-005` WHEN the ghost taps Join, THE SYSTEM SHALL create an anonymous session, a node with `edge='ghost'` and `parent_id` = the sender's node, set `response='joined'` (L3), and offer the ghost their own tape and The Haunt.
4. `FR-GHOST-006` WHEN the ghost taps Not now, THE SYSTEM SHALL record `response='not_now'` and show a kind close screen with no further prompts.
5. `FR-GHOST-009` THE SYSTEM SHALL make `POST /api/ghost-link/verify` idempotent: repeated taps keep the strongest response (`joined` > `heart` > `none`; `not_now` never overwrites `heart` or `joined`).
