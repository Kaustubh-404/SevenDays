# Requirements Document: `ui-overhaul`

## Introduction

A full visual overhaul of Seven Days for the Kiroween 2026 Costume Contest: "Tape & Lantern, the night the
lights went out". The curse world is a cold CRT room; kindness cuts the power, and the Haunt is a warm,
candle-lit power-cut night. Only the look, feel, motion, sound and assets change. Behaviour, data, API calls,
privacy guarantees, routes, roles, accessible names, `data-testid`s and E2E flows stay the same.

| | |
|---|---|
| Owner | B (UI), with C for guards, OG images and the asset pipeline |
| Branch | `mod/ui-overhaul` |
| Source of truth for the look | #[[file:docs/design/ui-brief.md]] (approved 2026-12-03) |
| Assets and licences | #[[file:docs/design/asset-manifest.md]] |
| Source of truth for behaviour | `Seven_Days_Spec.md` v1.1 via #[[file:docs/requirements.json]] |
| Deadline | UI freeze Fri 4 Dec 15:00 IST; submission 23:00 IST |

### About the IDs

The brief is not part of the product spec, so these requirements have their own IDs (`UI-<AREA>-<NN>`), outside
`docs/requirements.json`. Guard G7 only checks `FR-`, `P-` and `E2E-` IDs, so a test header may cite a `UI-` ID
after its `FR-…` / `E2E-…` IDs without breaking `pnpm trace:check`. Where an existing product requirement already
covers the behaviour, it is listed next to the criterion as **Keeps:** and must stay green. Where the brief changes
what a product requirement says on screen, the criterion says **Changes:** and the change is logged in
`docs/spec-decisions.md` before the code changes (task 1.1).

## Glossary

- **Cold world / warm world**: the two visual worlds. Cold = the curse (CRT blue, static, VCR). Warm = kindness (a
  power-cut night lit by candles).
- **`--temp`**: a CSS custom property from 0 (cold) to 1 (warm) that mixes every background and surface token.
- **Twilight**: `--temp` between 0.15 and 0.5, used by `/curse` steps 1–4.
- **Object**: a component in `apps/web/src/components/objects/` that looks like a physical thing (slip, label,
  cassette, Polaroid…) and holds real DOM text. Objects replace cards and chips.
- **Hero moment (H1–H7)**: the seven timed sequences in brief §5.
- **Calm**: the existing Calm tape mode (`html.calm`), also on under `prefers-reduced-motion` unless switched off.
- **Tier**: the device effect tier `high | mid | low | calm`, exposed as `<html data-tier>`.
- **Capture**: a photo, scan, video or recording from the team's shoot (`SHOOT_LIST.md` IDs C1–C5, R1–R2,
  S1–S5, F1–F12, P1, V1).
- **Grey placeholder**: a flat neutral rectangle (`#2A2622` warm, `#1A1F28` cold) cut to a capture's final aspect
  ratio and labelled with its asset ID, used until the capture lands.
- **Ban**: anything listed in brief §8. Guard G9 (`scripts/guards/ui-bans.mjs`) detects five of them.
- **SCREENER COPY stamp**: the single honesty stamp on a demo object, replacing per-element DEMO badges.

## Requirements

### Requirement 1: The non-negotiables (brief §0)

**User Story:** As the team, I want hard limits on what the overhaul may change, so that a richer look never costs
us behaviour, privacy, honesty or accessibility.

#### Acceptance Criteria

1. `UI-CORE-01` THE SYSTEM SHALL NOT ship AI-generated imagery, stock imagery, or code-drawn imitations of real
   objects (SVG/CSS Polaroids, candles, cassettes, costumes, coffins).
2. `UI-CORE-02` WHILE a capture for an image slot is missing, THE SYSTEM SHALL show a grey placeholder cut to the
   final aspect ratio, and the placeholder SHALL be listed in `ASSETS.md`.
3. `UI-CORE-03` THE SYSTEM SHALL present content on objects or in a light pool on the void, and SHALL NOT use a
   1 px bordered rounded card as a container, nor nest cards in cards.
4. `UI-CORE-04` THE SYSTEM SHALL keep every text at ≥ 4.5:1 contrast in every state; only light, photos and shadows
   dim. Keeps: `FR-A11Y-001`.
