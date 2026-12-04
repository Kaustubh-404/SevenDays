# Requirements Document: `game-trick-or-treat`

## Introduction

Trick or Treat is a quick trust game: over five rounds each player secretly chooses Treat or Trick, the choices are
revealed together and scored, and a shared trust meter rises or falls. It runs on the shared engine as a
server-authoritative `sealed_rounds` game and ends with a verdict that can be shared on WhatsApp.

| | |
|---|---|
| Owner | C |
| Priority | P2 |
| Product spec | §5.14 (FR-G-TOT), §9.6 |
| Module doc | #[[file:docs/modules/game-trick-or-treat.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Treat / Trick**: the two choices (cooperate / defect).
- **Payoff table**: Treat/Treat 3/3, Treat/Trick 0/5, Trick/Treat 5/0, Trick/Trick 1/1.
- **Trust meter**: a shared value from 0 to 100, starting at 50, drawn as a candle.
- **Verdict**: the closing line chosen from the final trust meter.

## Requirements

### Requirement 1: Five sealed rounds

**User Story:** As two friends testing each other, I want to choose in secret and see both choices only together,
so that every reveal is a genuine surprise.

#### Acceptance Criteria

1. `FR-G-TOT-001` THE SYSTEM SHALL run Trick or Treat as `sealed_rounds`, 5 rounds, server-authoritative, with the payoff table in §9.6.
2. `FR-G-TOT-002` THE SYSTEM SHALL keep each round's choices hidden from the other seat until both have sealed.

### Requirement 2: Trust meter and verdict

**User Story:** As a player at the end of the game, I want to see how much we trusted each other and a line I can
send, so that the result becomes something to talk about.

#### Acceptance Criteria

1. `FR-G-TOT-003` THE SYSTEM SHALL compute and show a trust meter (0–100) and end with a verdict and a WhatsApp share line.
