# Module: `candles`

| Field | Value |
|---|---|
| Owner | A (B builds `CandleCard` / `CandleFlame`) |
| Priority | P1 |
| Depends on | 10 (`haunt-profiles-bonds`) |
| Branch | `mod/candles` |
| Code | `packages/haunt-core/src/candle.ts`, `apps/web/src/app/api/bonds/[id]/relight/route.ts`, `apps/web/src/components/haunt/` (`CandleCard`, `CandleFlame`), `supabase/migrations/0007_triggers.sql` (`candle_flame`, `candle_state`, `trg_bond_event_relight`), sweep route (band-entry whispers) |
| Spec | §5.9, §8.6, §10.5.8, §12.7 (relight table) |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-CANDLE-001 | Flame per §8.6: 100 at formation, 2-day grace, −5 per day, relights capped at 100 | M | P1 |
| FR-CANDLE-002 | Both members see the same value and state at the same moment | M | P1 |
| FR-CANDLE-003 | Qualifying events relight once, honouring per-bond daily caps and source-id idempotency | M | P1 |
| FR-CANDLE-004 | First drop Lit → Flickering sends one `candle_flickering` whisper per member with two actions | M | P1 |
| FR-CANDLE-005 | No shaming copy for candle states | M | P1 |
| FR-CANDLE-006 | **Relight** opens WhatsApp with a nudge and applies +15 at most once per bond per day | M | P1 |
| FR-CANDLE-007 | Ghosting band: translucent avatar + **Send them a tape** (ghost pre-labelled locally) | S | P1 |
| FR-CANDLE-008 | Screen-reader text: "Candle with Meera: flickering, 62 of 100" | M | P1 |

## 2. Design summary

- `candle.flameNow(stored, lastAt, now)` = `max(0, min(100, stored − 5 × max(0, days − 2)))`, continuous days; equals SQL `candle_flame` within 1e-9.
- Bands: Lit ≥ 70, Flickering ≥ 40, Embers ≥ 10, Ghosting < 10 (`candle_state`).
- Decay is lazy on read; nothing ticks. `bonds.stored_flame` + `last_event_at` are the only stored state.
- `trg_bond_event_relight` applies the relight table (formed, game_move +10, game_finished +25, polaroid_tag +15, reaction +5, summon_vote +10, summon_confirmed +40, relight +15) with per-bond per-UTC-day caps across both members; capped or repeated events log `delta_applied = 0` and don't reset decay.
- Band-entry whispers: the sweep checks `last_band_notified` so each Lit → Flickering entry whispers once per member.
- Relight route: `POST /api/bonds/[id]/relight` inserts a `relight` bond event (source = bond id + UTC date) and returns the `wa.me` nudge text.
- Copy from `packages/copy` (CP-CANDLE-01…06); guard G2 checks the banned list. `CandleCard` shows state by icon + label + colour, never colour alone.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-CANDLE-a | `0 ≤ flame_now ≤ 100` for every input | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-b | With no events the flame never rises over time | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-c | Grace for 2 days, then −5 per day (continuous) | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-d | Same `(kind, source_id)` twice = once | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-e | Daily caps hold; capped events don't reset decay | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-f | Both members read the identical value and state at the same `now` | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-g | A relight never lowers the flame | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-h | At most one `candle_flickering` whisper per member per Lit → Flickering entry | `packages/haunt-core/src/candle.prop.test.ts` |
| P-CANDLE-i | Replaying `bond_events` reproduces stored flame and `last_event_at` | `packages/haunt-core/src/candle.prop.test.ts` (replay), `supabase/tests/rls-sweep.int.test.ts` (SQL twin agrees) |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-10 | Coffin Drop win shows +25 on both sides' candle (with `game-coffin-drop`) |
| E2E-21 | Offline shell: `/haunt` loads offline with cached candles and the `OfflineBanner` |

## 5. Tasks

- [ ] 3.2 Module doc reviewed; P-CANDLE-a…i named — open: doc exists and names P-CANDLE-a…i; owner review not recorded
- [x] 3.2 `candle.ts` flame maths + bands; P-CANDLE-a…c, f, g green (FR-CANDLE-001, FR-CANDLE-002)
- [x] 3.2 SQL `candle_flame` / `candle_state` matching TS within 1e-9
- [x] 3.2 `trg_bond_event_relight` with caps and idempotency; P-CANDLE-d, e, i green (FR-CANDLE-003)
- [x] 3.2 Band-entry whispers in the sweep; P-CANDLE-h green (FR-CANDLE-004)
- [x] 3.2 Relight route + WhatsApp nudge (FR-CANDLE-006)
- [x] 3.4 (B) `CandleCard` with screen-reader text, Ghosting visuals, **Send them a tape** (FR-CANDLE-007, FR-CANDLE-008)
- [x] Copy review: no shaming words (FR-CANDLE-005, G2 green)
- [x] E2E-21 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- ADR-007 records the candle model.
- §12.7 is the source of truth for the relight table; change both the trigger and `candle.ts` together.
