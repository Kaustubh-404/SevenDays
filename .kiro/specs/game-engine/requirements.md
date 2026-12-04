# Requirements Document: `game-engine`

## Introduction

The Arcade gives reconnected friends something small to do together. This spec covers the one engine every game
plugs into: pure reducers in three room modes, room creation and joining, versioned moves, sealed projections,
end-to-end encryption for catch-up games, the client-only Kavya bot, and how rooms end, expire, rematch and feed
bonds.

| | |
|---|---|
| Owner | C (B builds `/arcade` and `/g/[token]` chrome, step 3.8) |
| Priority | P1 |
| Product spec | §5.13, §9.1, §9.2, §9.8, §10.5.5, §12.6, §13.4 |
| Module doc | #[[file:docs/modules/game-engine.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Room**: one game between two seats. Lifecycle `waiting → active → finished | abandoned | expired`.
- **Seat**: 0 is the creator, 1 the joiner.
- **Catch-up game**: an end-to-end encrypted game (Since We Last Spoke, Remember When). Its key travels only in the
  `#k=` fragment of the `/g/[token]` link.
- **Quick game**: a plaintext, server-authoritative game (Coffin Drop, Trick or Treat).
- **Sealed Envelope rule**: in `sealed_rounds`, nothing from a round is revealed until both seats have sealed it.
- **Projection**: what one seat is shown by `GET /api/rooms/[id]`.
- **Version**: a room counter that every accepted event increments by exactly 1.
- **Kavya**: the Demo Ghost bot, always labelled DEMO GHOST · bot.

## Requirements

### Requirement 1: One engine, pure reducers

**User Story:** As the developer adding games, I want every game to be a pure reducer plugged into one engine with
three modes, so that client and server can't disagree and each new game is a predictable task.

#### Acceptance Criteria

1. `FR-ENGINE-001` THE SYSTEM SHALL implement every game as a pure reducer `(state, event, now) → state \| error` in `packages/games`, shared by client and server.
2. `FR-ENGINE-002` THE SYSTEM SHALL support `room_mode` values `sealed_rounds`, `alternating_turns` and `realtime` (§9.1).

### Requirement 2: Start, join and move without collisions

**User Story:** As a player inviting a friend to a game, I want one link that seats us both and moves that never
overwrite each other, so that a game survives two phones and a flaky connection.

#### Acceptance Criteria

1. `FR-ENGINE-003` WHEN a player creates a room (`POST /api/rooms`), THE SYSTEM SHALL assign them seat 0 and return a `/g/[token]` link; for catch-up games, the client SHALL generate a 256-bit AES-GCM key and append `#k=<base64url key>`.
2. `FR-ENGINE-004` WHEN another player joins (`POST /api/rooms/join`), THE SYSTEM SHALL assign seat 1 atomically; IF the joiner holds seat 0, or the room is full, THEN THE SYSTEM SHALL refuse with `422 own_room` or `409 room_full`.
3. `FR-ENGINE-005` THE SYSTEM SHALL accept a move only with the room's current `version`, increment the version, and broadcast `state_changed` on `room:<id>`; a stale version returns `409 version_conflict`.
4. `FR-ENGINE-008` THE SYSTEM SHALL let bonds start quick games in-app (the opponent receives a `your_turn` whisper); catch-up games SHALL be started by sharing the `/g/` link, because the key travels only in the fragment.

### Requirement 3: Sealed and encrypted content

**User Story:** As a player writing something personal in a catch-up game, I want the server never to read my
answers and my friend never to see them before sealing theirs, so that the game is both private and fair.

#### Acceptance Criteria

1. `FR-ENGINE-006` THE SYSTEM SHALL serve a viewer projection (`GET /api/rooms/[id]`) that never includes the other seat's sealed content before that round is revealed.
2. `FR-ENGINE-007` THE SYSTEM SHALL store catch-up game content only as ciphertext (≤ 4 KB per move); the server SHALL validate shape and phase order, never content.
3. `FR-ENGINE-009` THE SYSTEM SHALL store each joined room's key in IndexedDB so returning players don't need the link again on the same device.

### Requirement 4: Demo Ghost games

**User Story:** As a visitor trying the Arcade with no friend online, I want to play Kavya on my own device, so that
I can learn a game without creating anything on the server.

#### Acceptance Criteria

1. `FR-ENGINE-010` THE SYSTEM SHALL run Demo Ghost games entirely on the client from a JSON deck, labelled DEMO GHOST · bot, and send nothing to the server except a whitelisted analytics event.

### Requirement 5: Ending, expiry and rematch

**User Story:** As a player, I want a game to end cleanly when someone leaves or time runs out, and a rematch to be
one tap, so that no room hangs around and the next game feels fair.

#### Acceptance Criteria

1. `FR-ENGINE-011` WHEN a player abandons (`POST /api/rooms/[id]/abandon`), THE SYSTEM SHALL end the room; in quick games the other seat wins by forfeit.
2. `FR-ENGINE-012` THE SYSTEM SHALL expire rooms 7 days after creation, deleting move content and keeping only a summary (kind, status, winner seat, finished_at) for 30 days.
3. `FR-ENGINE-015` THE SYSTEM SHALL let either player start a rematch, which creates a new room with seats swapped (the other player moves first in alternating games).

### Requirement 6: Games feed bonds

**User Story:** As two friends who play together, I want our games to keep our candle lit, and a nudge to bond if we
haven't yet, so that playing counts as staying in touch.

#### Acceptance Criteria

1. `FR-ENGINE-013` WHEN both seats belong to an active bond, THE SYSTEM SHALL emit `game_move` and `game_finished` bond events for candle relights (§8.6).
2. `FR-ENGINE-014` WHEN two non-bonded players finish a game, THE SYSTEM SHALL suggest "Bond with {handle}?" to each (once they have Haunts).
