# Requirements Document: `game-remember-when`

## Introduction

Remember When is the second catch-up game: two friends answer the same three prompts about a shared past, reveal
the answers side by side, and mark each pair as the same, close, or never happened. It runs end-to-end encrypted
on the shared engine, offers an opt-in Tender round, and turns a disagreement into a Memory Fight share card.

| | |
|---|---|
| Owner | C |
| Priority | P2 |
| Product spec | §5.14 (FR-G-RW), §9.5 |
| Module doc | #[[file:docs/modules/game-remember-when.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Prompt**: a deck item both seats answer; three per round. Prompt ids are plaintext (our content).
- **Tier**: the deck group a prompt comes from: Warm-up, Specific, Chaos or Tender.
- **Mark**: each seat's verdict on a revealed pair: Same, Close, or Never happened.
- **Tender round**: an optional fourth round of Tender-tier prompts.
- **Memory Fight**: a pair where either seat marked Never happened.

## Requirements

### Requirement 1: Rounds of shared prompts

**User Story:** As two friends remembering the same night differently, I want to answer the same prompts in secret
and then see both answers together, so that the reveal is the fun part.

#### Acceptance Criteria

1. `FR-G-RW-001` THE SYSTEM SHALL run Remember When as `sealed_rounds` with phases `answer → reveal → mark` over 3 prompts per round (§9.5).
2. `FR-G-RW-002` THE SYSTEM SHALL select prompts deterministically from the room seed so both seats see the same prompts.

### Requirement 2: Go deeper only together

**User Story:** As a player, I want tender prompts to appear only if we both said yes, so that neither of us is
pushed into a conversation we didn't choose.

#### Acceptance Criteria

1. `FR-G-RW-003` THE SYSTEM SHALL show Tender-tier prompts only after both seats have sealed "Go deeper? Yes".

### Requirement 3: Settle a Memory Fight

**User Story:** As a player whose friend swears something never happened, I want a card that shows both answers, so
that we can take the argument to the group chat.

#### Acceptance Criteria

1. `FR-G-RW-004` WHEN a pair is marked Never happened by either seat, THE SYSTEM SHALL offer a Memory Fight share card.
