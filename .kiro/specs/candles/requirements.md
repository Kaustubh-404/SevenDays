# Requirements Document: `candles`

## Introduction

Every active bond has one candle: a flame from 0 to 100 that both members see, relit by real shared activity
and fading gently with silence (ADR-007). This spec covers the flame maths, relights and their caps, the
one-time Flickering whisper, the **Relight** button, and how candle states are worded and shown.

| | |
|---|---|
| Owner | A (B builds `CandleCard` / `CandleFlame`) |
| Priority | P1 |
| Product spec | §5.9, §8.6, §10.5.8, §12.7 (relight table) |
| Module doc | #[[file:docs/modules/candles.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Flame**: a bond's candle value, 0–100, stored as a continuous number; the UI shows `floor(flame)`.
- **Band**: Lit (≥ 70), Flickering (≥ 40), Embers (≥ 10), Ghosting (< 10).
- **Grace**: the 2 days after the last qualifying event during which the flame does not fall.
- **Relight**: a qualifying bond event that adds to the flame (§8.6 table), or the **Relight** button (+15).
- **Source ID**: the idempotency key of a bond event; the same `(kind, source_id)` applies once.
- **Band-entry whisper**: the single `candle_flickering` whisper sent when a bond drops from Lit to Flickering.

## Requirements

### Requirement 1: One shared flame

**User Story:** As a member of a bond, I want one candle that we both see the same way, so that neither of us is
shown a different story about the friendship.

#### Acceptance Criteria

1. `FR-CANDLE-001` THE SYSTEM SHALL compute each active bond's flame with exactly the algorithm in §8.6 (100 at formation; 2-day grace; −5 per day; relights capped at 100).
2. `FR-CANDLE-002` THE SYSTEM SHALL show the same flame value and state to both members of a bond at the same moment.

### Requirement 2: Relights from real activity

**User Story:** As a member of a bond, I want real shared moments, and a once-a-day **Relight**, to brighten the
candle without spam counting twice, so that the candle reflects what we actually do together.

#### Acceptance Criteria

1. `FR-CANDLE-003` WHEN a qualifying event occurs (§8.6 table), THE SYSTEM SHALL apply its relight once, honouring per-bond daily caps and idempotency on the event source ID.
2. `FR-CANDLE-006` WHEN a member taps Relight (`POST /api/bonds/[id]/relight`), THE SYSTEM SHALL open WhatsApp with a prefilled nudge and apply +15 at most once per bond per day.

### Requirement 3: Nudge kindly, show it plainly

**User Story:** As a player whose friendship has gone quiet, I want one kind nudge with something easy to do,
and a candle state I can read in words, so that I reach out again without feeling guilty.

#### Acceptance Criteria

1. `FR-CANDLE-004` WHEN a bond's flame first drops into Flickering after being Lit, THE SYSTEM SHALL send one `candle_flickering` whisper to each member with two actions: Play a 2-minute game and Summon a call.
2. `FR-CANDLE-005` THE SYSTEM SHALL never use shaming copy for candle states (no "you neglected", no "dying", no "dead").
3. `FR-CANDLE-007` WHILE a bond is in Ghosting, THE SYSTEM SHALL show the friend's avatar as a translucent ghost and offer Send them a tape (starts a new curse whose ghost is pre-labelled locally).
4. `FR-CANDLE-008` THE SYSTEM SHALL expose candle states to screen readers as text ("Candle with Meera: flickering, 62 of 100").
