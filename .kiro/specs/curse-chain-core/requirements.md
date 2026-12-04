# Requirements Document: `curse-chain-core`

## Introduction

The curse is the door into Seven Days. A friend passes you a tape, you have 7 days, and the only cure is to
reach out to someone you have drifted from. This spec covers the server-side lifecycle of one curse (a
**node**), the forest of nodes it forms, invite claiming, the 5-minute sweep and keep-alive.

| | |
|---|---|
| Owner | A (data, reducers, routes); B builds the `/curse` screens |
| Priority | P0 |
| Product spec | §5.1, §5.19, §6, §10.5.1, §10.5.3, §12.2, §12.7, §13.2, §13.5, §16.5 |
| Module doc | #[[file:docs/modules/curse-chain-core.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Node**: the server record of one person's curse. Nodes form a forest (roots have no parent).
- **Pass invite**: a one-time `/t/[token]` link that creates a child node when claimed.
- **Active state**: `received`, `warmed`, `summoned` or `rewound`.
- **Ghost**: someone the player drifted from. Named only on the device; the server sees the event `summon`.
- **Lift**: ending a curse by confirming **I sent it**.
- **Sweep**: `POST /api/cron/sweep`, run every 5 minutes by pg_cron.

## Requirements

### Requirement 1: Accept a tape

**User Story:** As someone a friend just passed a tape to, I want to accept it in one tap without an account,
so that my 7 days start straight away.

#### Acceptance Criteria

1. `FR-CURSE-001` WHEN a person taps INSERT TAPE on `/t/[token]` and has no session, THE SYSTEM SHALL create an anonymous Supabase session before any state change.
2. `FR-CURSE-002` WHEN an anonymous player confirms the 18+ statement and taps Accept the tape, THE SYSTEM SHALL call `POST /api/curse/claim` with the invite token and create exactly one `nodes` row with `edge='pass'`, `parent_id` = the inviting node, `depth` = parent depth + 1, `state='received'`, `deadline_at = cursed_at + 7 days`.
3. `FR-CURSE-003` THE SYSTEM SHALL claim a pass invite atomically, so that two concurrent claims of the same token produce exactly one node; the loser receives `409 already_claimed`.

### Requirement 2: Refuse claims that would break the forest

**User Story:** As the product owner, I want bad claims refused with a kind next step, so that the chain stays a
clean tree and nobody gets stuck on a dead link.

#### Acceptance Criteria

1. `FR-CURSE-004` IF an invite is already claimed, revoked or expired, THEN THE SYSTEM SHALL show "This tape already found its person" and offer Start your own tape (`POST /api/curse/root`).
2. `FR-CURSE-005` IF the claiming player already has an active curse (`state in ('received','warmed','summoned','rewound')`), THEN THE SYSTEM SHALL refuse the claim with `409 already_cursed`, leave the invite `open`, and show "Finish your own tape first — then come back to this link."
3. `FR-CURSE-006` IF the claiming player created the invite, THEN THE SYSTEM SHALL refuse with `422 self_claim` ("You can't curse yourself. Send it to a friend.").
4. `FR-CURSE-007` IF the claiming player appears anywhere in the inviting node's ancestor path, THEN THE SYSTEM SHALL refuse the pass edge and offer a fresh root instead (no cycles in the forest).
5. `FR-CURSE-008` WHEN a player starts their own tape from `/` or a dead link, THE SYSTEM SHALL create a root node (`edge='root'`, `parent_id=null`, `depth=0`), limited to 1 root per player per 24 h.

### Requirement 3: Pass, name the ghost, reach out, lift

**User Story:** As a cursed player, I want a short, ordered path (pass one friend, name my ghost, send the
message myself), so that the curse lifts only when I have actually reached out.

#### Acceptance Criteria

