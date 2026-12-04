# Requirements Document: `demo-mode`

## Introduction

`/demo` is the 60-second, no-login path for a first-time visitor on a laptop: tape, ghost, AI openers, a reply from
the Demo Ghost bot, one game round, your candle on the real Spread and a peek at a demo Haunt. This spec covers the
beats, the demo nodes and their labels, the read-only demo Haunt, the fallbacks when AI or Realtime is off, and the
step from the demo to a real tape.

| | |
|---|---|
| Owner | B (UI) + A (data) |
| Priority | P0 skeleton / P1 full |
| Product spec | §5.15, §12.12, §17.3, §22.2, §24.3 |
| Module doc | #[[file:docs/modules/demo-mode.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Beat**: one step of the §17.3 beat sheet, each with a time budget and a **Next ▶** button.
- **Demo Ghost**: Kavya, a client-side bot, always labelled **DEMO GHOST · bot**.
- **Demo node**: a node created by `POST /api/curse/demo` (`edge='demo'`, `is_demo=true`). Never counted.
- **Demo reel**: the separate, hollow, dotted part of The Spread where demo nodes are drawn.
- **Demo Haunt**: the read-only fixture Haunt shown in the last beat, labelled DEMO.
- **Cached example**: a pre-generated opener shipped with the page, shown when the AI is off.

## Requirements

### Requirement 1: The whole loop in 60 seconds

**User Story:** As a first-time visitor on a laptop with 60 seconds and no phone, I want to see the whole loop end to
end without logging in, using only my keyboard if I choose, so that I understand Seven Days before I curse anyone.

#### Acceptance Criteria

1. `FR-DEMO-001` THE SYSTEM SHALL serve `/demo`, completing tape → ghost name (local) → AI openers with the payload preview → DEMO GHOST reply → one Since We Last Spoke round → your candle on the real Spread, in ≤ 60 s on a laptop without login.
2. `FR-A11Y-002` THE SYSTEM SHALL be fully operable by keyboard on laptop widths, with visible focus and logical focus order on `/demo`.

### Requirement 2: Demo data is labelled and kept apart

**User Story:** As a visitor, I want every bot and demo element clearly labelled and my demo candle kept on its own
reel, so that I never mistake a fixture for a real person and the real counts stay true.

#### Acceptance Criteria

1. `FR-DEMO-002` THE SYSTEM SHALL create demo nodes via `POST /api/curse/demo` with `edge='demo'`, `is_demo=true`, under the demo reel, rate-limited to 20 per hour per IP.
2. `FR-DEMO-003` THE SYSTEM SHALL label every bot or demo element with a visible DEMO GHOST · bot or DEMO badge.

### Requirement 3: A peek at The Haunt

**User Story:** As a visitor at the end of the demo, I want to see what The Haunt looks like with friends in it, so
that I know what keeping in touch looks like after the curse lifts.

#### Acceptance Criteria

1. `FR-DEMO-004` THE SYSTEM SHALL show a read-only demo Haunt (fixture JSON: 5 bonds in all candle states, 6 Polaroids from CC0 or our own illustrations, one open summon), clearly labelled DEMO.

### Requirement 4: The demo never breaks

**User Story:** As a visitor, I want the demo to work even when the AI or the live feed is down, so that I always
reach the end.

#### Acceptance Criteria

1. `FR-DEMO-006` THE SYSTEM SHALL keep the demo path working with AI off (cached example drafts) and Realtime off (polling).
2. `FR-AI-010` THE SYSTEM SHALL label pre-generated demo drafts on `/demo` as "cached example".

### Requirement 5: From the demo to a real tape

**User Story:** As a visitor who liked what they saw, I want to start a real tape straight from the end of the demo, so
that I can curse a real friend without starting over.

#### Acceptance Criteria

1. `FR-DEMO-005` THE SYSTEM SHALL let the visitor start a real tape from `/demo` (Curse a real friend), which creates a real root node.
