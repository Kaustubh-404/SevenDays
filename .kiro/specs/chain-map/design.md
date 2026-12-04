# Design Document: `chain-map`

## Overview

`/spread` draws the forest on one Canvas 2D. `layoutSpread` computes a `d3-hierarchy` radial tree once per batch of
nodes (pure: nodes in, world coordinates out), `d3-zoom` drives the camera, and `drawSpread` paints glyphs per §7.3.
Demo nodes are laid out as a separate reel, apart from the real tree and never sharing an edge with it. `ListView` is
the accessible alternative to the canvas: text counters and recent activity. In calm mode (reduced motion) glyphs stop
flickering, new nodes fade in, camera flights are instant and the rewind cue is a crossfade without streaks.

Data comes from `impact-counters`: the columnar `GET /api/chain` payload with short ids (spec decision #9),
`GET /api/stats`, and live `node_added`, `node_updated` and `stats` messages on the public `spread` channel. Find my
candle reads the viewer's own node ids from the device (`apps/web/src/lib/ghosts/`); the server is never asked "which
node is mine".

Steering that applies: #[[file:.kiro/steering/ui-and-accessibility.md]] (the list alternative, reduced motion),
#[[file:.kiro/steering/privacy.md]] (own node ids stay on the device; no city on any node),
#[[file:.kiro/steering/api-and-contracts.md]] (the `spread` channel and `/api/chain` contracts).

## Architecture

Live feed states (`useSpreadFeed`, `LiveState`):

```mermaid
stateDiagram-v2
  [*] --> connecting: live = true
  [*] --> off: live = false (the /demo snapshot)
  connecting --> live: channel up
  connecting --> polling: not live within 5 s
  live --> polling: channel down
  polling --> live: channel up (one catch-up since fetch)
```

After the first `/api/chain` and `/api/stats` load, the feed subscribes to `spread`. While `polling`, the page
fetches `GET /api/chain?since=<nextSince>` and `GET /api/stats` every 5 s and shows the lost-feed banner. If the first
`/api/chain` load fails, the last projection cached in IndexedDB is shown instead. Sockets close when the tab is
hidden and reopen when it is visible (`apps/web/src/lib/realtime.ts`).

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `/spread` page | `apps/web/src/app/spread/page.tsx` | Route entry |
| `SpreadView` | `apps/web/src/features/spread/SpreadView.tsx` | Layout (laptop canvas + rail; phone canvas + cards); TV mode (`?tv=1`) follows `newestTip`; Find my candle; status line |
| `SpreadCanvas` | `apps/web/src/features/spread/SpreadCanvas.tsx` | The single canvas; `d3-zoom` camera; `flyTo(key)` |
| `layoutSpread` | `apps/web/src/features/spread/layout.ts` | Radial tree, seeds on an inner ring, coiled single-child runs, broken subtrees re-attached, the separate demo reel |
| `buildScene`, `drawSpread`, `hitTest` | `apps/web/src/features/spread/render.ts` | Glyphs per §7.3; the 400 ms burn-in for new nodes |
| `SpreadStore`, `decodeColumns`, `lineageOf`, `newestTip`, `countsFromStats` | `apps/web/src/features/spread/model.ts` | Client store, columnar decode, lineage for Find my candle, the TV tip, counters |
| `useSpreadFeed` | `apps/web/src/features/spread/useSpreadFeed.ts` | Load, live, poll, catch-up and the IndexedDB cache |
| `useRewind`, `RewindOsd`, `RewindButton`, `timecode` | `apps/web/src/features/spread/RewindControl.tsx` | REWIND: non-demo nodes replay in `t` order in `replayMs(n)` (4–18 s) under the VCR timecode |
| `StatsRail` | `apps/web/src/features/spread/StatsRail.tsx` | Counters and the reach-out heatmap |
| `ListView` | `apps/web/src/features/spread/ListView.tsx` | The accessible alternative to the canvas |
| `Legend`, `DemoReelLabel` | `apps/web/src/features/spread/Legend.tsx` | Glyph legend; the DEMO label on the hollow, dotted demo reel |
| `NodeCard` | `apps/web/src/features/spread/NodeCard.tsx` | Node details without identities; also the Find my candle result card |
| `CityBubbles`, `CityTable`, `useCityBubbles` | `apps/web/src/features/spread/CityBubbles.tsx`, `useCityBubbles.ts` | City bubbles in a separate DOM panel and a table in List view, behind the `citymap` flag |
| `GET /api/cities` | `apps/web/src/app/api/cities/route.ts` | Aggregate city → band, CDN-cached 5 min, empty when `citymap` is off (spec decision #56) |
| `cityBubbles`, `cityBand` | `packages/chain-core/src/cities.ts` | Opted-in real players per city, k ≥ 3, lower-bound bands |
| Own node ids | `apps/web/src/lib/ghosts/index.ts` | `addLocalNodeId`, `getLocalNodeIds` (IndexedDB store `localNodeIds`) |

The module doc places `SpreadCanvas`, `StatsRail`, `RewindControl`, `ListView` and `DemoReelLabel` under
`apps/web/src/components/spread/`; they live in `apps/web/src/features/spread/`. There is no `FindMyCandle` file: Find
my candle is `findMine` in `SpreadView.tsx` with `NodeCard`.

## Data Models

`chain-map` owns no tables. It reads:

- `SpreadNode` (`packages/contracts/src/curse.ts`): `id` and `p` (10-char base62), `d` (depth), `s` (state code), `e`
  (edge code), `t` (cursed, unix s), `lt` (lifted, unix s), `rp` (reply level 0–2), `v` (verified 0–1), `demo` (0–1).
  `/api/chain` sends these as index-aligned columns with `nextSince`, `nextCursor` and `serverTime`.
- Realtime (`packages/contracts/src/realtime.ts`): `node_added` (a `SpreadNode`), `node_updated` (`id`, `s`, `lt`,
  `rp`, `v`) and `stats` on topic `spread`, sent by `trg_nodes_broadcast` and `trg_stats_broadcast`.
- `CitiesResponse`: `{ cities: [{ city, band }], asOf }` with bands 3, 10, 25 and 100. `/api/chain` and `SpreadNode`
  carry no city at all (spec decision #56 supersedes #19).
- On the device only: the viewer's own node ids, and the last projection (`cacheSpread`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. P-STATS-b is shared with `impact-counters`.*

### Property P-STATS-b: Demo stays in the demo reel
*For any* history mixing demo and real activity, including concurrent activity, demo and bot nodes appear in
`/api/chain` only inside the demo reel.
**Validates: FR-SPREAD-007, FR-DEMO-002** · `packages/chain-core/src/stats.prop.test.ts`

Layout is covered by unit tests in `apps/web/src/features/spread/layout.test.ts`: 5,000 synthetic nodes within a CI
time budget, every unbroken node placed once, demo nodes only in the demo reel (even under a real parent), coiled runs
and re-attached broken subtrees.

## Error Handling

| Case | Behaviour |
|---|---|
| Realtime drops, or is not live within 5 s | Poll every 5 s; banner "Live feed lost — refreshing every few seconds"; status "live-ish" |
| Realtime comes back | Polling stops; one catch-up `since` fetch |
| A `node_updated` arrives for an unknown node | One `since` fetch |
| `/api/chain` fails on first load | The last cached projection, with "Showing the spread from {time}" |
| No own node id on the device | The Find my candle button is not shown; the server is never asked |
| Own ids, but none on the Spread (or only broken nodes) | Toast "Your candle isn't on the Spread yet." |
| `citymap` flag off | `GET /api/cities` returns an empty list; no bubbles are drawn |

Runbook: `docs/runbooks/realtime-down.md` covers a dead `spread` channel.

## Testing Strategy

- **Property**: P-STATS-b in `packages/chain-core/src/stats.prop.test.ts` (with `impact-counters`).
- **Unit**: `apps/web/src/features/spread/layout.test.ts` (FR-SPREAD-002, P-STATS-b); city bubbles in
  `packages/chain-core/src/cities.prop.test.ts` and `supabase/tests/spread-cities.int.test.ts` (needs `citymap` on).
- **E2E**: E2E-24 (TV mode hides chrome and follows the newest tip; Realtime off → polling with "Live-ish") in
  `e2e/spread.spec.ts`; E2E-02/03 (the demo path flies into The Spread, with `demo-mode`) in `e2e/demo.spec.ts`.
- **Performance** (§7.6): 5,000 synthetic nodes at ≥ 45 fps on a mid-range Android, recorded as a screenshot in
  `docs/shots/`.
- `docs/TRACE.md` lists no automated test for FR-SPREAD-003, FR-SPREAD-005 or FR-SPREAD-006.