5. `UI-CORE-05` WHEN a hero moment ships, THE SYSTEM SHALL ship its Calm version in the same change, and every burst
   SHALL pass through the flash limiter (≤ 3 flashes per second, no saturated red flashes). Keeps: `FR-TAPE-005`,
   `FR-TAPE-006`, `FR-A11Y-004`.
6. `UI-CORE-06` THE SYSTEM SHALL keep data, API calls, privacy guarantees, routes, roles, accessible names and
   `data-testid`s unchanged; WHEN visible copy changes, THE SYSTEM SHALL change it in `packages/copy` or the
   feature `strings.ts` in en, hinglish and hi. Keeps: `FR-PRIV-001`, `FR-PRIV-002`, E2E-04.
7. `UI-CORE-07` THE SYSTEM SHALL mark demo objects with one SCREENER COPY stamp per demo object plus the existing
   "DEMO GHOST · bot" text, and SHALL NOT show third-party logos, trade dress or fake system dialogs.
   Changes: `FR-DEMO-003` ("DEMO" badge → SCREENER COPY stamp; "DEMO GHOST · bot" unchanged).

### Requirement 2: Two worlds on one dial (brief §1)

**User Story:** As a player, I want the room to warm up as I do the kind thing, so that the costume's
transformation is something I earned.

#### Acceptance Criteria

1. `UI-WORLD-01` THE SYSTEM SHALL derive `--void` and the surface token from `--cold-*` and `--warm-*` with
   `color-mix(in oklab, …)` driven by `--temp` (0–1).
2. `UI-WORLD-02` THE SYSTEM SHALL set `--temp` to 0 on `/t/[token]` and the tape; to 1 on `/r/[token]`, `/haunt`,
   `/wall`, `/arcade`, `/g/[token]`, `/summons`, `/s/[token]`, `/u/[handle]` and `/about`; and SHALL render `/spread`
   as a cold void with warm flames.
3. `UI-WORLD-03` WHILE the player is on `/curse` steps 1–4, THE SYSTEM SHALL set `--temp` to 0.15, 0.25, 0.4 and
   0.5, and the static SHALL thin with each step and by 3% per character typed in the ghost name.
4. `UI-WORLD-04` THE SYSTEM SHALL render static, scanlines and tracking only in the cold world, and SHALL NOT render
   static, VHS blue or curse words on `/r/[token]`. Keeps: `FR-GHOST-002`.
5. `UI-WORLD-05` WHEN the curse lifts, THE SYSTEM SHALL move `--temp` from its twilight value to 1 as part of H2.

### Requirement 3: Tokens, type and surfaces (brief §2)

**User Story:** As a developer, I want one token set and one type system, so that every screen belongs to the same
world and nothing can drift off-palette.

#### Acceptance Criteria

1. `UI-TOK-01` THE SYSTEM SHALL define exactly the brief §2.1 colour tokens in `apps/web/src/styles/tokens.css`,
   map them to utilities with `@theme inline`, and keep Tailwind's default palette removed.
2. `UI-TOK-02` THE SYSTEM SHALL use red (`--rec`, `--stamp-red`) only for the REC dot and stamp ink, and
   `--phosphor` only for replies.
3. `UI-TOK-03` THE SYSTEM SHALL self-host Anek Latin, Anek Devanagari, Yatra One, Sixtyfour, DSEG7 Classic
   (unmodified), Shantell Sans and Kalam with `next/font/local` and `unicode-range`, and SHALL NOT load Inter, VT323,
   Special Elite, Caveat or Noto Sans Devanagari in the app or the OG loader.
4. `UI-TOK-04` THE SYSTEM SHALL render body text at ≥ 16/24 on phones and no text below 12/16; SHALL use Yatra One
   for at most one element per screen; and SHALL NOT use Sixtyfour, DSEG7 or a handwriting face for body text.
5. `UI-TOK-05` WHERE `lang="hi"` is set, THE SYSTEM SHALL switch body text to Anek Devanagari at line-height 1.6 and
   handwriting to Kalam.
6. `UI-TOK-06` THE SYSTEM SHALL drive Sixtyfour's `SCAN` axis from `--curse-left` (0–55) and set `SCAN 0, BLED 0`
   under Calm.
