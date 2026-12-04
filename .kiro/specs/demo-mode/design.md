# Design Document: `demo-mode`

## Overview

`/demo` follows the §17.3 beat sheet. Each beat is a component in `apps/web/src/features/demo/`, sequenced by
`DemoView`; every beat has a **Next ▶** button so nobody gets stuck, and `?reset=1` clears this browser's demo state.
During the beats the only server writes are one demo node per run (`POST /api/curse/demo`) and its lifecycle
events, plus the whitelisted `demo_complete` and `bot_game` analytics events (spec decision #4). Kavya and the game
run entirely in the browser, so the demo makes no `/api/rooms*` requests (FR-ENGINE-010).

The ghost name is pre-filled ("Riya"), stored only through `apps/web/src/lib/ghosts/`, and the payload preview shows
`{friend}`, never the typed name. All demo people, captions and images are fictional; illustrations are team-made.

Steering that applies: #[[file:.kiro/steering/ui-and-accessibility.md]] (keyboard, focus order, reduced motion),
#[[file:.kiro/steering/privacy.md]] (the ghost's name stays on the device), #[[file:.kiro/steering/ai-drafting.md]]
(cached example drafts), #[[file:.kiro/steering/games.md]] (the client-only bot).

## Architecture

```mermaid
flowchart LR
  A["Cold open (0–5 s)"] --> B["The rule: Accept the tape (5–9 s)"]
  B --> C["Your ghost, local (9–15 s)"]
  C --> D["AI openers + PayloadPreview (15–25 s)"]
  D --> E["Send and lift (25–30 s)"]
  E --> F["Kavya replies + one SWLS round (30–45 s)"]
  F --> G["The Spread: demo reel → real tree (45–55 s)"]
  G --> H["Demo Haunt peek (55–60 s)"]
  H --> I["End card: Curse a real friend"]
```

Server side, the demo node is prepared in the background after Accept the tape: pass (the link is never shown) →
`warm` → `summon`; "I sent it" posts `reached_out`. The demo invite is multi-use and hangs off the demo reel root.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `/demo` page | `apps/web/src/app/demo/page.tsx` | Route entry |
| `DemoView` | `apps/web/src/features/demo/DemoView.tsx` | Beat sequencing, **Next ▶**, `?reset=1`, laptop two-column / phone stacked layout, `demo_complete` |
| `ColdOpen`, `RulesBeat`, `GhostBeat` | `apps/web/src/features/demo/IntroBeats.tsx` | Beats 0–15 s; Accept the tape pre-focused; ghost name pre-filled |
| `DraftsBeat`, `PayloadPreview` | `apps/web/src/features/demo/DraftsBeat.tsx` | Three openers; the payload preview; cached examples badged "cached example" |
| `SendBeat` | `apps/web/src/features/demo/SendBeat.tsx` | Simulated share sheet → I sent it → lift |
| `GameBeat`, `startSwlsRound` | `apps/web/src/features/demo/GameBeat.tsx`, `swls.ts` | One Since We Last Spoke round against Kavya, client-only; `bot_game` event |
| `SpreadBeat` | `apps/web/src/features/demo/SpreadBeat.tsx` | Snapshot of `/api/chain` and `/api/stats` (no Realtime); camera from the demo reel to the real tree |
| `HauntPeek`, `DemoTag` | `apps/web/src/features/demo/HauntPeek.tsx` | The read-only demo Haunt |
| Demo Haunt fixtures | `apps/web/src/features/demo/fixtures.ts` | `DEMO_BONDS`, `DEMO_POLAROIDS`, `DEMO_SUMMON`; images in `apps/web/public/demo/` |
| Demo session | `apps/web/src/features/demo/session.ts` | `startDemoNode`, `liftDemoNode`, `readSaved`, `resetDemoState` |
| `DemoBadge` | `apps/web/src/components/shared/DemoBadge.tsx` | The visible DEMO GHOST · bot badge |
| Kavya | `packages/games/src/bot.ts` | `KAVYA` (label `DEMO GHOST · bot`, costume `diya_spirit`, spec decision #1) and `createBotSeat`; `swls.ts` runs her seat through the real room reducer in the browser |
| Cached openers | `packages/copy/src/opener-validator.ts` | `cachedDemoOpeners`, `DEMO_GHOST_NAME` |
| `POST /api/curse/demo` | `apps/web/src/app/api/curse/demo/route.ts` | Joins the demo reel through the demo invite and the `claim_invite` RPC; 20/h per IP |
| `POST /api/curse/root` | `apps/web/src/app/api/curse/root/route.ts` | **Curse a real friend**: retires a running demo node, then the normal root rules (spec decision #54) |
| Demo invite | `scripts/seed-demo.ts` (`pnpm seed:demo`) | Creates or refreshes the multi-use invite from `DEMO_INVITE_TOKEN` |
| Demo partition | `supabase/seed.sql` | Fixed demo players and the demo reel root, all `is_demo` |

The module doc names `apps/web/src/features/demo/demoHaunt.json`; the fixtures are the TypeScript module
`fixtures.ts`.

## Data Models

- **Demo partition** (`supabase/seed.sql`): fixed players, all `is_demo = true` and fictional; Kavya is also
  `is_bot = true`. The demo reel root is `DEMO_ROOT_NODE_ID` (`apps/web/src/lib/server/env.ts`).
- **Demo invite**: an `invites` row with `kind = 'demo'`, `from_node_id = DEMO_ROOT_NODE_ID` and a very high
  `max_claims`. Only the hash is stored; the raw 22-char `DEMO_INVITE_TOKEN` lives only in the environment and never
  reaches the browser.
- **Demo nodes**: `edge = 'demo'`, `is_demo = true`. Any child of a demo node is demo too (spec decision #24), so the
  partition is closed under descent and never counted.
- **Demo Haunt**: 5 bonds covering all four candle states, 6 Polaroid captions with alt text, one open summon.
- **Local state**: the demo run and the ghost name stay in the browser (`session.ts`, `apps/web/src/lib/ghosts/`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. P-STATS-b is shared with `impact-counters`.*

### Property P-STATS-b: Demo stays in the demo reel
*For any* history mixing demo and real activity, including concurrent activity, demo and bot nodes appear in
`/api/chain` only inside the demo reel.
**Validates: FR-SPREAD-007, FR-DEMO-002** · `packages/chain-core/src/stats.prop.test.ts`

## Error Handling

| Case | Behaviour |
|---|---|
| `POST /api/curse/demo` without the 18+ confirmation | `403 age_required` |
| More than 20 demo nodes an hour from one IP | `429 rate_limited`; the demo carries on locally |
| `DEMO_INVITE_TOKEN` not set | `500 internal`; the demo carries on locally |
| The visitor already has a real tape running | Their node is kept for "your candle" but never advanced |
| A replay of the demo | The visitor's earlier, still-running demo node is retired (`broken`) first |
| AI unavailable or not live | Cached example drafts, badged "cached example" (FR-AI-010) |
| Realtime off | Nothing changes: the Spread beat never uses Realtime and shows the latest `/api/chain` and `/api/stats` snapshot |
| **Curse a real friend** while a demo node is running | The demo node is retired (`broken`, never counted) and a normal root is created; a real tape already running (`already_cursed`) opens `/curse`; `rate_limited` shows when the next tape is ready; other errors use the shared error copy (spec decision #54) |

18+ is asked once per device for a real tape; the demo's acceptance never counts for one (spec decision #54).

## Testing Strategy

- **Property**: P-STATS-b in `packages/chain-core/src/stats.prop.test.ts` (with `impact-counters`).
- **Integration**: `supabase/tests/demo-real-tape.int.test.ts` (Curse a real friend from the same anonymous session).
- **E2E**: E2E-02 (≤ 60 s at 1280×800, per-beat budgets, driven by keyboard) and E2E-03 (≤ 60 s at 390×844) in
  `e2e/demo.spec.ts`; E2E-11 (no `/api/rooms*` requests in demo mode) in `e2e/arcade.spec.ts`, with
  `e2e/demo.spec.ts` checking the same for the demo's game; E2E-22 (axe-core on `/demo` and other key routes) in
  `e2e/a11y.spec.ts`; E2E-26 (`/demo` shows "cached example" with AI off) in `e2e/ai-off.spec.ts`.
- **Guard G5**: `e2e/demo.spec.ts` appends timings to `docs/demo-path.jsonl` and saves screenshots to
  `docs/shots/latest/`. Beat budgets and the reset procedure are in `docs/guidelines/demo-path.md`.
