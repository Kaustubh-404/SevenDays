# Module: `game-tracking`

| Field | Value |
|---|---|
| Owner | C |
| Priority | S (stretch; only if every P2 item is green) |
| Depends on | 13 (`game-engine`) |
| Branch | `mod/game-tracking` |
| Code | `packages/games/src/tracking.ts`, `apps/web/src/features/arcade/boards/TrackingBoard.tsx`, `room:<id>` presence + broadcast |
| Spec | §5.14 (FR-G-TRACK), §9.7, §12.10 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-G-TRACK-001 | `realtime` over presence on `room:<id>` with 3 tapes, storing nothing | Y | S |
| FR-G-TRACK-002 | Two-hands keyboard mode and a bot partner for solo play | Y | S |

## 2. Design summary

- Co-op: seat 0 owns horizontal hold, seat 1 vertical tracking; your dial shows only on your partner's screen, so you must talk (call or quick-chat ⬅ ➡ ✋ icons).
- Each client broadcasts its dial at ≤ 20 Hz; seat 0's client is the timekeeper and broadcasts `locked {tape}` when both values stay in the window for 1.5 s.
- Nothing persisted: the room is a normal `rooms` row with `mode='realtime'` and no `room_moves`; presence tracked once on join (Free tier: 20 presence messages/s).
- Realtime policy allows member `broadcast` inserts on `room:<id>` for this game only (§12.10).
- Bot "Kavya (bot)" follows quick-chat hints with 400 ms lag and jitter; two-hands mode: A/D horizontal, ←/→ vertical.
- Behind the `tracking` flag in `NEXT_PUBLIC_FLAGS`.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-GAME-track-a | A lock fires iff both values stay within the window ≥ 1.5 s of timekeeper time | `packages/games/src/tracking.prop.test.ts` |
| P-GAME-track-b | No `room_moves` rows are ever written for `realtime` rooms | `packages/games/src/tracking.prop.test.ts` |

## 4. E2E scenarios

None numbered in §18.3; add a stub only if the game ships.

## 5. Tasks

- [ ] (S) Run `pnpm new:game tracking` only after every P2 item is green — open: Tracking was built (behind the `tracking` flag) before this gate was met and without a recorded scaffold run
- [x] (S) Lock detector; P-GAME-track-a, b green (FR-G-TRACK-001)
- [x] (S) Realtime policy for member broadcast on `room:<id>`
- [x] (S) `TrackingBoard`, two-hands mode, bot partner (FR-G-TRACK-002)

## 6. Notes, decisions and `fix-<slug>` entries

- Cut order (§20.4): Tracking is item 2, cut early if behind.
