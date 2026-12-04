# Requirements Document: `game-since-we-last-spoke`

## Introduction

Since We Last Spoke is the catch-up game: each friend writes three things that happened since they last talked,
two true and one fib, and the other guesses the fib. It is end-to-end encrypted on the shared engine, and the
reveal hands the conversation to WhatsApp. It is on the never-cut list (§20.4): the one game that always ships.

| | |
|---|---|
| Owner | C |
| Priority | P1 |
| Product spec | §5.14 (FR-G-SWLS), §9.3, §24.3 |
| Module doc | #[[file:docs/modules/game-since-we-last-spoke.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Statement**: one of the three things a seat writes (3–120 characters).
- **Fib**: the one untrue statement; each seat marks exactly one by index (0, 1 or 2).
- **Seal**: encrypt a payload on the device and submit it; the other seat can't see it until both have sealed.
- **Reveal**: the phase where both seats' statements, fibs and guesses are shown and scored.
- **Prompt chip**: a starter idea from the 48-starter deck, shown while writing.

## Requirements

### Requirement 1: A sealed round of three statements

**User Story:** As a friend catching up, I want to write three things and mark my fib before my friend sees anything,
so that the guessing is fair.

#### Acceptance Criteria

1. `FR-G-SWLS-001` THE SYSTEM SHALL run Since We Last Spoke as `sealed_rounds` with phases `write → guess → reveal` (§9.3).
2. `FR-G-SWLS-002` THE SYSTEM SHALL require exactly 3 statements of 3–120 characters and exactly one fib index per seat (validated on the client before encryption).

### Requirement 2: Score fairly, then keep talking

**User Story:** As a player at the reveal, I want both phones to agree on the score and a quick way to ask about a
true statement, so that the game turns into a real conversation.

#### Acceptance Criteria

1. `FR-G-SWLS-003` THE SYSTEM SHALL score +1 for catching the other's fib and +1 when your fib fooled them, computed identically on both clients from decrypted data.
2. `FR-G-SWLS-004` WHEN the reveal shows, THE SYSTEM SHALL offer Tell me more on each true statement, opening WhatsApp with "WAIT. You {statement}?? Tell me everything."

### Requirement 3: Help with what to write

**User Story:** As a player staring at an empty box, I want a few starter ideas that fit where I live, so that
writing three things takes seconds.

#### Acceptance Criteria

1. `FR-G-SWLS-005` THE SYSTEM SHALL offer prompt chips from the 48-starter deck, filtered by locale.