7. `UI-TOK-07` THE SYSTEM SHALL use paper radii of 2–3 px, VCR-key radii of 6 px and no pills except `SlideSwitch`;
   contact shadows on physical objects only; grain on flat voids only (never over photos); one static
   scanline-and-vignette layer in the cold world only.
8. `UI-TOK-08` THE SYSTEM SHALL style selection, caret, scrollbars, link underlines, `accent-color` and focus rings
   in the world's colours, with `--focus-dark` / `--focus-paper` 2 px rings at 2 px offset (never cyan on amber).
9. `UI-TOK-09` THE SYSTEM SHALL draw icons from one Phosphor duotone sprite (about 20 SVGs) and transport glyphs
   from Pixelarticons, and SHALL NOT use emoji as icons.

### Requirement 4: The object kit (brief §3)

**User Story:** As a player, I want every screen to be made of things I recognise from a real room, so that the
world feels touchable.

#### Acceptance Criteria

1. `UI-OBJ-01` THE SYSTEM SHALL provide the brief §3 objects in `apps/web/src/components/objects/` (`TV`,
   `VCRPanel`, `Cassette`, `Spine`, `RentalSlip`, `Stamp`, `Receipt`, `MessageSlip`, `SlideSwitch`, `Candle`,
   `LightPool`, `ShadowPuppet`, `CostumeAvatar`, `Polaroid`, `StringLine`, `GameBox`, `Envelope`, `JCard`,
   `Poster`, `TicketStub`, `Odometer`, `Reel`, `Sticker`, `Sleeve`), each holding real DOM text over textures used
   only as backgrounds or masks.
2. `UI-OBJ-02` THE SYSTEM SHALL render every candle through the one `Candle` object, with height = flame / 100 and
   the band driving flicker, lean, smoke and wick, and an accessible name such as "Candle with Kavya: flickering,
   62 of 100". Keeps: `FR-CANDLE-008`, `FR-A11Y-003`.
3. `UI-OBJ-03` THE SYSTEM SHALL render primary actions as VCR keys (≥ 48 px tall, 6 px radius, `--lantern` fill,
   `--ink` label) and commit actions (Accept, I sent it, Vote) as stamp boxes on paper; WHEN a destructive action is
   tapped, THE SYSTEM SHALL ask for confirmation in a sheet, and SHALL NOT place it next to navigation.
4. `UI-OBJ-04` THE SYSTEM SHALL implement `SlideSwitch` (2- and 3-way) over a real `<input>`, operable by keyboard
   and announced correctly by screen readers, for tone (SP/LP/EP), language (EN / Hinglish / हिन्दी), Calm and Sound.
5. `UI-OBJ-05` THE SYSTEM SHALL give every object a Calm behaviour and SHALL lay every object out without
   horizontal scroll at 360 px. Keeps: `FR-A11Y-005`.
6. `UI-OBJ-06` THE SYSTEM SHALL represent state with `Sticker`, `Stamp` or object changes instead of chips, and SHALL
   never show state by colour alone.

### Requirement 5: Motion, sound, haptics and device tiers (brief §4)

**User Story:** As a player on a ₹10–15k Android, I want the effects to fit my phone and my preferences, so that the
app feels alive without being slow, loud or overwhelming.

#### Acceptance Criteria

1. `UI-MOT-01` THE SYSTEM SHALL animate only `transform`, `opacity` and `clip-path`; SHALL NOT animate to
   `scale(0)`; SHALL keep UI moves ≤ 250 ms and screen moves 300–450 ms; and SHALL apply hover effects only under
   `(hover: hover) and (pointer: fine)`.
2. `UI-MOT-02` WHEN the player navigates with a `Link`, THE SYSTEM SHALL play a "fast-forward" (forward) or
   "rewind" (back) `<ViewTransition>` of 300–450 ms on high tier, ≤ 300 ms without blur on mid, a 150 ms
   cross-fade on low, and no animation under Calm.
3. `UI-MOT-03` THE SYSTEM SHALL resolve the tier (`high | mid | low | calm`) on the client from Calm, Save-Data,
   static hints, a WebGL2 probe and a frame-time probe; cache it in `localStorage` (`sd.fxTier`); expose it as
   `<html data-tier>` before first paint; and demote (never promote) it within a session when frames run slow.
