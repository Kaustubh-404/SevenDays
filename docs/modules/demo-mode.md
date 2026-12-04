# Module: `demo-mode`

| Field | Value |
|---|---|
| Owner | B (UI) + A (data) |
| Priority | P0 skeleton / P1 full |
| Depends on | all P0 modules |
| Branch | `mod/demo-mode` |
| Code | `apps/web/src/app/demo/page.tsx`, `apps/web/src/features/demo/` (beats, fixtures, demo Haunt JSON), `apps/web/src/app/api/curse/demo/route.ts`, `apps/web/src/features/demo/ui.tsx` (BotLabel, Screener; DemoBadge removed 2026-12-04, decision #63), `packages/games/src/bot.ts` (Kavya), `supabase/seed.sql`, `scripts/seed-demo.ts`, `e2e/demo.spec.ts` |
| Spec | §5.15, §12.12, §17.3, §22.2, §24.3 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-DEMO-001 | `/demo`: tape → local ghost → AI openers + payload preview → DEMO GHOST reply → one SWLS round → your candle on the real Spread, ≤ 60 s, no login | M | P0 skeleton / P1 full |
| FR-DEMO-002 | Demo nodes via `POST /api/curse/demo` (`edge='demo'`, `is_demo`), demo reel, 20/h per IP | M | P0 |
| FR-DEMO-003 | Every bot or demo element carries a visible **DEMO GHOST · bot** or **DEMO** badge | M | P0 |
| FR-DEMO-004 | Read-only demo Haunt: 5 bonds in all candle states, 6 Polaroids, one open summon, labelled DEMO | M | P1 |
| FR-DEMO-005 | **Curse a real friend** from `/demo` starts a real root tape | S | P1 |
| FR-DEMO-006 | Demo path works with AI off (cached drafts) and Realtime off (polling) | M | P0 |
| FR-AI-010 | Pre-generated demo drafts labelled "cached example" | M | P1 |
| FR-A11Y-002 | Fully keyboard-operable on laptop widths, visible focus, logical order on `/demo` | M | P0 |

## 2. Design summary

- Beat sheet (§17.3): cold open (≤ 5 s) → rule → ghost (pre-filled "Riya", stays in the browser) → AI openers with `PayloadPreview` → send and lift → Kavya replies + one SWLS round → The Spread → the demo Haunt peek. Each beat has a **Next ▶** button; `?reset=1` clears local demo state.
- Demo invite: `DEMO_INVITE_TOKEN` (raw token only in env; hash in DB) created by `scripts/seed-demo.ts`; demo visitors' nodes go under the demo reel root.
- Kavya (DEMO GHOST · bot): client-only bot from `packages/games/src/bot.ts` and a JSON deck; no `/api/rooms*` requests in demo mode (FR-ENGINE-010).
- Demo Haunt: fixture JSON in `apps/web/src/features/demo/demoHaunt.json` (5 bonds per §24.3, 6 Polaroid captions, one open summon); images are CC0 or team-made, no real people.
- AI off: cached example drafts shipped with the page (FR-AI-010); Realtime off: latest `/api/stats` snapshot.
- Analytics: only the whitelisted `demo_complete` / `bot_game` events via `POST /api/events` (spec decision #4).
- Keyboard: "Accept the tape" pre-focused; every beat reachable by Tab/Enter (FR-A11Y-002).
- G5 (`e2e/demo.spec.ts`, E2E-02/03) appends timings to `docs/demo-path.jsonl` and screenshots to `docs/shots/latest/`.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-STATS-b | Demo and bot nodes stay inside the demo reel and never count (shared with `impact-counters`) | `packages/chain-core/src/stats.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-02 | Demo path ≤ 60 s at 1280×800, per-beat budgets, screenshots saved |
| E2E-03 | Demo path ≤ 60 s at 390×844 |
| E2E-11 | Since We Last Spoke vs Kavya: no requests to `/api/rooms*` in demo mode |
| E2E-22 | axe-core on `/demo` and other key routes |
| E2E-26 | `/demo` shows "cached example" with AI off |

## 5. Tasks

- [x] 1.12 (A) Demo partition in `seed.sql`, demo invite, `POST /api/curse/demo` with 20/h per IP (FR-DEMO-002)
- [x] 1.12 (B) `/demo` beats 0–30 s with stubs for the rest; `DemoBadge` everywhere (FR-DEMO-001, FR-DEMO-003)
- [x] 1.12 E2E-02 ≤ 60 s with stubs for later beats (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
- [x] Cached example drafts + polling fallback (FR-DEMO-006, FR-AI-010)
- [x] 3.10 Beats 30–60 s: the game, The Spread, the demo Haunt (FR-DEMO-004)
- [x] 3.10 **Curse a real friend** (FR-DEMO-005) (retires the running demo node, creates a normal root: spec-decisions #54)
- [x] 3.10 Keyboard pass and focus order (FR-A11Y-002) (E2E-02 drives the whole demo by keyboard and checks focus order)
- [x] 3.10 G5 green at both viewports (E2E-02/03) (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)
- [ ] Two human dry runs on a cold load before launch (§23.2 question 6) — open: needs two human dry runs

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #1: Kavya uses costume `diya_spirit` (Lantern Wisp).
- Spec decision #4: `demo_complete` and `bot_game` events.
- Guideline: `docs/guidelines/demo-path.md` (beat budgets, what must never break, reset procedure).
