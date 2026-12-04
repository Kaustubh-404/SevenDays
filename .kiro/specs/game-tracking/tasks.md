# Implementation Plan: `game-tracking`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/game-tracking.md]] §5. Every task here is stretch (S): optional, and only after
every P2 item is green.

- [ ]* 1. (S) Run `pnpm new:game tracking` only after every P2 item is green
  - Open: Tracking was built (behind the `tracking` flag) before this gate was met and without a recorded scaffold run

- [x]* 2. (S) Lock detector
  - `lockDetector` and `sessionReduce` in `packages/games/src/tracking.ts`
  - **Property P-GAME-track-a, P-GAME-track-b** in `tracking.prop.test.ts`
  - _Requirements: FR-G-TRACK-001_

- [x]* 3. (S) Realtime policy for member broadcast on `room:<id>`
  - `rt_send_room_presence` in `supabase/migrations/0008_rls.sql` (broadcast only for `realtime` rooms)
  - _Requirements: FR-G-TRACK-001_

- [x]* 4. (S) `TrackingBoard`, two-hands mode, bot partner
  - `apps/web/src/features/arcade/boards/TrackingBoard.tsx`; `twoHandsKey`; `trackingBotStep` in `packages/games/src/bot.ts`
  - _Requirements: FR-G-TRACK-002_
