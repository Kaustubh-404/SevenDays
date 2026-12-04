# Requirements Document: `safety-consent`

## Introduction

Seven Days asks people to reach out to someone they've drifted from, so it has to protect both sides: the
player, and the ghost who never asked for a tape. This spec covers the 18+ gate, the ghost-safety line, the
rule that no stranger's free text reaches anyone, "This was unwanted" on the remembered-link page, crisis
resources and the rate limits. FR-SAFE-004 (block), FR-SAFE-005 (reports) and FR-SAFE-008 (reserved handles)
are specified in `haunt-profiles-bonds`.

| | |
|---|---|
| Owner | A (B builds the UI pieces: `AgeCheckbox`, safety line, report sheets) |
| Priority | P0 |
| Product spec | §5.17, §5.4 (FR-GHOST-007/008), §15.2, §15.6, §15.9, §15.10 |
| Module doc | #[[file:docs/modules/safety-consent.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Ghost**: someone the player drifted from. Named only on the device.
- **Remembered link**: a `/r/[token]` candle link the sender may add to the opener for the ghost.
- **Bond**: a mutual friendship in The Haunt (both sides accepted). Only bonds see each other's free text.
- **Unwanted contact**: a `reports` row with `target_type='node'` and `reason='unwanted_contact'`, filed by
  the ghost from `/r/[token]`.
- **Crisis lines**: Tele-MANAS 14416 (India) and 988 (US), shown on `/about#safety`.

## Requirements

### Requirement 1: Adults only

**User Story:** As the product owner, I want every tape and every Haunt to start with a self-declared 18+
confirmation, so that Seven Days stays an adults-only product.

#### Acceptance Criteria

1. `FR-SAFE-001` THE SYSTEM SHALL require a self-declared 18+ confirmation before claiming or starting any tape and before claiming a Haunt.

### Requirement 2: Pick a ghost who would want to hear from you

**User Story:** As a player about to name my ghost, I want a plain reminder of who is not a ghost, so that I
never use the tape to reach someone who asked for space.

#### Acceptance Criteria

1. `FR-SAFE-002` THE SYSTEM SHALL show the ghost-safety line before naming a ghost: "Not for someone who cut you off. If they asked for space, choose someone else." with a required checkbox.

### Requirement 3: The ghost stays in control

**User Story:** As someone who received a remembered link, I want no message from a stranger and a one-tap way
to say it was unwanted, so that unwanted contact stops without my revealing anything.

#### Acceptance Criteria

1. `FR-SAFE-003` THE SYSTEM SHALL never deliver free text written by one person to someone who is not their bond (the ghost page shows no sender text).
2. `FR-GHOST-007` THE SYSTEM SHALL offer This was unwanted on `/r/[token]`; WHEN tapped, THE SYSTEM SHALL file a `reports` row (`unwanted_contact`) against the sender's node.
3. `FR-GHOST-008` IF a node receives 2 `unwanted_contact` reports, THEN THE SYSTEM SHALL disable ghost-link creation for that player for 30 days.

### Requirement 4: Help is one tap away

**User Story:** As a player going through something hard, I want crisis lines linked from the forgiven screen
and from any report, so that I can talk to someone right now.

#### Acceptance Criteria

1. `FR-SAFE-006` THE SYSTEM SHALL show crisis resources on `/about#safety` (India: Tele-MANAS 14416; US: 988) and link to them from the forgiven screen and the report flow.

### Requirement 5: Limits against abuse

**User Story:** As the on-call developer, I want every write path rate-limited, so that one script can't flood
claims, links, drafts or uploads.

#### Acceptance Criteria

1. `FR-SAFE-007` THE SYSTEM SHALL enforce the rate limits in §15 (claims, roots, passes, ghost links, drafts, searches, requests, uploads, moves).
