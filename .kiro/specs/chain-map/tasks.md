# Implementation Plan: `chain-map`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/chain-map.md]] §5.

- [x] 1. (B) `/spread` basic: counters + list view (P0)
  - `apps/web/src/app/spread/page.tsx`, `StatsRail.tsx`, `ListView.tsx` in `apps/web/src/features/spread/`

- [x] 2. The full Spread
  - [x] 2.1 Radial canvas with zoom/pan and state glyphs
    - `layout.ts` (`d3-hierarchy`), `SpreadCanvas.tsx` (`d3-zoom`), `render.ts`; unit tests in `layout.test.ts`
    - _Requirements: FR-SPREAD-002_
  - [x] 2.2 Live append animation from the `spread` channel
    - _Requirements: FR-SPREAD-003_
  - [x] 2.3 REWIND replay with timecode
    - `RewindControl.tsx`
    - _Requirements: FR-SPREAD-005_
  - [x] 2.4 Find my candle from local node ids
    - `getLocalNodeIds` in `apps/web/src/lib/ghosts/index.ts`; `findMine` in `SpreadView.tsx`
    - _Requirements: FR-SPREAD-006_
  - [x] 2.5 Polling fallback and the lost-feed notice
    - `useSpreadFeed.ts`
    - _Requirements: FR-SPREAD-008_
  - [x] 2.6 TV mode; E2E-24 green
    - Local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed (`e2e/spread.spec.ts`)
    - _Requirements: FR-SPREAD-009, FR-SPREAD-008_

- [ ] 3. 5,000 synthetic nodes at ≥ 45 fps on a mid-range Android (screenshot to `docs/shots/`)
  - Performance budget from §7.6
  - Open: needs a mid-range Android device; no screenshot in docs/shots/

- [x]* 4. (S) City bubbles behind the `citymap` flag
  - Aggregate `GET /api/cities`, bands only, never per node (spec decision #56)
  - `apps/web/src/app/api/cities/route.ts`, `packages/chain-core/src/cities.ts`, `CityBubbles.tsx`
  - _Requirements: FR-SPREAD-010_