4. `UI-MOT-04` THE SYSTEM SHALL apply the brief §4 tier matrix (grain, tracking band, CRT pass, candle, route
   transitions, Polaroid develop, coffin drop, videos on screen). Keeps: `FR-TAPE-012`.
5. `UI-MOT-05` THE SYSTEM SHALL play no sound before the first gesture, SHALL caption every sound, SHALL keep the UI
   sound set ≤ 120 KB mono Opus/AAC loaded after first interaction, and SHALL use the brief §4 sound per moment.
   Keeps: `FR-TAPE-002`, `FR-TAPE-004`.
6. `UI-MOT-06` WHERE `navigator.vibrate` exists and haptics are on, THE SYSTEM SHALL play the brief §5 patterns only
   after the first gesture; haptics SHALL have their own preference and SHALL be off when muted.
7. `UI-MOT-07` THE SYSTEM SHALL replace the Pixi CRT pass with a raw WebGL2 shader on high tier only, falling back to
   the baked video. Keeps: `FR-TAPE-012`.

### Requirement 6: H1, insert the tape (brief §5 H1)

**User Story:** As someone who just opened a pass link, I want inserting the tape to feel like a real VCR, so that I
want to see what's on it.

#### Acceptance Criteria

1. `UI-H1-01` WHEN `/t/[token]` loads, THE SYSTEM SHALL paint the TV-lit cassette half in the slot with a large
   INSERT TAPE key in under 1 s, and SHALL NOT run any timer before the tap.
2. `UI-H1-02` WHEN the player taps INSERT TAPE, THE SYSTEM SHALL play the H1 sequence (slide-in 0–180 ms, seat
   + clunk at 180 ms, static and `PLAY ▶ SP` 180–700 ms, one tracking band 700–1300 ms, the odometer rolling to the
   chain depth with "⟫⟫ PASSED n TIMES" 1300–1900 ms, four OSD captions of 1.7 s each, then the RentalSlip at about
   8.7 s). Keeps: `FR-TAPE-002`, `FR-TAPE-003`, `FR-TAPE-004`.
3. `UI-H1-03` WHILE the sequence plays, THE SYSTEM SHALL keep SKIP ▶▶ visible. Changes: `FR-TAPE-007` (skip is
   available from the start, not after 5 s).
4. `UI-H1-04` WHEN the player accepts, THE SYSTEM SHALL land a "RENTED · DUE {date}" stamp (scale 1.08 → 1,
   120 ms, thump, haptic 40).
5. `UI-H1-05` WHILE Calm is on, THE SYSTEM SHALL show a still static frame, the final counter, the captions as a
   list, the slip, and fade the stamp in over 150 ms.
6. `UI-H1-06` WHEN `/demo` opens, THE SYSTEM SHALL NOT auto-advance after 5 s; the beat SHALL move on when the
   captions end or on SKIP, with a visible, pausable countdown. Changes: `FR-DEMO-001` beat timing; meets WCAG 2.2.1.

### Requirement 7: H2, the lights go out (brief §5 H2)

**User Story:** As a player who just messaged my ghost, I want the lift to be the biggest moment in the app, so that
the kind act feels rewarded.

#### Acceptance Criteria

1. `UI-H2-01` WHEN the player confirms I sent it, THE SYSTEM SHALL play the 2.4 s H2 sequence: SENT stamp (0 ms),
   CRT power-off to a line and a dot (0–500 ms), darkness and silence (500–750 ms), a match (750–900 ms), the candle
   catching and the warm world opening from the flame with `--temp` → 1 (900–1300 ms), the label "CURSED · 7 DAYS"
   struck through and "rewound with love ✓" written in (1300–1700 ms), the REWOUND stamp (1700–1900 ms), then
   "LIFTED." in Sixtyfour display size and three blank tapes (1900–2400 ms). Keeps: `FR-CURSE-012`, `FR-CURSE-013`.
   Changes: lift 1.8 s → 2.4 s.
2. `UI-H2-02` WHILE Calm is on, THE SYSTEM SHALL replace H2 with a 300 ms cross-fade from the cold composition to
   the warm one, show the stamp without scaling, and play the chime.
