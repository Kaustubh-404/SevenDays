# Module: `game-engine`

| Field | Value |
|---|---|
| Owner | C (B builds `/arcade` and `/g/[token]` chrome, step 3.8) |
| Priority | P1 |
| Depends on | contracts, 10 (`haunt-profiles-bonds`) |
| Branch | `mod/game-engine` |
| Code | `packages/games/src/engine.ts`, `packages/games/src/bot.ts`, `packages/games/src/decks/`, `packages/contracts/src/rooms.ts`, `apps/web/src/app/api/rooms/`, `apps/web/src/app/arcade/`, `apps/web/src/app/g/[token]/`, `apps/web/src/lib/crypto/`, `apps/web/src/lib/ghosts/` (`roomKeys`), `apps/web/src/features/arcade/`, `supabase/migrations/0006_arcade.sql` |
| Spec | §5.13, §9.1, §9.2, §9.8, §10.5.5, §12.6, §13.4 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-ENGINE-001 | Every game is a pure reducer `(state, event, now) → state \| error` shared by client and server | M | P1 |
| FR-ENGINE-002 | Modes `sealed_rounds`, `alternating_turns`, `realtime` | M | P1 |
| FR-ENGINE-003 | Creating a room assigns seat 0 and returns `/g/[token]`; catch-up games add a 256-bit key as `#k=` | M | P1 |
| FR-ENGINE-004 | Joining assigns seat 1 atomically; `422 own_room` / `409 room_full` | M | P1 |
| FR-ENGINE-005 | Moves need the current `version`; accepted → version + 1 and `state_changed`; stale → `409 version_conflict` | M | P1 |
| FR-ENGINE-006 | The viewer projection never shows the other seat's sealed content before reveal | M | P1 |
| FR-ENGINE-007 | Catch-up content stored only as ciphertext (≤ 4 KB/move); server checks shape and phase only | M | P1 |
| FR-ENGINE-008 | Bonds start quick games in-app (`your_turn` whisper); catch-up games start via the `/g/` link | M | P1 |
| FR-ENGINE-009 | Each joined room's key stored in IndexedDB for the same device | M | P1 |
| FR-ENGINE-010 | Demo Ghost games run on the client from JSON, labelled, sending only a whitelisted event | M | P1 |
| FR-ENGINE-011 | Abandon ends the room; quick games: the other seat wins by forfeit | M | P1 |
| FR-ENGINE-012 | Rooms expire after 7 days; move content deleted, summary kept 30 days | M | P1 |
| FR-ENGINE-013 | Both seats in an active bond → `game_move` / `game_finished` bond events | M | P1 |
| FR-ENGINE-014 | Non-bonded finishers get a "Bond with {handle}?" suggestion | S | P1 |
| FR-ENGINE-015 | Rematch creates a new room with seats swapped | S | P1 |

## 2. Design summary

