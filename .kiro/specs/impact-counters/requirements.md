# Requirements Document: `impact-counters`

## Introduction

The public numbers are how Seven Days shows that people really reached out. This spec covers the single `stats` row
that database triggers keep current, the anonymised `GET /api/chain` projection with its live updates, keeping demo and
bot activity out of every count, and the script that snapshots the counters for the README and launch materials.

| | |
|---|---|
| Owner | A |
| Priority | P0 |
| Product spec | §5.6 (FR-SPREAD-001/004/007), §5.19 (FR-OPS-005), §6.5, §7.1, §7.4, §21.4, §21.5 |
| Module doc | #[[file:docs/modules/impact-counters.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Counter**: one public number defined in §7.4, held in the single `stats` row (`cursed`, `passed`, `reached_out`,
  `verified`, `replies_self`, `replies_verified`, `ghosts_joined`, `lifted`, `max_depth`, `bonds`, `games_finished`,
  `cities`).
- **Real node**: a node with `is_demo = false` whose player is not `is_bot`. Only real nodes and real players count.
- **Projection**: the anonymised, columnar view of every node served by `GET /api/chain` (§7.1 fields only).
- **Demo reel**: the separate, hollow, dotted part of The Spread where demo and bot nodes are drawn.
- **Self-reported reply**: the player tapped They replied (`ghost_replied = 'yes'`). **Verified reply**: the ghost
  answered through the remembered link (`heart` or `joined`).
- **Snapshot**: a JSON file in `evidence/numbers/` written by `pnpm stats:snapshot`.

## Requirements

### Requirement 1: An anonymised, live view of the chain

**User Story:** As a spreader, I want to watch the chain I helped start grow in public without anyone being named, so
that passing the tape feels part of something real and nobody is exposed.

#### Acceptance Criteria

1. `FR-SPREAD-001` THE SYSTEM SHALL serve an anonymised projection of all nodes via `GET /api/chain` (fields in §7.1 only) and live updates on channel `spread`.

### Requirement 2: Counters that mean what they say

**User Story:** As a first-time visitor reading The Spread, I want every counter to follow one published definition,
with self-reported and verified replies kept apart, so that I can trust the numbers.

#### Acceptance Criteria

1. `FR-SPREAD-004` THE SYSTEM SHALL show counters exactly as defined in §7.4, with self-reported and verified replies shown separately.

### Requirement 3: Demo activity never counts

**User Story:** As the team, I want demo visits kept on their own reel and out of every count, so that demo traffic
never inflates the real numbers.

#### Acceptance Criteria

1. `FR-SPREAD-007` THE SYSTEM SHALL draw demo nodes in a separate, hollow, dotted "demo reel" and exclude them from every counter.

### Requirement 4: Numbers are generated, never typed

**User Story:** As the team writing the README and launch materials, I want a script that snapshots the public counters
to a file, so that every number we quote comes from the system and is labelled self-reported or verified.

#### Acceptance Criteria

1. `FR-OPS-005` THE SYSTEM SHALL provide a script that snapshots the public counters to `evidence/numbers/<timestamp>.json` for the video and write-up.
