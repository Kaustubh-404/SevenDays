# Design Document: `game-tracking`

## Overview

A live co-op game on the shared engine (#[[file:.kiro/specs/game-engine/design.md]]). The room is a normal `rooms`
row with `mode = 'realtime'`; it has a lifecycle but never any `room_moves`. Play happens entirely over the private
`room:<id>` channel: each client broadcasts its dial, and seat 0's client is the timekeeper, running the pure lock
detector on its own clock and broadcasting the outcome. The game sits behind the `tracking` flag in
`NEXT_PUBLIC_FLAGS`.

Steering that applies: #[[file:.kiro/steering/games.md]], #[[file:.kiro/steering/database.md]] (Realtime policies),
#[[file:.kiro/steering/ui-and-accessibility.md]] (two-hands keyboard mode, practice mode).

## Architecture

Timekeeper session (`sessionReduce` in `packages/games/src/tracking.ts`), run on seat 0's client only:

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> tracking: start (tape 1)
  tracking --> locked: both dials in the window ≥ 1.5 s
  tracking --> missed: 90 s without a lock (not in practice mode)
  locked --> tracking: next_tape (tapes 2–3)
  missed --> tracking: next_tape (tapes 2–3)
  locked --> done: next_tape after tape 3
  missed --> done: next_tape after tape 3
```

- Your dial's effect shows only on your partner's screen, so you must talk (a call, or quick-chat ⬅ ➡ ✋ icons).
- Each client broadcasts its dial at ≤ 20 Hz (`MAX_BROADCAST_HZ`); the timekeeper broadcasts `locked {tape}` when
  both values stay in the window for 1.5 s, plus `missed` and `done`.
- Tuning (spec decision #32): ±8 lock window, 1.5 s hold, 90 s per tape, target periods 14 / 9 / 6 s.
- Presence is tracked once on join (Free tier: 20 presence messages/s).
- The room ends with the engine's `end_session` event; a `move` on a `realtime` room is refused.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `lockDetector` | `packages/games/src/tracking.ts` | Pure lock detection over timekeeper time (sample-and-hold) |
| `createSession`, `sessionReduce`, `targetAt`, `frameQuestionFor` | `packages/games/src/tracking.ts` | Timekeeper session over 3 tapes; drifting target; frame question per locked tape |
| `init`, `reduce`, `project`, `MAX_MOVES` = 0 | `packages/games/src/tracking.ts` | Engine module: `reduce` always returns `illegal_move` |
| `twoHandsKey`, `HINT_ICON` | `packages/games/src/tracking.ts` | Two-hands mode: A/D horizontal (seat 0), ←/→ vertical (seat 1); quick-chat hints |
| `persistsMoves` | `packages/games/src/engine.ts` | `false` for `realtime` kinds |
| Bot | `packages/games/src/bot.ts` (`trackingBotInit`, `trackingBotHear`, `trackingBotStep`, `TRACK_BOT_LAG_MS`) | Kavya (DEMO GHOST · bot) follows quick-chat hints with 400 ms lag and jitter |
| Deck | `packages/games/src/decks/tracking.json` | Frame questions in `light`, `catch` and `deep` groups |
| Board | `apps/web/src/features/arcade/boards/TrackingBoard.tsx` | Dials, hints, timekeeper broadcast, bot and two-hands modes, practice mode |
| Feature flag | `apps/web/src/lib/flags.ts` | `tracking` in `NEXT_PUBLIC_FLAGS`; `POST /api/rooms` refuses a Tracking room when it is off |
| Realtime policy | `supabase/migrations/0008_rls.sql` (`rt_send_room_presence`) | Members may send presence on `room:<id>`, and broadcast only when the room's mode is `realtime` (§12.10) |
| No-moves trigger | `supabase/migrations/0006_arcade.sql` (`trg_room_moves_no_realtime`) | Refuses any `room_moves` insert for a `realtime` room |

## Data Models

- Room state `TrackingRoomState`: `{ tapes: 3, practice, deck }`; no move content exists to store.
- Client-only `TrackingSession`: `seed`, `deck`, `practice`, `deeperOptIn`, `tape` (1–3), `tapeStartedAt`, `lock`
  (`LockState`: `inSince`, `locked`, `lockedAt`, `lastT`), `status` (`idle | tracking | locked | missed | done`),
  `results`.
- Broadcast events on `room:<id>`: `dial`, `hint`, and from the timekeeper `locked` (with `tape`), `missed`, `done`.
- `room_moves`: never written for this game.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 in the deep tier (`FC_TIER=deep`).*

### Property P-GAME-track-a: Lock fires exactly when held
*For any* random dial trace, a lock fires if and only if both values stay within the window for ≥ 1.5 s of
timekeeper time.
**Validates: FR-G-TRACK-001** · `packages/games/src/tracking.prop.test.ts`

### Property P-GAME-track-b: Nothing stored
*For any* random session, no `room_moves` rows are ever written for `realtime` rooms.
**Validates: FR-G-TRACK-001** · `packages/games/src/tracking.prop.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `illegal_move` | 422 | Any `move` on a `realtime` room | "That move isn't allowed." |
| `forbidden` | 403 | `POST /api/rooms` with `kind: "tracking"` while the `tracking` flag is off | "That isn't yours to change." |

At the database, `trg_room_moves_no_realtime` raises "realtime rooms store no moves" if a `room_moves` insert for a
`realtime` room ever gets that far.

## Testing Strategy

- **Properties**: P-GAME-track-a and P-GAME-track-b in `tracking.prop.test.ts`; P-ENGINE-c and P-ENGINE-g also run
  over all kinds, including `tracking`, in `engine.prop.test.ts`.
- **Unit**: `tracking.test.ts`; `bot.test.ts` and `registry.test.ts` cover the bot partner and the two-hands map
  (FR-G-TRACK-002).
- **E2E**: none numbered in §18.3; add a stub only if the game ships.