3. `UI-H2-03` WHERE the viewport is a laptop on `/demo`, THE SYSTEM SHALL play H2 across the left 60% (the R1 → R2
   room swap), and SHALL keep any simulated share sheet visible for ≥ 2 s.

### Requirement 8: H3, someone remembered you (brief §5 H3)

**User Story:** As the ghost who received a remembered link, I want a quiet, warm page, so that I never feel tracked
or pressured.

#### Acceptance Criteria

1. `UI-H3-01` WHEN `/r/[token]` loads, THE SYSTEM SHALL show an unlit candle (cold-wick frame) in an 8% pool with
   "Someone remembered you today." and a 4 s breathing glow on the wick, and no static.
2. `UI-H3-02` WHEN the ghost taps Light the candle, THE SYSTEM SHALL play a match flare (0–150 ms, which also unlocks
   audio), grow the flame and widen the pool from 8% to 35% vw (150–900 ms), then fade in the three choices with an
   80 ms stagger (900–2000 ms). Keeps: `FR-GHOST-003`.
3. `UI-H3-03` WHEN the ghost taps It made my day, THE SYSTEM SHALL flare the flame (1 → 1.15 → 1, 300 ms) with six
   sparks. Keeps: `FR-GHOST-004`.
4. `UI-H3-04` THE SYSTEM SHALL keep "This was unwanted" as a plain text link. Keeps: `FR-GHOST-007`.
5. `UI-H3-05` WHILE Calm is on, THE SYSTEM SHALL fade the lit state in over 200 ms.

### Requirement 9: H4, a candle relights (brief §5 H4)

**User Story:** As a friend back in touch, I want to see my candle catch again after we do something together, so
that keeping close feels visible.

#### Acceptance Criteria

1. `UI-H4-01` WHEN a bond's flame rises after a game, Polaroid or Summon with that friend, THE SYSTEM SHALL play a
   match flare at the wick (0–300 ms), grow the flame, pool and shadow puppet (blur 6 → 2 px, opacity 0.15 → 0.6;
   300–900 ms), replace "embers" with the "lit again" hand label (900–1300 ms), then show "{name}'s candle will
   remember that." Keeps: `FR-CANDLE-003`.
2. `UI-H4-02` WHILE Calm is on, THE SYSTEM SHALL swap to the new state instantly.

### Requirement 10: H5, a Polaroid develops (brief §5 H5)

**User Story:** As a player posting a photo, I want it to develop like an instant print, so that sharing a memory
feels special.

#### Acceptance Criteria

1. `UI-H5-01` WHEN a photo is taken or picked on `/wall/new`, THE SYSTEM SHALL play a 60 ms white flash at 10%, eject
   the print (0–400 ms), and develop it from a blue-grey field over 3 s with `sepia(.6) saturate(.4) contrast(.8)`
   easing to none, then write the caption and the date imprint. Keeps: `FR-WALL-001`. Changes: develop 1.2 s → 3 s.
2. `UI-H5-02` WHEN the player taps or wiggles during development, THE SYSTEM SHALL halve the remaining time; THE
   SYSTEM SHALL read DeviceMotion only after permission.
3. `UI-H5-03` WHEN the player drags the print to the string, THE SYSTEM SHALL clip it with a clothespin at ±3°, with
   a keyboard and button alternative to dragging.
4. `UI-H5-04` WHILE Calm is on, THE SYSTEM SHALL show the developed print with a 200 ms fade.

### Requirement 11: H6, a Coffin Drop win (brief §5 H6)

**User Story:** As a player in Coffin Drop, I want drops and wins to feel physical, so that the game is fun to
replay with a friend.

#### Acceptance Criteria

1. `UI-H6-01` WHEN a piece drops, THE SYSTEM SHALL animate the fall over 350 ms with a `linear()` gravity curve and
   one 80 ms settle bounce, with the knock sound and an 8 ms haptic at impact.
2. `UI-H6-02` WHEN a player wins, THE SYSTEM SHALL dim the non-winning pieces to 35% (0–200 ms), open the four
   winning lids with a 120 ms stagger, each releasing a rising flame (200–800 ms), join them with a thread of light
   and drop a "FOUR IN A ROW!" board (800–1300 ms), then grow the bond candle in the header.