1. `FR-CURSE-009` WHILE a node is `received`, THE SYSTEM SHALL require exactly one pass invite to be created and confirmed sent ("I passed it") before the ghost step unlocks; this transitions the node to `warmed`.
2. `FR-CURSE-010` THE SYSTEM SHALL allow at most 3 pass invites per node: pass 1 only in `received` (or `rewound` with `passes_used = 0`), passes 2–3 only in `lifted`.
3. `FR-CURSE-011` WHEN the player names a ghost on the device, THE SYSTEM SHALL send only the event `summon` (no name, no number) to `POST /api/curse/advance`, transitioning `warmed → summoned`.
4. `FR-CURSE-012` WHEN the player returns from the share sheet and taps I sent it, THE SYSTEM SHALL record `reached_out_at` and `lifted_at` and transition `summoned → lifted` (self-reported lift, decision D3).
5. `FR-CURSE-013` WHEN a node is lifted, THE SYSTEM SHALL play the lift sequence and offer passes 2 and 3 and the remembered link (if not already added).
6. `FR-CURSE-014` WHEN the player taps They replied, THE SYSTEM SHALL set `ghost_replied='yes'` (self-reported L2a); `not_yet` and `no` SHALL also be recordable and changeable until day 30.

### Requirement 4: Day 7 is forgiven, never doomed

**User Story:** As a player who ran out of time, I want to be forgiven and offered one rewind, so that missing
the deadline never feels like a punishment.

#### Acceptance Criteria

1. `FR-CURSE-015` WHEN `deadline_at` passes for a node in `received`, `warmed`, `summoned` or `rewound`, THE SYSTEM SHALL transition it to `lapsed` ("forgiven") within 5 minutes (sweep cron).
2. `FR-CURSE-016` WHEN a `lapsed` node with `rewinds_used = 0` taps Rewind, THE SYSTEM SHALL transition it to `rewound`, set `rewinds_used = 1` and a new `deadline_at = now + 7 days`, keeping earlier progress timestamps.
3. `FR-CURSE-017` IF a `lapsed` node has `rewinds_used = 1`, THEN THE SYSTEM SHALL show "Tape returned. Be kind, rewind." with Start fresh (new root), and SHALL NOT allow another rewind.
4. `FR-CURSE-018` WHEN a player taps Break the chain (always available), THE SYSTEM SHALL transition the node to `broken`, revoke its open invites, and never show it a reminder again.
5. `FR-CURSE-019` THE SYSTEM SHALL never send any message to any other person about a lapse, a break or a missed deadline.

### Requirement 5: Safe retries, honest clocks, resume anywhere

**User Story:** As a player on a flaky phone connection, I want retries to be harmless and my countdown to be
right, so that I never double-pass or lose my place.

#### Acceptance Criteria

1. `FR-CURSE-020` THE SYSTEM SHALL accept a client-generated `clientEventId` (UUID) on every curse POST and apply each `clientEventId` at most once (offline retries are safe).
2. `FR-CURSE-021` THE SYSTEM SHALL compute every deadline and countdown from server time; the client SHALL correct for clock skew using the server's `Date` response header.
3. `FR-CURSE-022` WHEN a player has an active node, THE SYSTEM SHALL resume them at the correct step of `/curse` on any visit to `/` or `/curse`.

### Requirement 6: Operations

**User Story:** As the on-call developer, I want a health check, a sweep and keep-alive pings, so that the free
tier never sleeps and deadlines are enforced on time.

#### Acceptance Criteria

1. `FR-OPS-001` THE SYSTEM SHALL expose `GET /api/health` that touches the database and returns `200 {"ok":true}` within 1 s.
2. `FR-OPS-002` THE SYSTEM SHALL run `POST /api/cron/sweep` every 5 minutes (pg_cron + pg_net, authenticated by `CRON_SECRET`): lapse curses, expire invites and rooms, rise summons, emit candle band whispers, purge expired content.
3. `FR-OPS-003` THE SYSTEM SHALL keep the production database awake on the free tier: health pings from at least two independent schedulers (Vercel cron, GitHub Actions, Railway cron), or a paid tier.
