# Requirements Document: `whispers-inbox`

## Introduction

Whispers are the quiet, in-app notes of The Haunt: a bond formed, your turn, a plan rising, a candle flickering, a
reminder about your tape. This spec covers creating one whisper per §8.7 trigger without duplicates, delivering it on
the player's private channel and in the inbox, the unread badge, deep links, 30-day retention, and the rule that
whispers never leave the app.

| | |
|---|---|
| Owner | A (B builds `WhisperBell`, `WhisperList`, `NeedsYouCard`) |
| Priority | P1 |
| Product spec | §5.10, §8.7, §12.3, §12.10, §13.3, §13.6 |
| Module doc | #[[file:docs/modules/whispers-inbox.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Whisper**: an in-app notification row holding ids and a kind only, never text. The text is rendered on the
  device from `packages/copy`.
- **Whisper kind**: one of `bond_request`, `bond_formed`, `your_turn`, `game_finished`, `polaroid_tagged`, `reaction`,
  `summon_new`, `summon_confirmed`, `candle_flickering`, `curse_reminder`, `ghost_lit`.
- **Subject**: what a whisper is about (a bond, room, Polaroid, summon or node), referenced by `ref_id`.
- **Dedupe bucket**: the per-kind extra key from §8.7 (for example a UTC hour for reactions, the day for curse
  reminders) that decides when a repeat counts as new.
- **`user:<id>`**: the player's private Realtime topic; only that player receives on it.

## Requirements

### Requirement 1: One whisper per event, delivered privately

**User Story:** As a friend back in touch, I want a single quiet note when something in The Haunt needs me, so that I
don't miss my turn or a rising plan, and I'm never nagged twice for the same thing.

#### Acceptance Criteria

1. `FR-WHISPER-001` THE SYSTEM SHALL create a whisper for each `whisper_kind` trigger in §8.7 and deliver it on channel `user:<id>` (`whisper_new`) and via `GET /api/whispers`.
2. `FR-WHISPER-002` THE SYSTEM SHALL deduplicate whispers by `(recipient, kind, subject_id, dedupe_bucket)`.

### Requirement 2: Read and follow

**User Story:** As a player opening The Haunt, I want to see how many whispers are unread and jump straight to what each
one is about, so that catching up takes one tap.

#### Acceptance Criteria

1. `FR-WHISPER-003` THE SYSTEM SHALL show an unread badge on the Haunt tab and mark whispers read via `POST /api/whispers/read`.
2. `FR-WHISPER-005` THE SYSTEM SHALL deep-link every whisper to its subject (room, profile, Polaroid, summon or curse).

### Requirement 3: Short-lived and in-app only

**User Story:** As a player, I want whispers to stay inside the app and disappear after a month, so that Seven Days
never chases me by email, SMS or push and keeps as little about me as it can.

#### Acceptance Criteria

1. `FR-WHISPER-004` THE SYSTEM SHALL delete whispers 30 days after creation.
2. `FR-WHISPER-006` THE SYSTEM SHALL never deliver whispers outside the app (no email, SMS or push) in the MVP.