3. `UI-H6-03` THE SYSTEM SHALL distinguish pieces by finish and emboss (light wood + flame for you, dark wood + ghost
   for them), never by colour alone, and SHALL show "So close. Rematch?" to the loser. Keeps: `FR-A11Y-003`.
4. `UI-H6-04` WHILE Calm is on, THE SYSTEM SHALL replace the drop with a 120 ms fade.

### Requirement 12: H7, the Spread grows and rewinds (brief §5 H7)

**User Story:** As a first-time visitor, I want to see the chain of kindness grow and rewind, so that I understand
it is real and spreading.

#### Acceptance Criteria

1. `UI-H7-01` WHEN `/spread` opens, THE SYSTEM SHALL start zoomed in on the deepest real chain, light its flames hand
   to hand ("12 hands"), then pull back to the whole reel.
2. `UI-H7-02` WHEN a node is added, THE SYSTEM SHALL send a spark along the wound tape (500 ms), burn the node from a
   cold static dot into a flame (300 ms) and roll the odometers.
3. `UI-H7-03` WHILE REWIND ◀◀ is held, THE SYSTEM SHALL turn the reel backwards and put nodes out newest-first
   (≤ 20 s), then replay forwards at 4×. Keeps: `FR-SPREAD-008`, `FR-SPREAD-009`.
4. `UI-H7-04` THE SYSTEM SHALL mark "your candle" with a lantern glow and a leader-line label, and SHALL draw demo
   nodes on a separate small reel with a SCREENER COPY stamp.
5. `UI-H7-05` WHILE Calm is on, THE SYSTEM SHALL show the list view and a stepped rewind slider.
6. `UI-H7-06` THE SYSTEM SHALL render the Spread on Canvas2D with a pre-rendered glow sprite, capped at 30 fps on
   low tier, with one number format across the stats rail (DSEG7 odometers, Anek labels, "as of hh:mm").

### Requirement 13: Screens (brief §6)

**User Story:** As a player, I want every screen to follow the same world, so that no part of the app looks like a
generic dashboard.

#### Acceptance Criteria

1. `UI-SCR-01` THE SYSTEM SHALL render `/t/[token]` with the TV, cassette and VCRPanel; the rules as a RentalSlip
   asking for one decision at a time with the city opt-in after Accept; Language and Calm SlideSwitches on the
   VCRPanel; and "already claimed" as an empty Sleeve with a RENTED OUT stamp.
2. `UI-SCR-02` THE SYSTEM SHALL render `/curse` steps per brief §6: the warm-up pass on a blank tape label; the ghost
   name written on a full-width blank cassette label with the "stays on this phone" padlock inside the field and the
   safety note as a staff note; three selectable MessageSlips with tone and language SlideSwitches and no duplicate
   chip row; "Use this one" pinned in the thumb zone; the editable slip with labelled share buttons and SENT /
   NOT YET stamp boxes; pass to 3 as three blank tapes with a 600 ms "COPY n OF 3" dubbing; the VCR status as a
   VCRPanel with the DSEG7 countdown, three copy LEDs and ◀◀ Rewind when lapsed. Keeps: `FR-CURSE-011`,
   `FR-TAPE-008`, `FR-CURSE-016`.
3. `UI-SCR-03` THE SYSTEM SHALL replace the JSON payload viewer with a `Receipt` ("WHAT LEFT YOUR PHONE": language ·
   tone · memory · name: ________) with "See the raw request" one tap away (open by default on laptop `/demo`); WHEN
   the drafts are offline, THE SYSTEM SHALL show an "OFFLINE DRAFTS" receipt header. Keeps: `FR-AI-002`,
   `FR-DEMO-006`. Changes: "cached example" label → "OFFLINE DRAFTS".
4. `UI-SCR-04` THE SYSTEM SHALL render `/haunt` as lit rows (Spine + Candle + ShadowPuppet in a LightPool) ordered
   per `FR-BOND-014`, with one primary action per row plus an overflow, "Needs you" as a matchbox strip, empty slots
   as "Reserved for ______" spines, and no visible candle numbers. Keeps: `FR-BOND-014`, `FR-CANDLE-008`.
