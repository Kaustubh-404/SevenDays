# Design Document: `game-engine`

## Overview

Every game rule lives in `packages/games` as a pure reducer. `engine.ts` wraps each game module in one room
lifecycle (seats, versions, statuses, projections, effects); `now` and the seed are injected, so the same code runs
in the route, in the browser and in the Kavya bot. Route handlers validate with a strict Zod schema, load the room,
map the caller to a seat, call the engine, write with `where version = v`, store the move, and then perform the
effects the engine described.

Catch-up games are end-to-end encrypted in the browser: the server stores envelopes and phase flags and can't read
an answer. Quick games are server-authoritative plaintext. New games are scaffolded with `pnpm new:game <name>`
(ADR-008, `scripts/new-game.mjs`).

Steering that applies: #[[file:.kiro/steering/games.md]], #[[file:.kiro/steering/tech.md]] (pure reducers),
#[[file:.kiro/steering/privacy.md]] (room keys never leave the device), #[[file:.kiro/steering/api-and-contracts.md]],
#[[file:.kiro/steering/database.md]].

## Architecture

Room status, as `reduceRoom` in `packages/games/src/engine.ts` implements it:

```mermaid
stateDiagram-v2
  [*] --> waiting: createRoom (creator in seat 0)
  [*] --> active: createRoom with both seated (bond quick game or rematch, spec decision #11)
  waiting --> active: join (seat 1)
  active --> finished: move ends the game / claim_forfeit after 72 h (alternating) / end_session (realtime)
  waiting --> abandoned: abandon
  active --> abandoned: abandon (quick game: the other seat wins)
  waiting --> expired: expire (7 days after creation, sweep)
  active --> expired: expire (7 days after creation, sweep)
```

`finished`, `abandoned` and `expired` accept nothing (P-ENGINE-g). Every accepted event increments `version` by
exactly 1 (P-ENGINE-b).

| Kind | Mode | Kind of game |
|---|---|---|
| `since_we_last_spoke` | `sealed_rounds` | Catch-up, end-to-end encrypted |
| `remember_when` | `sealed_rounds` | Catch-up, end-to-end encrypted |
| `coffin_drop` | `alternating_turns` | Quick, plaintext |
| `trick_or_treat` | `sealed_rounds` | Quick, plaintext |
| `tracking` | `realtime` | Live (stretch), stores no moves |

Mode is derived from kind (`ROOM_MODE_OF` in `packages/contracts/src/enums.ts`) and enforced by a check constraint
on `rooms`.

Request flow for a move:

```
client (useServerRoom) → POST /api/rooms/[id]/move {version, move} → Zod RoomMoveRequest (≤ 8 KB)
  → loadRoom + seatOf → reduceRoomAt(state, version, {type:"move", seat, move}, {now, seed: roomId})
  → writeRoom (update … where version = v) → insert room_moves (not for realtime) → performGameEffects → projection
trg_rooms_broadcast → state_changed {roomId, version, status, turnSeat} on private room:<id> → clients refetch
```

