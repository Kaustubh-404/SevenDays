# Requirements Document: `tape-and-countdown`

## Introduction

The tape is the first thing a cursed person sees: a 15-second VHS clip on `/t/[token]` that says who passed it,
what day it is and what cures it. This spec covers the tape player, its calm and accessible variants, the
7-day countdown, optional reminders and the forgiven screen after a lapse. The curse lifecycle behind them is
specified in `curse-chain-core`.

| | |
|---|---|
| Owner | B |
| Priority | P0 (FR-TAPE-012 is P2) |
| Product spec | §5.2, §5.18, §6.4, §13.8, §17.2.2, §17.6–§17.9 |
| Module doc | #[[file:docs/modules/tape-and-countdown.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Tape**: one curse as a person experiences it: the link, the VHS video, the 7-day countdown.
- **OSD**: the on-screen display text over the video (tape counter, day label), set in VT323.
- **Tape counter**: the chain depth of the node, shown on the OSD.
- **Calm tape**: a player setting that swaps glitches for a static frame and soft fades; it also follows
  `prefers-reduced-motion`.
- **Forgiven**: the `lapsed` state, shown with a grey candle. Never doomed.
- **Rewind**: one extra 7 days after a lapse (`rewinds_used` 0 → 1).

## Requirements

### Requirement 1: Watch the tape

**User Story:** As someone a friend just passed a tape to, I want a short tape that plays at once and tells me
who sent it and what day it is, so that I understand the curse in 15 seconds.

#### Acceptance Criteria

1. `FR-TAPE-001` THE SYSTEM SHALL render the tape as a baked VHS video (MP4 H.264 + WebM, ≤ 15 s, ≤ 2.5 MB each) with a poster frame, muted `autoplay playsinline loop` preview before interaction.
2. `FR-TAPE-002` WHEN the player taps INSERT TAPE, THE SYSTEM SHALL restart the video from 0 with sound unlocked (Web Audio context resumed inside the tap handler).
3. `FR-TAPE-003` THE SYSTEM SHALL overlay dynamic text on the video in the DOM (not burned in): the tape counter (chain depth), "DAY 1 OF 7", and "from {curserName}" when the URL fragment carries `#f=`.
4. `FR-TAPE-004` THE SYSTEM SHALL show captions for all spoken or written tape content, on by default, toggleable.
5. `FR-TAPE-007` THE SYSTEM SHALL let the player skip the tape after 5 s.
6. `FR-TAPE-012` THE SYSTEM SHALL lazy-load any WebGL/Pixi CRT pass and SHALL fall back to the baked video if it fails to load within 2 s.

### Requirement 2: Safe for every eye

**User Story:** As a player who is sensitive to flashing or motion, I want a calm tape and a hard limit on
flashes, so that the tape never hurts to watch.

#### Acceptance Criteria

1. `FR-TAPE-005` WHILE `prefers-reduced-motion: reduce` is set, or Calm tape is on, THE SYSTEM SHALL replace glitch effects with a static frame and a soft fade, with no flashing.
2. `FR-TAPE-006` THE SYSTEM SHALL never flash more than 3 times in any 1-second period (WCAG 2.3.1).
3. `FR-A11Y-004` THE SYSTEM SHALL respect `prefers-reduced-motion` across the app (tape, lift sequence, Spread animations, reveals).

### Requirement 3: A countdown that keeps time, not score

**User Story:** As a cursed player, I want a gentle countdown and reminders I can choose, so that I remember to
reach out without feeling threatened.

#### Acceptance Criteria

1. `FR-TAPE-008` WHILE a curse is active, THE SYSTEM SHALL display a countdown ("6 days 4 hours left") on `/curse` and `/`, never in red, never with a skull.
2. `FR-TAPE-009` THE SYSTEM SHALL offer Add reminders to calendar (`GET /api/calendar/[nodeId].ics`, alarms on days 1, 3 and 6 at 19:00 local) and Remind me on WhatsApp (a prefilled message to self), both optional.
3. `FR-TAPE-010` WHEN a player returns on days 1, 3 or 6 with an unlifted curse, THE SYSTEM SHALL show the in-app reminder copy for that day (§6.4) once per day.

### Requirement 4: Day 7 is forgiven

**User Story:** As a player whose 7 days ran out, I want a kind screen with a way back, so that missing the
deadline never feels like a punishment.

#### Acceptance Criteria

1. `FR-TAPE-011` WHEN a node lapses, THE SYSTEM SHALL show the "forgiven" screen: grey candle, "The tape forgives you. Nothing bad happens. Promise.", Rewind (if available) and Start fresh.

### Requirement 5: Readable and reachable

**User Story:** As a player with low vision or large system text, I want strong contrast, big tap targets and
text that zooms, so that I can use every tape screen.

#### Acceptance Criteria

1. `FR-A11Y-001` THE SYSTEM SHALL meet WCAG 2.2 AA contrast for all text (≥ 4.5:1; ≥ 3:1 for large text and UI glyphs).
2. `FR-A11Y-005` THE SYSTEM SHALL keep tap targets ≥ 44×44 px and support 200% text zoom without loss of content.
