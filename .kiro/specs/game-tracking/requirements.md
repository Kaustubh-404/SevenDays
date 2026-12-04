# Requirements Document: `game-tracking`

## Introduction

Tracking is the stretch co-op game: two players steady a drifting tape together, one on horizontal hold and one on
vertical tracking, and each sees only the effect of the other's dial, so they have to talk. It runs in real time
over the room channel and stores nothing. It ships only behind the `tracking` flag.

| | |
|---|---|
| Owner | C |
| Priority | S (stretch; only if every P2 item is green) |
| Product spec | §5.14 (FR-G-TRACK), §9.7, §12.10 |
| Module doc | #[[file:docs/modules/game-tracking.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Tape**: one of the 3 rounds of a session; each has a drifting target.
- **Dial**: a seat's control. Seat 0 owns horizontal hold, seat 1 vertical tracking.
- **Window**: the band around the target both dials must stay inside.
- **Lock**: both dials inside the window for at least 1.5 s; a locked tape shows a frame question.
- **Timekeeper**: seat 0's client, which runs the lock detector on its own clock and broadcasts the result.

## Requirements

### Requirement 1: Live co-op that stores nothing

**User Story:** As two friends on a call, I want to steady the tape together in real time, so that we have a reason
to talk while we play, and nothing we do is kept.

#### Acceptance Criteria

1. `FR-G-TRACK-001` THE SYSTEM SHALL run Tracking as `realtime` over presence on `room:<id>` with 3 tapes, storing nothing (§9.7).

### Requirement 2: Play without a partner online

**User Story:** As a player with no friend free right now, I want to play with two hands on one keyboard or with a
bot partner, so that I can still try the game.

#### Acceptance Criteria

1. `FR-G-TRACK-002` THE SYSTEM SHALL offer a two-hands keyboard mode and a bot partner for solo play.
