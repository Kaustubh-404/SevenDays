# UI overhaul progress log

Branch `mod/ui-overhaul`. Plan: `.kiro/specs/ui-overhaul/tasks.md`. Look: `docs/design/ui-brief.md`.
Newest entry at the bottom. Times are IST.

## 2026-12-04 00:45 — run start

- Baseline before any UI change: production build OK; `e2e/demo.spec.ts` on Desktop Chrome + Pixel 7: 9 passed,
  3 skipped (44.9 s). Demo total ≈ 15 s per run.
- `plans/ui-overhaul/raw/` is **empty**: no captures (C1–C5, R1–R2, S1–S5, F*, V1, P1) yet. Every image slot that
  needs one ships as a grey placeholder (listed in `ASSETS.md`) until P3 is re-run. Audio uses the CC0
  placeholders in the asset pack; paper uses the ambientCG CC0 textures.
- `docs/design/feedback.md` does not exist yet; checked at every phase boundary.
- Local Supabase is up (docker context `default`), so E2E runs locally against a production build.

## 2026-12-04 01:25 — P1 foundations and P2 object kit done

**P1** (tasks 1.1–1.9)
- Fonts: `scripts/assets/fonts.py` subsets the asset-pack faces into `apps/web/src/styles/fonts/` (next/font/local,
  `styles/fonts.ts`) and static TTFs into `src/assets/og-fonts/`. Retired faces deleted from `public/fonts` and the
  OG loader. Payload per route (English): Anek 65.5 KB (preloaded) + Shantell 29.4 + Yatra 15.3 + Sixtyfour 5.5 +
  DSEG7 ~5 ≈ 121 KB worst case, under 150 KB; Devanagari faces only download on Hindi text.
- Tokens: brief §2.1 palette, `--temp` (registered with `@property`, so it transitions), cold/warm mixing redeclared
  on every `[data-world]`; transitional aliases (`--tape`, `--line`, `--static`, `--tracking`) kept until P10.
  `lib/world.ts` (route table + `staticLevel`) and `components/shell/World.tsx`, mounted by AppChrome on every route.
- Textures: `scripts/assets/textures.py` → `public/fx/grain.webp` 17.7 KB, `public/paper/*` (2.7–18 KB). Grain and
  scanlines are one fixed layer each, behind content (z −1 in the world's stacking context), so they never dim text.
- Icons: one sprite (`scripts/assets/icons.mjs`, Phosphor duotone + Pixelarticons, 12 KB gz); `lucide-react`
  removed; a Lucide-compatible shim (`components/shared/icons.tsx`) kept call sites unchanged; every emoji icon
  replaced. Emoji removed from the `/g`, `/h`, `/r`, `/s` page titles (two E2E strings updated on purpose).
- Keys/switches/stamps: VCR keys (`.key-lantern`, `.key-ghost`), `SlideSwitch` / `ToggleSwitch` (real inputs),
  `Stamp` / `StampBox`; Calm and Sound toggles and the language switch rebuilt on them.
- Tiers: `lib/tier.ts` (pure `decideTier` + probe + governor), the pre-paint script copies `sd.fxTier` to
  `<html data-tier>`; NoiseCanvas now cycles 8 pre-baked frames (15 / 12 fps / still by tier).
- Sound: 13 trimmed CC0 cues in `public/sound/` (37 KB Opus / 62 KB AAC; `scripts/assets/audio.py`), loaded after the
  first gesture through `<audio>` elements (not `fetch`, which stays in `lib/api.ts`); synth fallback until decoded.
- Spec decisions #58–#69 logged.
- Properties: UIP-01, UIP-02 (contrast at every --temp), UIP-03, UIP-06, UIP-09, UIP-10.

**P2** (tasks 2.1–2.6): all 24 objects in `components/objects/` (3 sub-agents + me), `/dev/objects` gallery
(404 in production unless `SD_GALLERY=1`). Legacy `CandleFlame`, `CandleBadge`, `Lantern`, `AvatarCostume`,
`PolaroidCard` now render the new objects; the code-drawn costume and candle art is gone (grey placeholders until S4
and C1 land). Properties UIP-04, UIP-07, UIP-08.

**Privacy bug found and fixed.** UIP-08 found that a ghost name glued to a digit ("Riya2") survived memory redaction
and reached the draft request. Fixed in `packages/privacy/src/redact.ts` (letters-only word boundary); recorded in
`docs/pbt/2026-12-04-UIP-08.md`. **Needs owner A's review** (packages/privacy is A's module). The chokepoint scanner
was deliberately left unchanged (see the record).

