# Module: `chain-map`

| Field | Value |
|---|---|
| Owner | C (UI) + A (data) |
| Priority | P1 (basic counters + list are P0, built by B in step 1.12) |
| Depends on | 1 (`curse-chain-core`), 7 (`impact-counters`) |
| Branch | `mod/chain-map` |
| Code | `apps/web/src/app/spread/page.tsx`, `apps/web/src/features/spread/`, `apps/web/src/components/spread/` (`SpreadCanvas`, `StatsRail`, `RewindControl`, `FindMyCandle`, `ListView`, `DemoReelLabel`), `apps/web/src/lib/ghosts/` (`localNodeIds`), `/api/chain` (from `impact-counters`) |
| Spec | §5.6, §7.1–§7.7, §12.10 (`spread` channel) |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-SPREAD-002 | Radial tree on Canvas 2D with zoom and pan; glyphs encode state | M | P1 |
| FR-SPREAD-003 | Added or updated nodes animate into place within 2 s of the commit | M | P1 |
| FR-SPREAD-005 | **Rewind** replays the spread from the first seed in ≤ 20 s with a VCR timecode | M | P1 |
| FR-SPREAD-006 | **Find my candle** flies to the viewer's node (id stored locally) and highlights its lineage | M | P1 |
| FR-SPREAD-008 | Realtime drop → poll `/api/chain?since=` every 5 s with "Live feed lost — refreshing every few seconds" | M | P1 |
| FR-SPREAD-009 | TV mode `/spread?tv=1` hides chrome and follows the newest tip | S | P1 |
| FR-SPREAD-010 | Opt-in city bubbles only for cities with ≥ 3 players, never joined to nodes | Y | S |

FR-SPREAD-001/004/007 (projection, counters, demo reel) live in `impact-counters`.

## 2. Design summary

- Layout: `d3-hierarchy` radial tree computed once per batch (O(n)); `d3-zoom` drives a single Canvas 2D (`SpreadCanvas`); glyphs per §7.3 (amber / green candles, grey forgiven, green ghost-born edges).
- Data: the columnar `/api/chain` payload with short ids (spec decision #9); live `node_added` / `node_updated` on the public `spread` channel; on drop, polling with `since=` (FR-SPREAD-008).
- Demo reel: hollow, dotted, labelled ring drawn separately (`DemoReelLabel`); never mixed into the real forest.
- Rewind: replays nodes in `cursed_at` order on a compressed clock (≤ 20 s) with the OSD timecode; reduced motion → step-wise replay.
- Find my candle: reads own node ids from `lib/ghosts` (`localNodeIds`) on the device; the server is never asked "which node is mine".
- TV mode: no chrome, follows the newest growing tip, keeps its socket open while visible; sockets close on `visibilitychange → hidden`.
- `ListView` is the accessible alternative to the canvas (text counters and recent activity).
- Performance budget (§7.6): 5,000 synthetic nodes at ≥ 45 fps on a mid-range Android.
- City bubbles (S): only behind the `citymap` flag and with k ≥ 3 (spec decision #19).

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-STATS-b | The projection keeps demo and bot nodes inside the demo reel (shared with `impact-counters`) | `packages/chain-core/src/stats.prop.test.ts` |

Layout and replay are covered by unit tests in `apps/web/src/features/spread/layout.test.ts`.

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-24 | TV mode hides chrome and follows the newest tip; Realtime off → polling with "Live-ish" |
| E2E-02/03 | The demo path flies into The Spread (with `demo-mode`) |

## 5. Tasks

- [x] 1.12 (B) `/spread` basic: counters + list view (P0)
- [x] 3.9 Radial canvas with zoom/pan and state glyphs (FR-SPREAD-002)
- [x] 3.9 Live append animation from the `spread` channel (FR-SPREAD-003)
- [x] 3.9 REWIND replay with timecode (FR-SPREAD-005)
- [x] 3.9 Find my candle from local node ids (FR-SPREAD-006)
- [x] 3.9 Polling fallback and the lost-feed notice (FR-SPREAD-008)
- [x] 3.9 TV mode (FR-SPREAD-009); E2E-24 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
- [ ] 3.9 5,000 synthetic nodes at ≥ 45 fps on a mid-range Android (screenshot to `docs/shots/`) — open: needs a mid-range Android device; no screenshot in docs/shots/
- [x] (S) City bubbles behind the `citymap` flag (FR-SPREAD-010) (aggregate `GET /api/cities`, bands only, never per node: spec-decisions #56)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #9: columnar payload with 10-char base62 ids shared by SQL `spread_id(uuid)` and TS `spreadId`.
- Spec decision #19: `city` only when the `citymap` flag is on and k ≥ 3.
- Runbook `docs/runbooks/realtime-down.md` covers a dead `spread` channel.