5. `UI-SCR-05` THE SYSTEM SHALL render `/u/[handle]` as an open Sleeve (costume cover, handle as a Yatra One title,
   epitaph as the tagline, tagged Polaroids, a stamped membership card), and avatars everywhere as `CostumeAvatar`
   with the existing costume IDs.
6. `UI-SCR-06` THE SYSTEM SHALL render `/arcade` as a games cupboard of GameBoxes ("2 players · 2 min", lid ajar with
   the friend's shadow when a room is open); the shared game header as the friend's lit row with turn state in
   handwriting; and SHALL hide "Press 1, 2 or 3" on touch devices.
7. `UI-SCR-07` THE SYSTEM SHALL render Trick or Treat with two Envelopes per round, a wax seal on choosing, doors
   opening together (500 ms) and a candy-jar score; Since We Last Spoke with sealed index cards, a 400 ms tracking
   tear on the fib (cross-fade under Calm; the only glitch in the warm world) and TRUE stamps; Remember When on a
   JCard whose answers become tracks and which folds into a case. Keeps: every `FR-G-*` and `FR-ENGINE-*`
   requirement; every game stays keyboard playable.
8. `UI-SCR-08` THE SYSTEM SHALL render `/wall` as StringLines with clothespins, prints at ±3°, a candle pool,
   handwritten captions, a NEW RELEASE sticker for 24 h and two prints per string on phones, with no electric
   string lights. Keeps: `FR-WALL-005`, `FR-WALL-007`, `FR-WALL-008`.
9. `UI-SCR-09` THE SYSTEM SHALL render `/summons` and `/s/[token]` as a NOW SHOWING Poster with options as
   showtimes, voting as tearing a TicketStub with the player's costume, and a confirmed plan as a HOUSEFULL stamp.
   Keeps: `FR-SUMMON-*`.
10. `UI-SCR-10` THE SYSTEM SHALL render `/about` as a sleeve back that reads clearly as the privacy page (synopsis,
    Special features, a Technical specifications privacy box, a "Rated K for Kindness" parody box, credits from
    `ASSETS.md`, the tape-path diagram).
11. `UI-SCR-11` THE SYSTEM SHALL render `/demo` on a laptop as the R1 room with the TV playing each beat (left 60%)
    and a Sleeve "IN THIS SCREENER" chapter list with timecodes, Back and ▶▶| Next keys (right 40%); swap R1 → R2 at
    the lift; use one progress system; place "Start over" away from navigation with a confirm; end on a RentalSlip
    with Curse a real friend and Behind the tape; and leave nothing cut off or empty at 1280×800. Keeps:
    `FR-DEMO-001`, `FR-DEMO-005`, `FR-A11Y-002`.
12. `UI-SCR-12` THE SYSTEM SHALL render `/demo` on a phone as a tight crop of the same room pair, the tape counter as
    chapter progress, one thing per beat, Next pinned bottom-right, and the checklist, Behind the tape and reset in
    a ⋯ sheet; the demo game's pre-filled fib SHALL be plausible enough that the round can go either way.
13. `UI-SCR-13` THE SYSTEM SHALL render the brief §6 states: offline "NO SIGNAL. Your tape is safe on this phone.";
    server error "PLEASE STAND BY" (with "Rukawat ke liye khed hai" in Hinglish and Hindi); 404 as the chewed tape;
    empty Haunt as three reserved spines; empty Wall as an empty string with pegs; loading as OSD "TRACKING…";
    Realtime down as a LIVE-ISH stamp; AI down as an OFFLINE DRAFTS receipt; and "The tape jammed" SHALL say what
    went wrong.
14. `UI-SCR-14` THE SYSTEM SHALL generate OG images as 1200×630 JPEG ≤ 200 KB with flexbox-only layouts and
    TTF/OTF/WOFF fonts: `/t` a cassette + label + "⟫⟫ PASSED n TIMES" with no names, `/r` a lit candle, `/g` a game
    box, `/s` the poster, `/h` a shelf spine. Keeps: `FR-LINK-002`…`FR-LINK-004`, E2E-05.
15. `UI-SCR-15` THE SYSTEM SHALL ship an app icon of the cassette with the hand-lettered "7" label and an amber rim
    light, plus maskable and monochrome variants.

### Requirement 14: Performance, accessibility and culture (brief §7)

**User Story:** As Priya on a Redmi over 4G, I want the overhaul to load fast and stay readable, so that the curse
link works the first time I tap it.

#### Acceptance Criteria

1. `UI-PERF-01` THE SYSTEM SHALL meet, per route on a ₹10–15k Android over 4G: LCP ≤ 2.5 s, INP ≤ 200 ms, ≤ 35 KB gz
   of JS added by the overhaul, phone hero image ≤ 120 KB AVIF, row thumbnail ≤ 15 KB, flame sprite ≤ 60 KB WebP
   (shared), tape loop ≤ 400 KB loaded after first paint, grain tile ≤ 20 KB, fonts ≤ 150 KB, UI sound ≤ 120 KB.
2. `UI-PERF-02` THE SYSTEM SHALL play at most one video on screen on a phone and SHALL never require WebGL on a
   phone.
3. `UI-A11Y-01` THE SYSTEM SHALL meet WCAG 2.2 AA, including ≥ 4.5:1 text on every texture (handwriting checked at
   ≥ 20 px), 44 px tap targets, visible focus in the world's colours, a caption for every sound, `aria-hidden`
   decorative media, and real text on objects. Keeps: `FR-A11Y-001`…`FR-A11Y-005`, E2E-22.
4. `UI-A11Y-02` THE SYSTEM SHALL make the Calm toggle reachable on every route, including `/t`, `/r`, `/curse` and
   `/demo`, and SHALL NOT auto-advance without a visible, pausable countdown.
5. `UI-CULT-01` THE SYSTEM SHALL use candles only (no diya, deity, ouija or ritual imagery), no "load-shedding" or
   inverter jokes, and paired Indian and US cues; Hinglish and Hindi copy SHALL be checked by native speakers.

### Requirement 15: Never ship (brief §8)

**User Story:** As the reviewer, I want the bans checked by a machine where possible, so that review time goes to
taste rather than to grep.

#### Acceptance Criteria

1. `UI-BAN-01` THE SYSTEM SHALL contain none of the brief §8 bans when the overhaul is done.
2. `UI-BAN-02` WHEN a file under `apps/web/src` is written, THE SYSTEM SHALL flag 1 px bordered rounded card classes
   (`border-line`, `rounded-card`), retired font names, emoji characters in `.tsx` files, `DemoBadge` / bare
   "DEMO" badge literals and text under 12 px (`text-[10px]`, `text-[11px]`), and SHALL return new hits to the agent
   as a failure.
3. `UI-BAN-03` THE SYSTEM SHALL run the same check in `pnpm guards` and CI as a ratchet against
   `scripts/guards/ui-bans-baseline.json`, failing on any hit above the baseline, and `--strict` SHALL fail on any
   hit at all.

### Requirement 16: Definition of done (brief §10)

**User Story:** As the team, I want one definition of done for every phase, so that "finished" means the same thing
to all three of us.

#### Acceptance Criteria

1. `UI-DOD-01` WHEN a phase is claimed done, `pnpm typecheck && pnpm lint && pnpm test && pnpm test:props &&
   pnpm guards` SHALL pass.
2. `UI-DOD-02` WHEN a phase is claimed done, `pnpm e2e:demo` SHALL pass on Pixel 7 and Desktop Chrome and the demo
   SHALL fit in 60 s.
3. `UI-DOD-03` WHEN screenshots are taken, they SHALL come from a production build (`pnpm build && pnpm --filter web
   start`) at 390×844, 360×740 and 1280×800 into `docs/shots/latest/`, including a `5-lift` shot, and each SHALL be
   reviewed and fixed before the phase is claimed done.
4. `UI-DOD-04` THE SYSTEM SHALL have Calm checked on every hero moment.
5. `UI-DOD-05` THE SYSTEM SHALL score Lighthouse mobile Performance ≥ 85 and Accessibility ≥ 95 on `/t/[token]`,
   `/demo` and `/haunt`.
6. `UI-DOD-06` THE SYSTEM SHALL list every new asset in `ASSETS.md` with its credit in `docs/CREDITS.md`, with no
   placeholder drawings and only listed grey placeholders.
7. `UI-DOD-07` WHEN the overhaul is done, `node scripts/guards/ui-bans.mjs --strict` and the Impeccable detector SHALL
   report no hits.