Screens look unfinished between phases; that's expected. Shots: `docs/shots/latest/p1-*`, `p2-gallery-*`.
Ban count: 522 → 407 (fonts 0, emoji 0).

## 2026-12-04 03:30 — P4–P9 built by parallel agents; P3 partly (no captures yet)

Agents worked in parallel on disjoint file sets (scopes and rules: `docs/design/agent-brief.md`), each on its own
dev server and build dir (`NEXT_DIST_DIR`, added to `next.config.ts`). Their reports are summarised here.

- **P4 + P5 (tape landing, H1, curse flow, H2)**: `TapePlayer` = TV + cassette half in the slot + VCRPanel; no timer
  before the tap; H1 from `lib/fx/timelines/h1.ts`; SKIP ▶▶ from the tap; rules on a RentalSlip, one decision at a
  time, city opt-in as a second question after Accept; RENTED stamp; Calm + Language on the VCR panel; claimed =
  empty Sleeve + RENTED OUT. `/curse` steps on nested Worlds (twilight 0.15 → 0.5), static thins per step and per
  typed character; ghost name on a BlankLabel; drafts on MessageSlips + Receipt (`receiptLines`), duplicate chip row
  gone, "Use this one" pinned; SENT / NOT YET StampBoxes; H2 (2.4 s, `h2.ts`) with its Calm cross-fade; pass to 3 as
  blank tapes with COPY n OF 3; VCR status panel. The Pixi pass is replaced by a raw WebGL2 shader
  (`lib/fx/crt-gl.ts`), high tier only; Pixi + pixi-filters removed from the app and `docs/DEPENDENCIES.md`.
- **P6 (ghost landing H3, Haunt, H4, profiles)**: `/r` warm only with H3 (`h3.ts`) and a Calm toggle in a ⋯ sheet;
  `/haunt` lit rows (`features/haunt/LitRow.tsx`: Spine + Candle + ShadowPuppet + CostumeAvatar in a LightPool), no
  visible numbers, one primary action + ⋯ friend sheet, matchbox "Strike a match for Meera", reserved spines, H4
  (`h4.ts`); `/u` as an open sleeve; search, claim, settings, whispers, invites off cards.
- **P7 (/demo as a film, /spread, H7)**: laptop = R1 room (placeholder) left 60% + "In this screener" sleeve right 40%
  with chapter rows and timecodes, Back / ▶▶| Next, ⋯ sheet; the room swaps R1 → R2 at the lift and stays warm;
  phone = tight crop, tape-counter progress, Next pinned bottom-right; no auto-advance before the tap, a 3 s pausable
  countdown after the captions; one SCREENER COPY sticker per demo object; "DEMO GHOST · bot" word for word; demo
  Haunt peek on LitRows; plausible fib; RentalSlip end card with two StampBoxes; `DEMO.md` rewritten. `/spread` on
  the Reel with a pre-rendered glow sprite, H7 (`h7.ts`), hold-to-rewind, DSEG7 odometers with one number format;
  `/lab` as a cold-world screen.
- **P8 (Arcade, games, H6)**: games cupboard of GameBoxes (lid ajar + shadow when a room is open); shared header with
  the friend's lit row and handwritten turn state; key hints hidden on touch; Coffin Drop pieces by finish + emboss,
  `linear()` gravity drop, H6 (`h6.ts`); Envelopes + doors + candy jars; sealed index cards + the fib's tracking tear
  + TRUE stamps; Remember When on a J-card that folds into a case.
- **P9 (Wall, H5, Summons, About, states, OG, icons)**: Wall on StringLines; `/wall/new` H5 (`h5.ts`, 3 s develop,
  tap/shake to speed up); NOW SHOWING posters with ticket stubs + HOUSEFULL; `/about` as a sleeve back that says it
  is the privacy page; NO SIGNAL / PLEASE STAND BY (Rukawat ke liye khed hai) / chewed-tape 404 / TRACKING… states;
  all OG cards JPEG ≤ 200 KB via a dependency-free encoder (`lib/server/og-jpeg.ts`, cards 41–69 KB); icons rebuilt.
- **P3 (assets)**: `plans/ui-overhaul/raw/` is still empty, so 3.1–3.4 wait for the shoot. Done now: the sound cues
  (3.5, in P1), the tape footage re-rendered without the drawn cassette and lantern glow (flash check passed), every
  code-drawn asset deleted (costume presets, candle/lantern/cassette SVGs, demo Polaroid SVGs, old OG PNGs),
  `ASSETS.md` written (every shipped file + every grey placeholder), `docs/CREDITS.md` updated.
