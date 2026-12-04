# Implementation Plan: `ui-overhaul`

Phase N matches prompt N in `plans/ui-overhaul/KIRO_PROMPTS.md`. Do one phase per run, in order (P3 can run whenever
the captures arrive). Tick a box only when its code is merged and its check is green. Every phase ends with the
**phase gate**:

> **Gate:** `pnpm typecheck && pnpm lint && pnpm test && pnpm test:props && pnpm guards` green;
> `pnpm e2e:demo` green on Pixel 7 and Desktop Chrome with the demo ≤ 60 s; production-build screenshots
> (`pnpm build && pnpm --filter web start`) at 390×844, 360×740 and 1280×800 in `docs/shots/latest/`, each one
> looked at; Calm checked on the phase's hero moment; `node scripts/guards/ui-bans.mjs --update-baseline` run so the
> baseline only shrinks. _Requirements: UI-DOD-01…04_

- [x] 0. Setup (this run)
  - [x] 0.1 Brief and asset manifest copied into the repo
    - Files: `docs/design/ui-brief.md`, `docs/design/asset-manifest.md`
    - Check: `diff` against `plans/ui-overhaul/` sources is empty
  - [x] 0.2 Steering for the UI world
    - Files: `.kiro/steering/ui-world.md` (fileMatch `apps/web/src/**`, `packages/copy/**`, `e2e/**`);
      `.kiro/steering/ui-and-accessibility.md` points to it instead of the retired fonts
    - Check: the front matter parses; links resolve
  - [x] 0.3 Guard G9 and its hook
    - Files: `scripts/guards/ui-bans.mjs`, `scripts/guards/ui-bans-baseline.json` (522 hits in 102 files),
      `scripts/guards/run-all.mjs`, `.github/workflows/ci.yml`, `.kiro/hooks/ui-bans-after-write.json`
    - Check: `pnpm guards` passes; a probe file with a new ban makes `ui-bans.mjs --hook` exit 1
    - _Requirements: UI-BAN-02, UI-BAN-03_

