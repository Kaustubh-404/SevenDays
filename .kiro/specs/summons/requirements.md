# Requirements Document: `summons`

## Introduction

A summon is a plan between bonds: a few time options that members vote on, confirmed when everyone says yes or
when the creator picks one, and raised again every week until it happens or fades. This spec covers creating,
voting, confirming, rising, expiring and cancelling summons, the `/s/[token]` vote link and the calendar and
WhatsApp hand-off.

| | |
|---|---|
| Owner | A (data, routes, rise job) + B (UI, client-generated `.ics`) |
| Priority | P2 |
| Product spec | §5.12, §8.9, §10.5.7, §12.5, §13.4 |
| Module doc | #[[file:docs/modules/summons.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Summon**: a plan with a kind (`call`, `meet`, `game_night` or `watch`), a title and 2–4 time options.
- **Member**: the creator or an invitee. Invitees are active bonds of the creator.
- **Option**: a start time stored in UTC, with a duration in minutes.
- **Rise**: the weekly `summon_new` whisper that brings an open summon back up; at most 3.
- **Vote link**: `/s/[token]`, which opens the vote screen for members only.

## Requirements

### Requirement 1: Propose a plan

**User Story:** As one of a group of friends back in touch across cities and time zones, I want to offer a few
times to the bonds I choose, so that we can find a slot that works for everyone.

#### Acceptance Criteria

1. `FR-SUMMON-001` WHEN a player creates a summon (`POST /api/summons`), THE SYSTEM SHALL require a kind, a title (≤ 60 chars), 1–5 invitees from the creator's active bonds, and 2–4 future time options.
2. `FR-SUMMON-002` THE SYSTEM SHALL store option times in UTC with a duration (default 60 min) and render them in each viewer's time zone (`players.tz`, else browser).

### Requirement 2: Vote and confirm

**User Story:** As a summon member, I want to vote on each time from a link and have the plan confirm itself
once we all say yes, so that nobody has to chase replies and the time lands in my calendar.

#### Acceptance Criteria

1. `FR-SUMMON-003` WHEN a member votes (`POST /api/summons/[id]/vote`), THE SYSTEM SHALL record `yes`, `maybe` or `no` per option per member, editable until confirmation.
2. `FR-SUMMON-004` WHEN every member (creator included) has voted `yes` on the same option, THE SYSTEM SHALL auto-confirm the earliest such option.
3. `FR-SUMMON-005` WHEN the creator taps Confirm on any option (`POST /api/summons/[id]/confirm`), THE SYSTEM SHALL confirm it regardless of votes.
4. `FR-SUMMON-006` WHEN a summon is confirmed, THE SYSTEM SHALL send `summon_confirmed` whispers, offer a client-generated `.ics` file, and offer a prefilled WhatsApp message to the group.
5. `FR-SUMMON-010` THE SYSTEM SHALL offer a `/s/[token]` link that opens the vote screen for members (it never grants membership to non-members).

### Requirement 3: Rise, expire, cancel

**User Story:** As the creator, I want an unanswered plan to come back a few times and then fade, and to be able
to cancel it, so that plans neither vanish silently nor nag forever.

#### Acceptance Criteria

1. `FR-SUMMON-007` WHILE a summon is `open`, THE SYSTEM SHALL "rise" it every 7 days with a `summon_new` whisper ("This plan is rising again 🧟"), at most 3 times; 7 days after the third rise THE SYSTEM SHALL set it `expired`.
2. `FR-SUMMON-008` IF all options of an open summon are in the past, THEN THE SYSTEM SHALL ask the creator to add new options on next visit, and SHALL not allow votes on past options.
3. `FR-SUMMON-009` THE SYSTEM SHALL let the creator cancel a summon (`POST /api/summons/[id]/cancel`) and notify members in-app.