Encryption (catch-up games): AES-GCM-256 via WebCrypto, envelope `{v: 1, iv, ct}` with `ct` ≤ 4 KB, AAD =
`roomId|round|phase|seat` (spec decision #25). The key is generated on the client, travels only in `#k=`, and is
stored per room in IndexedDB. Scoring runs on both clients from decrypted data.

Timeouts: 72 h claim-forfeit in alternating games (`canClaimForfeit`); one nudge per 24 h in sealed games
(`canNudge`, `POST /api/rooms/[id]/nudge`); 7-day expiry in the sweep.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `reduceRoom`, `reduceRoomAt`, `createRoom`, `project` | `packages/games/src/engine.ts` | Room lifecycle, version guard, viewer projection |
| `canClaimForfeit`, `canNudge`, `maxMoves`, `persistsMoves` | `packages/games/src/engine.ts` | Timeouts; per-kind move cap; `realtime` stores no moves |
| `summarise`, `checkRoomInvariants` | `packages/games/src/engine.ts` | Retention summary shape; room and game invariants (P-ENGINE-c) |
| Game modules | `packages/games/src/{sinceWeLastSpoke,rememberWhen,coffinDrop,trickOrTreat,tracking}.ts` | `GameModule`: `reduce`, `project`, `isFinished`, `winnerSeat`, `turnSeat`, `seatsToAct`, `checkInvariants`, `MAX_MOVES` |
| Crypto | `packages/games/src/crypto.ts` (re-exported by `apps/web/src/lib/crypto/index.ts`) | `generateRoomKey`, `encryptPayload`, `decryptPayload`, `decryptAs`, `aadString` |
| Room keys | `apps/web/src/lib/ghosts/index.ts` | `saveRoomKey`, `getRoomKey` (IndexedDB store `roomKeys`) |
| Bot | `packages/games/src/bot.ts`, `packages/games/src/decks/bot-kavya.json` | `createBotSeat` (`BotSeat`), `THINK_MS` (400–1200 ms for catch-up games), `KAVYA` |
| Decks | `packages/games/src/decks.ts`, `packages/games/src/decks/*.json` | `DeckItemSchema`, `deckFor` (locale filter); location per spec decision #31 |
| Registry | `packages/games/src/registry.ts` | `ARCADE_TILES`: tag, mode, keyboard map, feature flag |
| Contracts | `packages/contracts/src/rooms.ts` | `RoomCreateRequest`, `RoomJoinRequest`, `Move`, `RoomMoveRequest`, `RoomProjection`, `CipherEnvelope`, `ROOM_TTL_MS`, `FORFEIT_AFTER_MS`, `NUDGE_EVERY_MS`, `MOVE_MAX_BYTES` |
| Routes | `apps/web/src/app/api/rooms/route.ts` (`POST` create, `GET` list), `apps/web/src/app/api/rooms/join/route.ts`, `apps/web/src/app/api/rooms/[id]/route.ts`, `apps/web/src/app/api/rooms/[id]/{move,abandon,nudge}/route.ts` | Validate, reduce, write, effect |
| Server helpers | `apps/web/src/lib/server/rooms.ts` | `loadRoom`, `seatOf`, `writeRoom`, `performGameEffects`, `buildProjection` |
| `join_room` RPC | `supabase/migrations/0007_triggers.sql` | Atomic seat-1 insert; a second joiner gets `room_full` |
| Sweep | `sweep_run` in `supabase/migrations/0007_triggers.sql` | Expire rooms; delete `room_moves`; replace state with a summary |
| Client | `apps/web/src/features/arcade/` (`useServerRoom.ts`, `useBotRoom.ts`, `KavyaRoom.tsx`, `GameRoomPage.tsx`, `AfterGame.tsx`, `RoomChrome.tsx`, `SeatBadge.tsx`, `TurnIndicator.tsx`) | Room view, key handling, bot rooms, rematch and bond suggestion |
| Pages | `apps/web/src/app/arcade/page.tsx`, `apps/web/src/app/arcade/kavya/[kind]/page.tsx`, `apps/web/src/app/g/[token]/page.tsx` | `/arcade`, practice with Kavya, room link |
| Boards | `apps/web/src/features/arcade/boards/` | One board per game; `packages/games` stays free of React and Node (spec decision #13) |
| Scaffold | `scripts/new-game.mjs` (`pnpm new:game`) | Module doc, reducer stub, bot stub, deck, property tests, E2E stub; prints elapsed time |

Join paths (spec decision #11): `POST /api/rooms/join` accepts `{token}` or `{roomId}` (the latter only for rooms
you're already seated in) and is idempotent for existing members. Quick games created with `bondId` seat both
players at creation and whisper `your_turn`. Rematch (spec decision #12): a quick-game rematch seats both players
with seats swapped; a catch-up rematch creates a fresh room and link, because a new key must travel in a new link.

## Data Models

- `rooms` (`supabase/migrations/0006_arcade.sql`): `id`, `kind`, `mode`, `status`, `bond_id`, `created_by`,
  `invite_token_hash` (unique; the key, if any, is only in `#k=`), `e2e`, `state` (engine state, ciphertext envelopes
  when `e2e`; ≤ 64 KB), `version`, `turn_seat`, `winner_seat`, `rematch_of`, `last_move_at`, `nudged_at`,
  `finished_at`, `client_ref` (unique with `created_by`), `is_demo`, `created_at`, `updated_at`, `expires_at`
  (created_at + 7 days). Checks: `e2e` iff the kind is a catch-up game; `mode` derived from `kind`.
- `room_members(room_id, seat)` primary key; `(room_id, player_id)` unique.
- `room_moves`: `room_id`, `version` (unique with `room_id`), `seat`, `payload` (plaintext for quick games, envelope
  for catch-up games; ≤ 8 KB). Trigger `trg_room_moves_no_realtime` refuses rows for `realtime` rooms.
- Engine state `RoomState`: `kind`, `mode`, `status`, `seatsJoined`, `version`, `winnerSeat`, `createdAt`,
  `expiresAt`, `startedAt`, `lastMoveAt`, `lastMoveSeat`, `finishedAt`, `endReason`
  (`played | forfeit | abandon | expired`), `firstSeat`, and the game's own state in `game`.
- After retention, `rooms.state = { summary: { kind, status, winnerSeat, finishedAt, scores } }`; moves are gone.
- Realtime (`supabase/migrations/0008_rls.sql`): `room:<uuid>` is private; members receive broadcast and presence and
  may send presence only (Tracking rooms also allow member broadcast).

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 in the deep tier (`FC_TIER=deep`).*

### Property P-ENGINE-a: Sealed rule
*For any* seal order and reconnect, no projection for seat X contains seat Y's content for round r before both
seats sealed round r.
**Validates: FR-ENGINE-006** · `packages/games/src/engine.prop.test.ts`

### Property P-ENGINE-b: One version per accepted move
*For any* concurrent move sequence, every accepted move increments `version` by exactly 1, and a stale version never
changes state (`version_conflict`).
**Validates: FR-ENGINE-005** · `packages/games/src/engine.prop.test.ts`

### Property P-ENGINE-c: Legality
*For any* random moves in any game, the reducer never reaches a state its game's invariants forbid.
**Validates: FR-ENGINE-001** · `packages/games/src/engine.prop.test.ts`

### Property P-ENGINE-d: Termination
*For any* random full game, the room reaches `finished` within its game's maximum number of moves.
**Validates: FR-ENGINE-001** · `packages/games/src/engine.prop.test.ts`

### Property P-ENGINE-e: AAD binding
*For any* ciphertext moved to a different (room, round, phase, seat), decryption fails.
**Validates: FR-ENGINE-007** · `packages/games/src/crypto.prop.test.ts`

### Property P-ENGINE-f: Bot parity
*For any* script, a bot game and a two-human game with the same inputs reach the same final state.
**Validates: FR-ENGINE-010** · `packages/games/src/bot.prop.test.ts`

### Property P-ENGINE-g: Terminal states and seats
*For any* clock, join and move sequence, `finished`, `abandoned` and `expired` are terminal; a third joiner gets
`room_full`; a creator joining their own room gets `own_room`.
**Validates: FR-ENGINE-004, FR-ENGINE-011, FR-ENGINE-012** · `packages/games/src/engine.prop.test.ts`

### Property P-PRIV-e: Ciphertext only on the server
*For any* random Since We Last Spoke or Remember When moves, server-stored room moves contain only ciphertext
(≤ 4 KB) plus flags, never plaintext answers.
**Validates: FR-ENGINE-007** · `packages/games/src/privacy.prop.test.ts`, `supabase/tests/arcade-summons.int.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `own_room` | 422 | The creator opens their own room link | "Send this link to your friend." |
| `room_full` | 409 | Seat 1 is already taken | "This game already has two players." |
| `version_conflict` | 409 | The move carries a stale `version` | "The game moved on. Refreshing." |
| `not_room_member` | 403 | The caller holds no seat | "You're not in this game." |
| `room_expired` | 410 | The room is past `expires_at` or `expired` | "This tape wore out after 7 days." |
| `illegal_move` | 422 | The game refuses the move, or the room is `finished` | "That move isn't allowed." |
| `illegal_transition` | 422 | A move in a `waiting` or `abandoned` room | "That step isn't available right now." |
| `not_bonded` | 403 | `bondId` is not an active bond of the caller | "You can only do that with your bonds." |
| `payload_too_large` | 413 | A move body over 8 KB (`MOVE_MAX_BYTES`) | "That's too big to develop." |

A catch-up room opened on a device with no `#k=` and no stored key shows CP-GAME-07 ("This game is locked to the
link you were sent. Open it from that message.") instead of crashing (`GameRoomPage.tsx`). Abandoning sends no
whisper and no relight. Anyone holding the full `#k=` link can read that room (T15); this is documented on `/about`,
and rooms expire after 7 days.

## Testing Strategy

- **Properties**: P-ENGINE-a…d and g in `engine.prop.test.ts` (model-based with `fc.commands` for g); P-ENGINE-e in
  `crypto.prop.test.ts`; P-ENGINE-f in `bot.prop.test.ts`; P-PRIV-e in `privacy.prop.test.ts`. Each game module
  re-runs the engine properties.
- **Unit**: `engine.test.ts`, `crypto.test.ts`, `bot.test.ts`, `registry.test.ts`, `decks.test.ts`, and
  `purity.test.ts` (reducers and bots never read the clock or a global random source).
- **Integration**: `supabase/tests/arcade-summons.int.test.ts` (stale version 409, ciphertext only, join rules,
  relights) and `supabase/tests/rls-sweep.int.test.ts` against local Supabase.
- **Contracts**: `supabase/tests/routes.contract.test.ts` checks the room routes against `packages/contracts`.
- **E2E**: E2E-11 (SWLS vs Kavya, no `/api/rooms*` requests), E2E-12 (two humans, `#k=`, ciphertext only, reveal,
  Tell me more), E2E-13 (no key on a new device → CP-GAME-07; a returning device uses the stored key), all in
  `e2e/arcade.spec.ts`.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
