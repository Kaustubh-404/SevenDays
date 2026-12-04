# Demo path guideline

**Owner:** B · **Read before touching:** `/demo`, demo data, the launch video · **Summarises:** spec §17.3, §22.2, §22.3, §24.3

`/demo` is the 60-second, no-login path for a first-time visitor on a laptop (1280×800, 1440×900; also 390×844). Every bot element is badged **DEMO GHOST · bot**. Demo data never enters public counts (P-STATS-a, P-STATS-b).

## The beat sheet (budgets asserted by E2E-02 and E2E-03)

| Time | Beat | What the visitor sees and does | Budget |
|---|---|---|---|
| 0–5 s | **Cold open** | Two columns: the tape (static → "SOMEONE PASSED YOU A TAPE. 7 DAYS.") and a "What you're about to see" checklist (4 ticks). Sound off, captions on. Auto-advances at 5 s | first frame ≤ 1.5 s |
| 5–9 s | **The rule** | Rules card; **Accept the tape** pre-focused; one click | ≤ 4 s |
| 9–15 s | **Your ghost** | Ghost field pre-filled "Riya" (editable; lock icon "stays in this browser"); memory chip "college canteen"; click **Draft** | ≤ 6 s |
| 15–25 s | **AI openers** | 3 drafts stream in; `PayloadPreview` auto-expands "This is everything that left your browser" showing `{friend}`, not "Riya". AI unavailable → cached drafts badged "cached example" | drafts ≤ 6 s |
| 25–30 s | **Send and lift** | "Send (demo)": a simulated share sheet → "I sent it" → 1.8 s lift, candle amber | ≤ 5 s |
| 30–45 s | **A game** | Kavya replies 🕯 → candle green → one round of *Since We Last Spoke*; pick Kavya's fib in one click; the fib glitches out; "Tell me more" shown | ≤ 15 s |
| 45–55 s | **The Spread** | Camera flies from the demo reel to the real tree; `StatsRail` shows real counts "as of hh:mm"; "Your candle" pulses in the demo reel | ≤ 10 s |
| 55–60 s | **The Haunt** | Read-only demo Haunt: 5 candle cards (all four states), 6 Polaroids, one open Summon. Final card: **Curse a real friend** + **Behind the tape** | ≤ 5 s |

## What must never break

- **No login, no phone needed**, and the whole path ≤ 60 s on a cold load at both viewports (G5 runs E2E-02/03 whenever UI files change).
- **Every beat has a "Next ▶" button**, so a visitor is never stuck.
- **AI off:** cached example drafts, labelled "cached example" (FR-AI-010, FR-DEMO-006).
- **Realtime off:** the Spread uses the latest `/api/stats` snapshot and polling (FR-DEMO-006).
- **The privacy proof is visible:** the payload preview shows `{friend}`, never the typed name.
- **Labels:** every bot or demo element shows **DEMO GHOST · bot** or **DEMO** (FR-DEMO-003). Demo nodes sit on the hollow, dotted demo reel and never count (FR-SPREAD-007).
- **The demo game is client-only:** no requests to `/api/rooms*` (E2E-11); only a whitelisted analytics event leaves the browser.
- Keyboard operable with visible focus and a logical order (FR-A11Y-002); reduced motion respected (FR-A11Y-004).

## Demo fixtures (all fictional; spec §24.3 and §12.12)

- **Kavya (DEMO GHOST · bot):** `@kavya_demo`, costume `diya_spirit` (Lantern Wisp; `docs/spec-decisions.md` #1), epitaph "Here lies… someone who still has your hoodie", `is_bot = true`.
- **Since We Last Spoke sets** (12 in the deck; examples): "I learned to surf in Goa / I adopted a one-eyed cat called Pixel / I was on a reality show (fib)"; "I ran a half marathon / I quit my first job after 3 months / I own a goat (fib)".
- **Demo bonds** (read-only demo Haunt, FR-DEMO-004):

| Bond | Flame | Band | Last together | Needs-you card |
|---|---|---|---|---|
| `@kavya_demo` | 86 | Lit | today | — |
| `@sam_demo` | 74 | Lit | 2 days ago | "Sunday call is rising" |
| `@arjun_demo` | 52 | Flickering | 5 days ago | "Your move in Coffin Drop" |
| `@rohan_demo` | 24 | Embers | 11 days ago | "A small hello would do it" |
| `@meera_demo` | 6 | Ghosting | 22 days ago | "Meera is turning back into a ghost. Play something?" |

- **Demo Polaroids (6):** "college canteen, 2019, the samosa incident"; "first salary chai 🕯"; "found the hoodie. not returning it."; "hostel terrace, 2am maggi, no regrets"; "Ohio snow vs Pune rain: who wins"; "the bench where we planned everything". CC0 or team-made illustrations; **no real people**.
- **Demo summon:** "Sunday call 📞", kind `call`, options Sat 19:00 / Sun 11:00 / Sun 20:00 IST, Kavya `yes` on Sun 11:00 and `maybe` on Sat 19:00, status `open`.
- **Demo Spread reel:** 1 root + 14 nodes, depth 4, 3 green ghost-born edges; hollow, dotted, labelled DEMO.

## Reset procedure

| Scope | How |
|---|---|
| One visitor's browser | Open `/demo?reset=1` (clears local demo state) |
| Local database | `pnpm db:reset` (migrations + `supabase/seed.sql` demo partition) |
| `sd-dev` or `sd-prod` demo partition | `pnpm seed:demo --env dev` or `pnpm seed:demo --env prod` (creates the demo invite whose raw token is `DEMO_INVITE_TOKEN`, plus the demo partition, via the API) |

After a reset, run `pnpm e2e:demo` against the environment and check `/api/stats` didn't move.

## Launch video shot list (≤ 2:50; spec §22.3)

Rules: the working product in the first 10 s; no live typing; one strong example; **real numbers only**, from a snapshot with its timestamp; replies labelled self-reported.

| # | Time | Shot |
|---|---|---|
| 1 | 0:00–0:08 | A phone buzzes; preview "you've been cursed 👻 7 days"; tap → CRT static, `PLAY ▶ SP 0014` |
| 2 | 0:08–0:16 | Black card; numbers roll in: `{N} cursed · {R} texted someone · {B} friendships rebuilt` (as of `{timestamp}`) |
| 3 | 0:16–0:32 | Kinetic text over static: the research line (Aknin & Sandstrom 2024) |
| 4 | 0:32–1:05 | Phone recording: tape → rules → pass 1 → ghost name with the lock → drafts + "what leaves your phone" → messaging app → "I sent it" → lift |
| 5 | 1:05–1:20 | The ghost's phone: "Someone remembered you." → Join → costume → bonded, a candle lights |
| 6 | 1:20–1:55 | The Haunt montage (real friends, with consent): flickering candle, Coffin Drop win, SWLS reveal, Polaroid, a summon confirmed |
| 7 | 1:55–2:15 | Laptop: The Spread in TV mode (`/spread?tv=1`), REWIND from the first seed |
| 8 | 2:15–2:36 | Privacy shown: the payload panel with `{friend}`; the property test run; the guard blocking a bad migration only if that really happened |
| 9 | 2:36–2:44 | Two real quotes as text cards (first names changed, with consent) |
| 10 | 2:44–2:50 | End card: "**Seven Days.** Be kind. Rewind." + URL |

Production: 1080p; captions burned in; our own synthesised audio (CC0 music only); show messaging apps as "your messaging app" with no logo close-ups; check the public upload in an incognito window.
