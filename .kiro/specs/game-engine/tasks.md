# Implementation Plan: `game-engine`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/game-engine.md]] §5.

- [ ] 1. Module doc reviewed; properties named before code
  - Write `docs/modules/game-engine.md`; name P-ENGINE-a…g and P-PRIV-e
  - Open: doc exists and names P-ENGINE-a…g and P-PRIV-e; owner review not recorded
  - _Requirements: FR-ENGINE-001…015_

- [x] 2. Engine with sealed rounds and alternating turns
  - [x] 2.1 `reduceRoom`, `reduceRoomAt`, `createRoom`, `project` in `packages/games/src/engine.ts`
    - Room lifecycle, seats, versions, sub-phases, projections and effects (`moved`, `turn`, `finished`)
    - _Requirements: FR-ENGINE-001, FR-ENGINE-002, FR-ENGINE-005, FR-ENGINE-006_
  - [x] 2.2 Engine property tests
    - **Property P-ENGINE-a, P-ENGINE-b, P-ENGINE-c, P-ENGINE-d, P-ENGINE-g** in `engine.prop.test.ts`
    - _Requirements: FR-ENGINE-001, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-011, FR-ENGINE-012_

- [x] 3. Database
  - `0006_arcade.sql` (Dev A reviews): `rooms`, `room_members`, `room_moves`, `trg_room_moves_no_realtime`
  - RLS and `room:<id>` channel policies in `0008_rls.sql`; `join_room` RPC in `0007_triggers.sql`
  - _Requirements: FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-007_

- [x] 4. `/api/rooms*` routes with contract tests
  - `POST /api/rooms`, `GET /api/rooms`, `POST /api/rooms/join` (`{token}` or `{roomId}`, spec decision #11),
    `GET /api/rooms/[id]`, `POST /api/rooms/[id]/move`, `POST /api/rooms/[id]/abandon`
  - _Requirements: FR-ENGINE-003, FR-ENGINE-004, FR-ENGINE-008, FR-ENGINE-011_

- [x] 5. WebCrypto helpers and AAD binding
  - [x] 5.1 `generateRoomKey`, `encryptPayload`, `decryptPayload` in `packages/games/src/crypto.ts`; AAD
    `roomId|round|phase|seat` (spec decision #25); keys in IndexedDB via `saveRoomKey` / `getRoomKey`
    - _Requirements: FR-ENGINE-007, FR-ENGINE-009_
  - [x] 5.2 Encryption and privacy properties
    - **Property P-ENGINE-e** in `crypto.prop.test.ts`; **Property P-PRIV-e** in `privacy.prop.test.ts` and
      `supabase/tests/arcade-summons.int.test.ts`
    - _Requirements: FR-ENGINE-007_

- [x] 6. Kavya bot framework
  - `createBotSeat` in `packages/games/src/bot.ts`, fed from `packages/games/src/decks/bot-kavya.json`
  - **Property P-ENGINE-f** in `bot.prop.test.ts`
  - _Requirements: FR-ENGINE-010_

- [x] 7. Bond events and bond suggestion
  - `game_move` and `game_finished` bond events in `performGameEffects` (`apps/web/src/lib/server/rooms.ts`)
  - "Bond with {handle}?" in `AfterGame.tsx`
  - _Requirements: FR-ENGINE-013, FR-ENGINE-014_

- [x] 8. Expiry and summary retention in the sweep
  - `sweep_run` in `supabase/migrations/0007_triggers.sql`: expire rooms, delete `room_moves`, keep a summary
  - _Requirements: FR-ENGINE-012_

- [x] 9. Rematch with swapped seats (spec decision #12)
  - `rematchOf` on `POST /api/rooms`; Rematch in `AfterGame.tsx`
  - _Requirements: FR-ENGINE-015_

- [x] 10. `/arcade` and `/g/[token]` chrome (owner B, step 3.8)
  - `RoomChrome`, `SeatBadge`, `TurnIndicator` in `apps/web/src/features/arcade/`

- [x] 11. E2E-11, E2E-12, E2E-13 green (with `game-since-we-last-spoke`)
  - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed
  - _Requirements: FR-ENGINE-007, FR-ENGINE-008, FR-ENGINE-009, FR-ENGINE-010_
