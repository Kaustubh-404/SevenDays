# Requirements Document: `ai-opener-drafting`

## Introduction

The hardest part of reaching out is the first line. Once a player has named their ghost, Seven Days offers
three short openers to start from, drafted by Claude on the server from a few chips and a redacted memory, so
the ghost's name never leaves the phone. This spec covers the request, redaction and re-insertion, the model
call, validation, the template fallback, the modes and the cost limits. FR-AI-010 (the "cached example" label
on `/demo`) is specified in `demo-mode`.

| | |
|---|---|
| Owner | C |
| Priority | P0 |
| Product spec | §5.5, §10.5.2, §14, §16.9 |
| Module doc | #[[file:docs/modules/ai-opener-drafting.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Opener**: a suggested first message to the ghost. The player picks one, edits it and sends it themselves.
- **Chips**: the draft inputs: how you know them, roughly how long it's been, one memory hint, language, tone.
- **`{friend}`**: the placeholder that replaces the ghost's name on the device before any request.
- **Template**: a hand-written opener from the local deck, used whenever the model can't be.
- **`DRAFT_MODE`**: `live` (call the model), `mock` (deterministic fixtures) or `off` (templates only).

## Requirements

### Requirement 1: Help without the name leaving the phone

**User Story:** As a player who has just named my ghost, I want help with the first line while their name stays
on my phone, so that I can start the hardest message safely.

#### Acceptance Criteria

1. `FR-AI-001` WHEN the player has named a ghost and picked chips (how you know them, roughly how long it's been, one memory hint, language, tone), THE SYSTEM SHALL request 3 openers via `POST /api/draft`.
2. `FR-AI-002` THE SYSTEM SHALL replace the ghost's name and any typed name-like token with `{friend}` on the device before the request, and SHALL show the exact outgoing payload under What leaves your phone.
3. `FR-AI-008` WHEN the player picks an opener, THE SYSTEM SHALL re-insert the ghost's name locally and let the player edit the text freely before sending.

### Requirement 2: Three openers worth sending

**User Story:** As a player staring at an empty chat, I want three short openers in my language and tone, none
guilt-tripping or spooky, so that one of them sounds like something I'd send.

#### Acceptance Criteria

1. `FR-AI-003` THE SYSTEM SHALL call the Claude API server-side only (`claude-opus-5-5`, `effort: "low"`, structured output) and SHALL never expose the API key to the client.
2. `FR-AI-004` THE SYSTEM SHALL return exactly 3 openers, each 40–300 characters, each labelled with a tone (`light`, `warm`, `funny`), in the requested language (English, Hinglish, Hindi).
3. `FR-AI-005` THE SYSTEM SHALL validate every opener: no URLs, no phone numbers, no guilt phrases, no curse-as-threat, no death language, no religious or black-magic terms; failing openers are replaced by templates.

Spec decision #2 overrides the FR-AI-004 wording: tones are `warm`, `funny` and `nostalgic`; `{friend}` appears
at most once (often not at all); length is 40–280 characters, 230 with a candle link.

### Requirement 3: Never stuck at the drafting step

**User Story:** As a player on a day the AI is down or slow, I want openers anyway, so that drafting never
blocks my lift.

#### Acceptance Criteria

1. `FR-AI-006` IF the AI call fails, times out after 6 s, refuses, or the daily budget is spent, THEN THE SYSTEM SHALL return 3 template openers from the local deck, labelled "template", within 200 ms.
2. `FR-AI-009` THE SYSTEM SHALL support a `DRAFT_MODE=mock` environment that returns deterministic fixtures, for tests and for the demo path when the key is absent.

### Requirement 4: Costs stay capped

**User Story:** As the product owner, I want per-player limits, a global daily cap and a monthly spend cap, so
that the AI bill can't run away.

#### Acceptance Criteria

1. `FR-AI-007` THE SYSTEM SHALL rate-limit drafting to 10 requests per player per hour and 2,000 per day globally.
2. `FR-OPS-004` THE SYSTEM SHALL enforce a monthly spend cap on the Claude API key and a global daily draft cap.

Spec decision #3 sets the per-player limits to 8 per hour and 20 per day (stricter; satisfies "≤ 10"), with the
global cap at 2,000 per day.