- [x] 1. P1 foundations: tokens, type, texture, browser surfaces, icons, keys, switches, tiers
  - [x] 1.1 Log the brief's spec changes before the code changes
    - Files: `docs/spec-decisions.md` (rows #58 onward: typography; lift 2.4 s; develop 3 s; one filmed candle;
      paper-cut avatars; SCREENER COPY vs FR-DEMO-003; OFFLINE DRAFTS vs FR-DEMO-006; `/demo` auto-advance and one
      progress system vs FR-DEMO-001; SKIP always visible vs FR-TAPE-007; WebGL2 vs FR-TAPE-012 / #55)
    - Check: G2 copy lint passes; each row names the FR ID it changes
    - _Requirements: UI-CORE-07, UI-H1-03, UI-H1-06, UI-H2-01, UI-H5-01, UI-SCR-03_
  - [x] 1.2 Fonts: subset, self-host, retire the old faces
    - Files: `scripts/assets/fonts.sh` (fontTools), `apps/web/src/styles/fonts/*.woff2`, `apps/web/src/styles/fonts.ts`,
      `apps/web/src/app/layout.tsx`, `apps/web/src/styles/globals.css` (remove `@font-face` blocks),
      `apps/web/src/assets/og-fonts/*` + `apps/web/src/lib/server/og.tsx` (TTF/WOFF for `next/og`),
      `apps/web/src/features/spread/render.ts` (canvas font), `apps/web/public/fonts/` (old files deleted, OFL texts
      kept in `LICENSES/`), `docs/CREDITS.md`, `docs/DEPENDENCIES.md`
    - Check: `ui-bans.mjs` reports 0 `font` hits; DSEG7 file hash equals the asset pack's; production build shows
      ≤ 150 KB of fonts per route (DevTools network, `/t`, `/demo`, `/haunt`)
    - _Requirements: UI-TOK-03, UI-TOK-04, UI-TOK-05, UI-PERF-01_
  - [x] 1.3 Tokens and the `--temp` system
    - Files: `apps/web/src/styles/tokens.css`, `apps/web/src/styles/globals.css` (`@theme inline`, `@property --temp`,
      type-role utilities `font-body`, `font-spine`, `font-sign`, `font-osd`, `font-clock`, `font-hand`,
      `font-hand-deva`, `--curse-left` → Sixtyfour `SCAN`), `apps/web/src/lib/world.ts`,
      `apps/web/src/components/shell/World.tsx`, every `apps/web/src/app/**/page.tsx` (wrap in `<World>`)
    - Check: **Property UIP-01**, **UIP-02**, **UIP-09** green (`world.prop.test.ts`, `styles/contrast.prop.test.ts`);
      `pnpm typecheck` finds no use of a removed token
    - _Requirements: UI-WORLD-01…05, UI-TOK-01, UI-TOK-02, UI-TOK-06, UI-CORE-04_
  - [x] 1.4 Grain, static, scanlines
    - Files: `scripts/assets/grain.sh`, `apps/web/public/fx/grain.webp` (≤ 20 KB),
      `apps/web/src/components/tape/NoiseCanvas.tsx` (8 pre-baked `ImageBitmap` frames), `Scanlines.tsx`, `globals.css`
    - Check: `grain.webp` ≤ 20 KB; E2E-18 (`e2e/calm.spec.ts`) still sees a still frame under Calm; no grain layer
      inside any element with an `<img>` (unit test on the grain utility's selector)
    - _Requirements: UI-TOK-07, UI-MOT-04, UI-PERF-01_
  - [x] 1.5 Browser surfaces
    - Files: `apps/web/src/styles/globals.css` (selection, caret, scrollbars, underline offset, `accent-color`, focus
      rings with `--focus-dark` / `--focus-paper`)
    - Check: E2E-22 (`e2e/a11y.spec.ts`) zero serious/critical; focus ring visible on a VCR key at 1280×800 screenshot
    - _Requirements: UI-TOK-08, UI-A11Y-01_
  - [x] 1.6 Icon sprite; emoji and Lucide icons out
    - Files: `apps/web/public/icons/sprite.svg`, `apps/web/src/components/shared/Icon.tsx`, every file `ui-bans.mjs
      --list` reports with `emoji`, every `lucide-react` import under `apps/web/src`, `apps/web/package.json`,
      `docs/DEPENDENCIES.md` (`@phosphor-icons/core`, `pixelarticons` as devDependencies; `lucide-react` removed)
    - Check: `ui-bans.mjs` reports 0 `emoji` hits; `grep -rn lucide-react apps/web/src` is empty; unit test: every
      `<Icon name>` used exists in the sprite
    - _Requirements: UI-TOK-09_
  - [x] 1.7 VCR keys, stamp boxes, SlideSwitch
    - Files: `apps/web/src/components/shared/Button.tsx` (same exports, new skin), `apps/web/src/components/objects/
      SlideSwitch.tsx`, `apps/web/src/components/objects/Stamp.tsx`, `apps/web/src/components/shared/CalmToggle.tsx`,
      `SoundToggle.tsx` (rebuilt on `SlideSwitch`)
    - Check: **Property UIP-10** green; unit tests for `StampBox` Enter/Space; E2E-18 "the control animates" still green
    - _Requirements: UI-OBJ-03, UI-OBJ-04_
  - [x] 1.8 Device tiers
    - Files: `apps/web/src/lib/tier.ts`, `apps/web/public/calm-init.js` (copy `sd.fxTier` to `data-tier`),
      `apps/web/src/lib/calm-init.test.ts`, `apps/web/src/styles/globals.css` (`tier-*` variants),
      `apps/web/src/components/shell/Providers.tsx`
    - Check: **Property UIP-03** green; `calm-init.test.ts` covers the tier copy
    - _Requirements: UI-MOT-03, UI-MOT-04_
  - [x] 1.9 Strip the generic card styling from shared primitives
    - Files: `apps/web/src/components/shared/{Sheet,States,OfflineBanner,Toaster}.tsx`,
      `apps/web/src/components/shell/AppChrome.tsx` (also the two `text-[10px]` hits)
    - Check: `ui-bans.mjs --list` shows no hits in `components/shared/` or `components/shell/`; all E2E green
    - _Requirements: UI-CORE-03, UI-TOK-04_

- [x] 2. P2 object kit
  - [x] 2.1 Placeholder and seeded variation
    - Files: `apps/web/src/components/objects/Placeholder.tsx`, `apps/web/src/lib/fx/seed.ts`
    - Check: **Property UIP-06** green
    - _Requirements: UI-CORE-02, UI-TOK-07_
  - [x] 2.2 Paper textures
    - Files: `scripts/assets/paper.sh`, `apps/web/public/paper/*.webp|avif` (each ≤ 60 KB, from ambientCG Paper003,
      Paper006, Tape005, CardboardSet001), `ASSETS.md`, `docs/CREDITS.md`
    - Check: file sizes; every file has an `ASSETS.md` row
    - _Requirements: UI-DOD-06, UI-PERF-01_
  - [x] 2.3 Cold objects: `TV`, `VCRPanel`, `Cassette`, `Odometer`, `Reel`
    - Files: `apps/web/src/components/objects/{TV,VCRPanel,Cassette,Odometer,Reel}.tsx`,
      `apps/web/src/features/spread/format.ts`
    - Check: **Property UIP-07** green; unit tests for each Calm branch
    - _Requirements: UI-OBJ-01, UI-OBJ-05, UI-H7-06_
  - [x] 2.4 Paper objects: `RentalSlip`, `Stamp`, `Receipt`, `MessageSlip`, `Sticker`, `JCard`, `Envelope`, `Poster`,
    `TicketStub`, `Sleeve`, `GameBox`
    - Files: `apps/web/src/components/objects/*.tsx`
    - Check: **Property UIP-08** green (`receipt.prop.test.ts`); 360 px gallery screenshot has no horizontal scroll
    - _Requirements: UI-OBJ-01, UI-OBJ-06, UI-SCR-03_
  - [x] 2.5 Warm objects: `Candle` (the only candle), `LightPool`, `ShadowPuppet`, `CostumeAvatar`, `Polaroid`,
    `StringLine`, `Spine`
    - Files: `apps/web/src/components/objects/*.tsx`; `apps/web/src/components/candle/*` and
      `apps/web/src/components/costumes/AvatarCostume.tsx` re-exported from the new objects so call sites keep working
    - Check: **Property UIP-04** green; flicker uses WAAPI on `transform`/`opacity` only (unit test on keyframes)
    - _Requirements: UI-OBJ-01, UI-OBJ-02, UI-CORE-01_
  - [x] 2.6 Dev gallery
    - Files: `apps/web/src/app/dev/objects/page.tsx` (404s when `NODE_ENV === "production"`)
    - Check: gallery screenshots at 390×844 and 1280×800 in cold, twilight and warm; production build returns 404
    - _Requirements: UI-OBJ-05_

- [ ] 3. P3 asset processing (run when `plans/ui-overhaul/raw/` has captures; anything missing keeps its placeholder)
  - Open: `raw/` was still empty at 05:15 IST on 4 Dec. 3.1–3.4 wait for the shoot; the scripts are ready
    (`scripts/assets/*`). Re-run them, then swap the `Placeholder` ids listed in `ASSETS.md` for the real files.
  - [ ] 3.1 Flames, smoke, match, candle stills (C1–C5)
    - Files: `scripts/assets/flame.sh`, `apps/web/public/fx/{flame-sprite.webp,flame-hero.mp4,smoke.webp,match.webp,
      candle-*.avif}`
    - Check: sprite ≤ 60 KB; smoke ≤ 40 KB; hero loop ≤ 200 KB
    - _Requirements: UI-OBJ-02, UI-PERF-01_
  - [ ] 3.2 Room pair (R1, R2) graded cold and warm
    - Files: `scripts/assets/grade.sh`, `apps/web/public/room/{r1,r2}-{900,1600}.{avif,webp}`
    - Check: phone files ≤ 120 KB; R1 and R2 align (difference image shows only the light change)
    - _Requirements: UI-SCR-11, UI-SCR-12, UI-PERF-01_
  - [ ] 3.3 Scans: handwriting (S1), stamps (S2), papers (S3), silhouettes (S4), stubs (S5)
    - Files: `apps/web/public/paper/*`, `apps/web/public/ink/*.svg`, `apps/web/public/costumes/<costume_id>.svg` (the
      12 IDs from `@sd/contracts`), `apps/web/src/components/costumes/presets.tsx` (code-drawn art deleted)
    - Check: unit test: every contract costume ID has an SVG; `ui-bans.mjs` clean on `components/costumes/`
    - _Requirements: UI-CORE-01, UI-SCR-05_
  - [ ] 3.4 Cassette (V1 or Blender render)
    - Files: `apps/web/public/tape/cassette*.webp`, `apps/web/src/components/objects/Cassette.tsx` (label area)
    - Check: gallery screenshot with a live label in Shantell Sans and in Kalam
    - _Requirements: UI-OBJ-01_
  - [x] 3.5 Foley and placeholders into `lib/sound`
    - Files: `scripts/assets/audio.sh`, `apps/web/public/sound/*.{opus,m4a}`, `apps/web/src/lib/sound/cues.ts`,
      caption strings in each feature's `strings.ts` (en, hinglish, hi)
    - Check: total ≤ 120 KB; G2 copy lint (key parity); unit test: every cue has a caption in all three languages
    - _Requirements: UI-MOT-05_
  - [x] 3.6 Delete the old assets; write the inventory
    - Files: `apps/web/public/tape/*` (old), `apps/web/public/demo/polaroid-*.svg`, old candle/lantern/cassette SVG
      drawings, old `public/og/*.png` and `public/icons/*.png` once replacements exist, `ASSETS.md`, `docs/CREDITS.md`
    - Check: `grep -rn "polaroid-[0-9].svg\|og-default.png" apps/web/src` empty; every `public/` file has an
      `ASSETS.md` row
    - _Requirements: UI-CORE-01, UI-CORE-02, UI-DOD-06_

- [x] 4. P4 tape landing and H1
  - [x] 4.1 H1 timeline and its Calm variant
    - Files: `apps/web/src/lib/fx/timelines.ts`, `apps/web/src/lib/fx/haptics.ts`, `apps/web/src/lib/fx/useTimeline.ts`
    - Check: **Property UIP-05** green for H1
    - _Requirements: UI-H1-02, UI-H1-05, UI-MOT-06, UI-CORE-05_
  - [x] 4.2 `/t/[token]` on TV + Cassette + VCRPanel; no timer before the tap; SKIP always visible
    - Files: `apps/web/src/features/curse/TapeLanding.tsx`, `StartTapeButton.tsx`,
      `apps/web/src/components/tape/{TapePlayer,OsdBar,CaptionCard,Cassette}.tsx`, `apps/web/src/features/curse/strings.ts`
    - Check: `e2e/tape.spec.ts` green, with FR-TAPE-007 updated on purpose (SKIP from the start); E2E-18 green
    - _Requirements: UI-H1-01, UI-H1-02, UI-H1-03, UI-SCR-01, FR-TAPE-002…004_
  - [x] 4.3 Rules on a RentalSlip, one decision at a time; city opt-in after Accept; RENTED stamp
    - Files: `apps/web/src/features/curse/TapeLanding.tsx`, `apps/web/src/features/curse/ui.tsx`, `strings.ts`
    - Check: `e2e/core-loop.spec.ts` (E2E-01) green; "Accept the tape" accessible name unchanged
    - _Requirements: UI-H1-04, UI-SCR-01_
  - [x] 4.4 Language and Calm SlideSwitches on the VCRPanel; "already claimed" Sleeve with RENTED OUT
    - Files: `apps/web/src/features/curse/{TapeLanding,StatusScreens}.tsx`
    - Check: E2E-22 on `/t`; the Calm switch reachable by keyboard on `/t`
    - _Requirements: UI-A11Y-02, UI-SCR-01_
  - [x] 4.5 `/demo` cold open: no 5 s auto-advance; visible, pausable countdown
    - Files: `apps/web/src/features/demo/{IntroBeats,DemoView}.tsx`, `apps/web/src/features/demo/strings.ts`,
      `e2e/demo.spec.ts` (`cold` budget re-derived, total still ≤ 60 s)
    - Check: `pnpm e2e:demo` on Pixel 7 and Desktop Chrome
    - _Requirements: UI-H1-06, UI-A11Y-02, FR-DEMO-001_
  - [x] 4.6 `/t` OG image
    - Files: `apps/web/src/app/t/[token]/opengraph-image.tsx`, `apps/web/src/lib/server/og.tsx`,
      `apps/web/src/lib/server/og.prop.test.ts`, `docs/og-snapshots/*`
    - Check: JPEG ≤ 200 KB, no names; E2E-05 (`e2e/crawler-safety.spec.ts`) green; G6 snapshots regenerated on purpose
    - _Requirements: UI-SCR-14_
  - [x] Gate (shots: before the tap, mid-captions, the slip, after the stamp, Calm)

- [x] 5. P5 curse flow and H2
  - [x] 5.1 Twilight and static thinning across the steps
    - Files: `apps/web/src/features/curse/{CurseFlow,flow}.tsx`, `apps/web/src/lib/world.ts`
    - Check: **Property UIP-09** green; E2E-18 green
    - _Requirements: UI-WORLD-03_
  - [x] 5.2 Warm-up pass and name-your-ghost on cassette labels
    - Files: `apps/web/src/features/curse/{PassStep,PassComposer,GhostStep}.tsx`, `strings.ts`
    - Check: E2E-04 (`e2e/privacy-canary.spec.ts`) green; the ghost name appears only in the label's DOM text (no
      `data-*`, URL, title or CSS variable)
    - _Requirements: UI-SCR-02, UI-CORE-06, FR-CURSE-011_
  - [x] 5.3 Drafts: MessageSlips, tone/language switches, Receipt, pinned "Use this one", OFFLINE DRAFTS
    - Files: `apps/web/src/features/curse/DraftStep.tsx`, `apps/web/src/features/demo/DraftsBeat.tsx`, `strings.ts`,
      `e2e/ai-off.spec.ts` and `e2e/demo.spec.ts` (`cached-badge` text updated on purpose)
    - Check: **Property UIP-08** green; E2E-04 and E2E-26 green; `payload-preview` and `draft-card` test IDs unchanged
    - _Requirements: UI-SCR-02, UI-SCR-03, FR-AI-002, FR-DEMO-006_
  - [x] 5.4 Send: editable slip, labelled share buttons, SENT / NOT YET stamp boxes
    - Files: `apps/web/src/features/curse/{SendStep,ShareButtons}.tsx`, `apps/web/src/features/demo/SendBeat.tsx`
    - Check: E2E-01 green; "I sent it" accessible name unchanged; the demo's simulated share sheet stays ≥ 2 s
    - _Requirements: UI-SCR-02, UI-H2-03_
  - [x] 5.5 H2 and its Calm version
    - Files: `apps/web/src/lib/fx/timelines.ts`, `apps/web/src/components/tape/LiftSequence.tsx`,
      `apps/web/src/features/curse/LiftedStep.tsx`, `apps/web/src/lib/fx/crt-gl.ts` (power-off on high tier),
      `apps/web/src/components/shell/World.tsx` (`--temp` transition), `e2e/demo.spec.ts` (`5-lift` shot)
    - Check: **Property UIP-05** green for H2 (total 2400 ms); E2E-18 lift assertions green; a 5-frame strip at 0,
      400, 900, 1500, 2400 ms
    - _Requirements: UI-H2-01, UI-H2-02, UI-H2-03, UI-WORLD-05, FR-CURSE-013_
  - [x] 5.6 Pass to 3 with the dubbing; VCR status panel
    - Files: `apps/web/src/features/curse/{LiftedStep,PassCandleRow,VcrStep,HomeScreen}.tsx`
    - Check: E2E-01 and E2E-17 (`e2e/lapse.spec.ts`) green
    - _Requirements: UI-SCR-02, FR-TAPE-008, FR-CURSE-016_
  - [x] Gate (shots: every step + Calm + the lift strip)

- [x] 6. P6 ghost landing, Haunt, H3, H4
  - [x] 6.1 `/r/[token]` and H3
    - Files: `apps/web/src/features/ghost/GhostLanding.tsx`, `apps/web/src/features/ghost/strings.ts`,
      `apps/web/src/app/r/[token]/{page,opengraph-image}.tsx`
    - Check: E2E-07/08/25 (`e2e/ghost-link.spec.ts`) green; no canvas or static layer in the `/r` DOM (assert in the spec)
    - _Requirements: UI-H3-01…05, UI-WORLD-04_
  - [x] 6.2 `/haunt` lit rows, needs-you strip, empty shelf, one primary action per row
    - Files: `apps/web/src/features/haunt/{HauntHome,CandleCard,MinimalCard,InviteCard,ui}.tsx`,
      `apps/web/src/features/haunt/strings.ts`
    - Check: E2E-09 (`e2e/haunt.spec.ts`) green; **Property UIP-04**; no visible digits in candle rows (spec assertion)
    - _Requirements: UI-SCR-04, FR-BOND-014, FR-CANDLE-008_
  - [x] 6.3 H4 relight
    - Files: `apps/web/src/lib/fx/timelines.ts`, `apps/web/src/features/haunt/CandleCard.tsx`
    - Check: **Property UIP-05** for H4; `e2e/arcade.spec.ts` FR-CANDLE-003 green
    - _Requirements: UI-H4-01, UI-H4-02_
  - [x] 6.4 `CostumeAvatar` and `ShadowPuppet` everywhere; `/u/[handle]` sleeve
    - Files: `apps/web/src/features/haunt/{ProfileView,ProfileParts,ProfileEditor}.tsx`,
      `apps/web/src/components/costumes/*`
    - Check: E2E-16 green; costume IDs unchanged (`@sd/contracts` diff empty)
    - _Requirements: UI-SCR-05_
  - [x] 6.5 Demo Haunt peek with one SCREENER COPY stamp
    - Files: `apps/web/src/features/demo/HauntPeek.tsx`, `apps/web/src/features/demo/strings.ts` (`demo_tag`),
      `e2e/demo.spec.ts` (FR-DEMO-003 test updated on purpose: one stamp per demo object, "DEMO GHOST · bot" on every
      Kavya label)
    - Check: `pnpm e2e:demo`; `ui-bans.mjs` clean on `features/demo/HauntPeek.tsx`
    - _Requirements: UI-CORE-07, FR-DEMO-003, FR-DEMO-004_
  - [x] 6.6 `/h` OG image
    - Files: `apps/web/src/lib/server/og.tsx`, `apps/web/src/app/h/[token]/page.tsx`
    - Check: JPEG ≤ 200 KB; G6 snapshots regenerated on purpose
    - _Requirements: UI-SCR-14_
  - [x] 6.7 The Haunt's secondary screens (not in brief §6, but they carry ban hits): search, claim, settings,
    whispers, invites
    - Files: `apps/web/src/features/haunt/{HandleSearch,HandleField,ClaimFlow,SettingsView,WhisperList,HauntInvite}.tsx`,
      `apps/web/src/app/{haunt/search,haunt/claim,settings,h/[token]}/page.tsx`
    - Check: E2E-09/16/23 (`e2e/haunt.spec.ts`) green; `ui-bans.mjs --list` shows no hits under `features/haunt/`
    - _Requirements: UI-CORE-03, UI-TOK-09_
  - [x] Gate (shots: `/r` before and after lighting, `/haunt` in all four bands, empty Haunt, `/u`, the peek, Calm)

- [x] 7. P7 `/demo` as a film, the Spread, H7
  - [x] 7.1 Laptop `/demo`: room left 60%, sleeve chapter list right 40%, Back, ▶▶| Next, R1 → R2 at the lift
    - Files: `apps/web/src/features/demo/{DemoView,session}.tsx|ts`, `apps/web/src/features/demo/strings.ts`
    - Check: E2E-02 at 1280×800 green; screenshot shows nothing cut off and no empty lower half
    - _Requirements: UI-SCR-11, FR-DEMO-001, FR-A11Y-002_
  - [x] 7.2 Phone `/demo`: tight room crop, tape counter progress, Next bottom-right, ⋯ sheet
    - Files: `apps/web/src/features/demo/DemoView.tsx`, `e2e/demo.spec.ts` (`demo-checklist` assertion replaced on
      purpose by the single progress system)
    - Check: E2E-03 at 390×844 green
    - _Requirements: UI-SCR-12_
  - [x] 7.3 "Start over" with a confirm sheet, away from navigation; end card RentalSlip
    - Files: `apps/web/src/features/demo/DemoView.tsx`
    - Check: FR-DEMO-005 test green; "Curse a real friend" and "Behind the tape" names unchanged
    - _Requirements: UI-OBJ-03, UI-SCR-11, FR-DEMO-005_
  - [x] 7.4 A plausible demo fib
    - Files: `apps/web/src/features/demo/{swls,fixtures}.ts`, `apps/web/src/features/demo/strings.ts`
    - Check: G2 copy lint; E2E-02/03 still reach the reveal
    - _Requirements: UI-SCR-12_
  - [x] 7.5 `/spread` Reel and H7
    - Files: `apps/web/src/features/spread/{SpreadView,SpreadCanvas,render,RewindControl,StatsRail,ListView,Legend}.tsx|ts`,
      `apps/web/src/features/spread/strings.ts`
    - Check: E2E-24 (`e2e/spread.spec.ts`) green; **Property UIP-07**; 30 fps cap verified on low tier
    - _Requirements: UI-H7-01…06, FR-SPREAD-008, FR-SPREAD-009_
  - [x] 7.6 `DEMO.md` matches the new beats
    - Files: `DEMO.md`
    - Check: every beat name and timing in `DEMO.md` matches `e2e/demo.spec.ts`
    - _Requirements: UI-SCR-11_
  - [x] Gate (the full `/demo` shot set, including `5-lift`)

- [x] 8. P8 Arcade, games, H6
  - [x] 8.1 The games cupboard
    - Files: `apps/web/src/features/arcade/{ArcadePage,GameTile}.tsx`, `strings.ts`
    - Check: E2E-10 green
    - _Requirements: UI-SCR-06_
  - [x] 8.2 Shared game header; hide key hints on touch
    - Files: `apps/web/src/features/arcade/{RoomChrome,TurnIndicator,SeatBadge,RoomView,KavyaRoom}.tsx`
    - Check: FR-DEMO-003 Kavya room test green; key hint hidden under `(pointer: coarse)` (spec assertion)
    - _Requirements: UI-SCR-06, UI-CORE-07_
  - [x] 8.3 Coffin Drop rack and H6
    - Files: `apps/web/src/features/arcade/boards/{CoffinDropBoard,fx}.tsx`, `apps/web/src/lib/fx/timelines.ts`
    - Check: **Property UIP-05** for H6; `e2e/arcade.spec.ts` FR-G-COFFIN tests green; keyboard play works
    - _Requirements: UI-H6-01…04, FR-A11Y-003_
  - [x] 8.4 Trick or Treat, Since We Last Spoke, Remember When
    - Files: `apps/web/src/features/arcade/boards/{TrickOrTreatBoard,SwlsBoard,RememberWhenBoard,TrackingBoard}.tsx`
    - Check: E2E-11/12/13/19 (`e2e/arcade.spec.ts`) and `e2e/remember-when.spec.ts` green; the SWLS fib tear is the only warm-world glitch
    - _Requirements: UI-SCR-07_
  - [x] 8.5 After-game and share cards
    - Files: `apps/web/src/features/arcade/{AfterGame,ShareCard,ShareLinkSheet,RoomMenu,MemoryFightCard}.tsx`
    - Check: `ui-bans.mjs --list` shows no hits under `features/arcade/`
    - _Requirements: UI-CORE-03_
  - [x] Gate (shots: each game mid-play and at the end, Calm)

- [x] 9. P9 Wall, Summons, About, states, OG, icon, H5
  - [x] 9.1 `/wall` strings and prints
    - Files: `apps/web/src/features/wall/WallPage.tsx`, `apps/web/src/components/wall/{PolaroidCard,ReactionBar,
      PolaroidMenu,TagPicker}.tsx`, `strings.ts`
    - Check: E2E-14/20 (`e2e/wall.spec.ts`) green; reactions use sprite icons with text labels
    - _Requirements: UI-SCR-08, FR-WALL-008_
  - [x] 9.2 `/wall/new` viewfinder and H5
    - Files: `apps/web/src/components/wall/PolaroidComposer.tsx`, `apps/web/src/lib/fx/timelines.ts`
    - Check: **Property UIP-05** for H5; E2E-14 (EXIF stripping) green; DeviceMotion requested only after a tap
    - _Requirements: UI-H5-01…04_
  - [x] 9.3 Summons poster and ticket stubs
    - Files: `apps/web/src/features/summons/{SummonsPage,SummonCard,SummonComposer,SummonLink,VoteButtons}.tsx`,
      `apps/web/src/app/s/[token]/page.tsx`, `strings.ts`
    - Check: E2E-15 (`e2e/summons.spec.ts`) green
    - _Requirements: UI-SCR-09_
  - [x] 9.4 `/about` sleeve back
    - Files: `apps/web/src/features/about/AboutPage.tsx`, `apps/web/src/components/about/BehindTheTape.tsx`,
      `apps/web/src/features/about/strings.ts`
    - Check: E2E-22 on `/about`; credits match `ASSETS.md`
    - _Requirements: UI-SCR-10_
  - [x] 9.5 States
    - Files: `apps/web/src/app/{error,global-error,not-found}.tsx`, `apps/web/src/app/offline/page.tsx`,
      `apps/web/src/components/shared/{States,OfflineBanner}.tsx`, feature `strings.ts`
    - Check: E2E-21 (`e2e/offline.spec.ts`) green; "The tape jammed" names the failure
    - _Requirements: UI-SCR-13_
  - [x] 9.6 OG images for `/g`, `/s` and the default; app icons
    - Files: `apps/web/src/lib/server/og.tsx`, `scripts/make-static-assets.tsx`, `apps/web/public/og/*.jpg`,
      `apps/web/public/icons/*`, `apps/web/src/app/manifest.ts`, `apps/web/src/app/layout.tsx`, emoji removed from
      `app/{g,h,r,s}/[token]/page.tsx` titles
    - Check: every OG ≤ 200 KB JPEG; `og.prop.test.ts` and G6 green after deliberate snapshot regeneration
    - _Requirements: UI-SCR-14, UI-SCR-15_
  - [x] Gate (shots: every screen and state + Calm)

- [ ] 10. P10 QA and polish
  - [x] 10.1 Full checks
    - Check: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:props && pnpm test:contracts && pnpm guards`;
      full `pnpm e2e` on Pixel 7 and Desktop Chrome
    - _Requirements: UI-DOD-01, UI-DOD-02_
  - [ ] 10.2 Performance
    - Open: Lighthouse mobile (simulated throttling) on the production build: `/t` 85–91 Perf / 100 A11y,
      `/demo` 72–74 / 100, `/haunt` 77–79 / 100. With devtools throttling: `/t` 95, `/demo` 91, `/haunt` 73. `/haunt`
      without a session redirects to `/haunt/claim`, whose form waits for `/api/me` (LCP ≈ 4.6–5 s, pre-existing
      data gating, not the overhaul). Fixed on the way: the AppChrome `useSearchParams` client bailout, deferred tape
      video sources, the poster at VHS resolution (43 KB) and preloaded. Fonts ≤ 150 KB per route; sound 37 KB; the
      tape video is still 2 MB (FR-TAPE-001's full baked tape), now loaded after the load event.
    - Check: Lighthouse mobile Perf ≥ 85 and A11y ≥ 95 on `/t/<token>`, `/demo`, `/haunt`; per-route fonts, images,
      JS added (≤ 35 KB gz vs the pre-overhaul build), sound and videos on screen within §7
    - _Requirements: UI-PERF-01, UI-PERF-02, UI-DOD-05_
  - [x] 10.3 Calm and reduced motion on H1–H7; flash limiter on every burst
    - Check: E2E-18 green; a manual pass with recorded notes per hero moment
    - _Requirements: UI-CORE-05, UI-DOD-04_
  - [x] 10.4 Contrast, focus, keyboard, captions, 360 px and laptop layouts
    - Check: E2E-22; contrast spot checks on every texture (handwriting at ≥ 20 px); no horizontal scroll at 360×740;
      nothing cut off at 1280×800 and 1440×900
    - _Requirements: UI-A11Y-01, UI-A11Y-02, FR-A11Y-001…005_
  - [x] 10.5 Zero bans
    - Open: `/lab` (`apps/web/src/features/lab/*`) isn't in brief §6 but has 6 card hits. Restyle it as a cold-world
      screen, or move it behind a dev flag; decide before P10.
    - Files: `scripts/guards/ui-bans-baseline.json` (empty `files`)
    - Check: `node scripts/guards/ui-bans.mjs --strict` exits 0; the Impeccable detector reports nothing
    - _Requirements: UI-BAN-01, UI-DOD-07_
  - [x] 10.6 Assets and credits complete
    - Check: every `apps/web/public/**` file has an `ASSETS.md` row; `docs/CREDITS.md` has every credit line from
      the asset manifest; remaining grey placeholders listed
    - _Requirements: UI-DOD-06_
  - [x] 10.7 Final screenshot pass
    - Check: every shot retaken from the production build into `docs/shots/latest/` and reviewed; headings use
      `text-wrap: balance`; no "7 / DAYS" breaks
    - _Requirements: UI-DOD-03_