- **Cleanup (P10 start)**: transitional token aliases removed; `ui-bans --strict` = 0 hits, baseline emptied;
  `docs/guidelines/design-system.md` rewritten for the new system; steering updated.

Incident: one agent ran Prettier over all of `apps/web/src/features/` (formatting only; checks green afterwards).

## 2026-12-04 05:25 — P10 QA

- **Checks (production build):** typecheck, lint, `pnpm test` 661, `pnpm test:props` 152, `trace:check`, `pnpm guards`
  (G1–G9) all green. `ui-bans --strict`: 0 hits (baseline empty). `npx impeccable detect apps/web/src`: no findings
  (the stale Inter waiver was removed from `.impeccable/config.json`).
- **E2E, full suite, Pixel 7 + Desktop Chrome, workers 1:** 75 passed / 37 skipped (project guards) with 2 failures
  in FR-TAPE-001, then both fixed and re-run green (tape + calm specs: 20 passed). Demo path ≈ 14.3 s of app time
  (budget 60 s) on both projects.
- **Fixed during QA:**
  - Coffin Drop: keys read a stale `selected`/`drop` closure (latest-ref pattern now); the E2E-10 script hit the
    room's 10 moves/s limit (429) against the fast production build, so `drop()` now paces at 150 ms (test change).
  - `AppChrome` read `useSearchParams` inside a Suspense boundary, so every static route bailed out to client
    rendering and the server HTML was replaced on hydration. TV mode now reads the URL on the client only.
  - Tape video sources attach after the load event + idle; the poster is 360×640 (43 KB) and preloaded
    (`media.test.ts` and FR-TAPE-001 updated on purpose).
  - The Spread's demo reel label is a SCREENER COPY stamp (was "DEMO"); the Spread heading isn't OSD in the warm world.
  - Placeholders and light pools follow the nearest world (`--placeholder` mixed by `--temp`).
  - Demo E2E screenshots wait 400 ms for slips to finish sliding in (outside the beat budgets).
- **Lighthouse mobile** (simulated throttling, production): `/t` 85–91 / A11y 100, `/demo` 72–74 / 100, `/haunt`
  77–79 / 100. Devtools throttling: `/t` 95, `/demo` 91, `/haunt` 73. **Open:** `/demo` and `/haunt` miss 85 under
  simulated throttling; `/haunt` (no session) redirects to `/haunt/claim`, whose form waits for `/api/me`.
- **Calm:** E2E-18 green (calm tape landing, curse, lift cross-fade). Production Calm shots `final-calm-*`.
- **Screenshots:** production build, `docs/shots/latest/` (`e2e-02-1280x800-*`, `e2e-03-390x844-*` incl. `5-lift`,
  `final-*` at 390/360/1280, `final-calm-*`). The agents' dev-server review shots moved to `docs/shots/dev-review/`.
- **Disk:** the machine hit 100% (ENOSPC) mid-run; the agents' extra build dirs (`apps/web/.next-*`, ~3.5 GB) were
  deleted. 3.5 GB free now; anything else on the disk is not ours.

### Still open
1. **Captures** (P3 3.1–3.4): `plans/ui-overhaul/raw/` is empty. Every photographed object is a grey placeholder
   (`ASSETS.md`). For the 15:00 video this matters most for **R1/R2 (the /demo room), C1 (every candle), V1 (the
   cassette)**. Drop files in `raw/` with SHOOT_LIST IDs and re-run `scripts/assets/*`, then wire them into
   `Placeholder` slots (Candle, Cassette, TV, Room, Spine, StringLine, CostumeAvatar via `COSTUME_ART`).
2. **Performance** (10.2): see above.
3. **Owner A review:** `packages/privacy/src/redact.ts` boundary fix (`docs/pbt/2026-12-04-UIP-08.md`); a bond flame
   in the room projection would let the game header candle show the real flame.
4. **Native-speaker check** of the new Hinglish and Hindi strings (§7 culture), incl. remaining "diya" deck words.
5. `EndCard.tsx` duplicates `StartTapeButton`'s root-tape flow (same request); worth a shared render prop.
6. The H6 creak doesn't rise in pitch (needs a rate option in `lib/sound`).
7. Nothing is committed: the branch has no commits yet.