- `engine.ts`: room lifecycle (`waiting → active → finished | abandoned | expired`), seats, sealed rounds with sub-phases, alternating turns, versions, projections, and effects (`broadcast`, `whisper`, `bond_event`). Pure, `now` and `seed` injected.
- Each game is a module plugged into the engine (`sinceWeLastSpoke.ts`, `coffinDrop.ts`, `rememberWhen.ts`, `trickOrTreat.ts`, `tracking.ts`); new games are scaffolded with `pnpm new:game <name>` (ADR-008).
- Routes: `POST /api/rooms`, `POST /api/rooms/join` (`{token}` or `{roomId}`), `GET /api/rooms`, `GET /api/rooms/[id]` (projection), `POST /api/rooms/[id]/move`, `POST /api/rooms/[id]/abandon`.
- Concurrency: `update rooms … where version = $v`; `room_moves(room_id, version)` unique; broadcast `state_changed {version}` on private `room:<id>`.
- Encryption: AES-GCM-256 via WebCrypto in `apps/web/src/lib/crypto/`; envelope `{v:1, iv, ct}` ≤ 4 KB; AAD = `roomId|round|phase|seat`; scoring on both clients from decrypted data.
- Keys: `#k=` fragment → `lib/ghosts` `roomKeys`; never sent. Missing key → CP-GAME-07.
- Demo Ghost: `BotSeat` adapter feeds the same reducer from `packages/games/src/decks/bot-kavya.json`; 400–1200 ms "thinking" delay.
- Boards render in `apps/web/src/features/arcade/boards/` (spec decision #13); `packages/games` stays free of React and Node.
- Timeouts: 72 h claim-forfeit in alternating games; one nudge per 24 h in sealed games; 7-day expiry in the sweep.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-ENGINE-a | Sealed rule: no projection leaks the other seat's round before both sealed | `packages/games/src/engine.prop.test.ts` |
| P-ENGINE-b | Each accepted move: version + 1; a stale version never changes state | `packages/games/src/engine.prop.test.ts` |
| P-ENGINE-c | The reducer never reaches a state its game's invariants forbid | `packages/games/src/engine.prop.test.ts` |
| P-ENGINE-d | Every game finishes within its maximum number of moves | `packages/games/src/engine.prop.test.ts` |
| P-ENGINE-e | A ciphertext moved to another (room, round, phase, seat) fails to decrypt | `packages/games/src/crypto.prop.test.ts` |
| P-ENGINE-f | Bot game and two-human game with the same inputs reach the same final state | `packages/games/src/bot.prop.test.ts` |
| P-ENGINE-g | Terminal states stay terminal; third joiner `room_full`; creator `own_room` | `packages/games/src/engine.prop.test.ts` |
| P-PRIV-e | Catch-up room moves stored server-side are ciphertext (≤ 4 KB) plus flags only | `packages/games/src/privacy.prop.test.ts`, `supabase/tests/arcade-summons.int.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-11 | SWLS vs Kavya: no `/api/rooms*` requests in demo mode |
| E2E-12 | SWLS two humans: `#k=` link, ciphertext-only moves, reveal, "Tell me more" |
| E2E-13 | Catch-up game without `#k=` on a new device → CP-GAME-07; returning device uses the stored key |

## 5. Tasks

- [ ] 3.5 Module doc reviewed; P-ENGINE-a…g and P-PRIV-e named — open: doc exists and names P-ENGINE-a…g and P-PRIV-e; owner review not recorded
- [x] 3.5 `engine.ts` with sealed rounds and alternating turns; P-ENGINE-a…d, g green (FR-ENGINE-001, 002, 005, 006)
- [x] 3.5 `0006_arcade.sql` (Dev A reviews) + RLS + `room:<id>` channel policies
- [x] 3.5 `/api/rooms*` routes with contract tests (FR-ENGINE-003, 004, 008, 011)
- [x] 3.5 WebCrypto helpers + AAD binding; P-ENGINE-e and P-PRIV-e green (FR-ENGINE-007, 009)
- [x] 3.5 Kavya bot framework; P-ENGINE-f green (FR-ENGINE-010)
- [x] 3.5 Bond events on moves and finish (FR-ENGINE-013); bond suggestion (FR-ENGINE-014)
- [x] Expiry and summary retention in the sweep (FR-ENGINE-012)
- [x] Rematch with swapped seats (FR-ENGINE-015)
- [x] 3.8 (B) `/arcade` and `/g/[token]` chrome, `RoomChrome`, `SeatBadge`, `TurnIndicator`
- [x] E2E-11, 12, 13 green (with `game-since-we-last-spoke`) (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #11: join paths (`{token}` or `{roomId}`), quick games with `bondId` seat both players at creation, `GET /api/rooms`.
- Spec decision #12: rematch rules for quick and catch-up games.
- Spec decision #13: boards live in `apps/web/src/features/arcade/boards/`.
- T15: anyone with the full `#k=` link can read that room; documented on `/about`, rooms expire after 7 days.
