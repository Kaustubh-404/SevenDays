# Seven Days: UI overhaul brief ("Tape & Lantern: the night the lights went out")

**Who it's for:** the Kiro agent and the 3-person team doing the UI overhaul of `/downloads/kiroween/seven-days`.
**Status:** approved direction, 2026-12-03, 23:00 IST.
**Deadline:** UI freeze Fri 4 Dec 15:00 IST (the video is recorded after that), submission 23:00 IST.

This brief is the source of truth for the look, the feel and the assets. The product spec (`/downloads/kiroween/Seven_Days_Spec.md`) stays the source of truth for behaviour, data, privacy and copy meaning. Where they conflict on look or timing, this brief wins, and the change is logged in `docs/spec-decisions.md`.

**Research behind it** (read the referenced section only when a task needs it):
- `research_notes/UI research (2026-12-03)/00_design_critique.md`: what's wrong today (score 26/40)
- `…/01_assets.md`: every asset source, licence and measurement, plus ffmpeg recipes
- `…/02_reference_ui_study.md`: the direction, the 40 patterns, the hero storyboards, screen-by-screen notes
- `…/03_ui_craft_playbook.md`: code recipes, device tiers, performance, gotchas for Next 16.4 / React 19.3 / Motion 14 / Tailwind 4.3
- `plans/ui-overhaul/asset-pack/ASSET_MANIFEST.md`: the downloaded, licence-checked files
- `plans/ui-overhaul/SHOOT_LIST.md`: what the team photographs and records

---

## 0. The non-negotiables
1. **No AI-generated imagery and no code-drawn imitations of real objects.**
   - No flat SVG Polaroids, CSS candles or geometric avatars.
   - Real objects are photographed, scanned or filmed (SHOOT_LIST), or rendered from licensed 3D models (asset pack).
   - Until a capture lands, use a **neutral grey placeholder cut to the final aspect ratio**, never a drawing.
2. **Every spooky element does a job.** Static is curse left. Candlelight is friendship health. The tape counter is chain depth. Rewind is replay. Anything that does no job is cut.
3. **Containers are objects, not cards.** Every 1 px bordered rounded card goes. Content sits on physical objects (slips, labels, J-cards, sleeves, boxes, receipts, Polaroids), or in a pool of light on the void.
4. **Text never fades into darkness.** Only light, photos and shadows dim. Text keeps ≥4.5:1 contrast in every state.
5. **Calm and reduced motion are first-class.** Every hero moment ships with its calm version in the same PR. The flash limiter (max 3 flashes per second, no saturated red flashes) still wraps every burst.
6. **Behaviour doesn't change.**
   - Data, API calls, privacy guarantees, routes and E2E flows stay the same.
   - Keep roles, accessible names and `data-testid`s.
   - When visible copy changes, update `packages/copy` in all three languages (en, hinglish, hi), and update the tests deliberately.
7. **Honesty.**
   - Demo things carry one **SCREENER COPY** stamp plus the existing "DEMO GHOST · bot" text, instead of badge confetti.
   - No third-party logos or trade dress (Blockbuster, Polaroid, VCR brands, WhatsApp UI, Doordarshan).
   - No fake system dialogs.

---

## 1. The direction

**The curse world.** A rented tape plays on an old TV in a dark room: cathode blue, hiss, a VCR counting down seven days, "PLEASE STAND BY" cards. Cold.

**The bridge: kindness cuts the power.** When you send the message, the TV collapses to a white line, then to a dot, and dies. Silence. A match flares, a candle catches, and the room comes up in candlelight.

**The kindness world: a power-cut night.** In India that is the night the family sat together, told ghost stories and threw shadow puppets on the wall.
- Your friends' tapes stand on a shelf, each with its own candle.
- Friends you've kept close sit in warm pools of light, and their paper-cut costume silhouettes play on the wall behind them.
- Friends you've gone quiet with drift towards the dark until you light them again.
- Polaroids hang from a jute string with clothespins.
- The board games come out of the cupboard.
- Plans are hand-painted "NOW SHOWING" posters with ticket stubs.
- The Spread is the tape itself, wound on a reel, its dots turning from static into flame.

**Why it wins:**
- The costume transforms, and the user earns the transformation with a kind act. SpookBnB won 2025 with a mode flip; ours is the product's promise made visible.
- US judges instantly recognise the rental tape, "Be Kind, Rewind" and the 7-day curse. Indian users feel the power-cut night.
- One unforgettable shot: the TV dying to a dot, a match, then a room of candles with costume shadows on the wall. It is shot from one tripod position (R1 → R2), so the transformation is real photography, not a filter.

**Background temperature is curse state.**
- `--temp: 0` is the fully cold curse world.
- `--temp: 1` is fully warm.
- The curse flow moves through **twilight** (0.15 → 0.5) as the user names the ghost and writes kindness. The static thins with every step, as spec §17.2.4 promises.
- `/r` (the ghost landing) is always 1, with no static.
- `/haunt`, `/wall`, `/arcade`, `/summons` and `/u` are always 1.
- `/t` and the tape are 0.
- `/spread` holds both: a cold void, with flames where people reached out.

---

## 2. Design tokens

Replace `apps/web/src/styles/tokens.css` and keep the existing token architecture: Tailwind's default palette stays removed, `@theme inline` maps tokens to utilities, and non-colour tokens keep their own prefixes.

### 2.1 Colour
| Token | Hex | Use |
|---|---|---|
| `--cold-void` | `#06080D` | Curse-world background |
| `--cold-surface` | `#0E131C` | TV bezel, VCR panel |
| `--crt-glow` | `#9FC3FF` | Cold light pools; use at ≤18% alpha |
| `--osd` | `#5AC8FA` | VCR on-screen display text and transport icons **only** |
| `--warm-void` | `#110C09` | Kindness-world background |
| `--warm-surface` | `#1C1410` | Shelf wood, the area under candle pools |
| `--flame-core` | `#FFE7B0` | The brightest part of light pools |
| `--lantern` | `#FFB347` | Primary actions, flame light, "reached out" |
| `--ember` | `#E8743B` | Embers band, warnings |
| `--wick` | `#7A7588` | Ghosting band (cold wick) |
| `--bone` | `#EDE6D6` | Primary text on dark |
| `--bone-dim` | `#B8AF9E` | Secondary text on dark; check ≥4.5:1 on both voids |
| `--paper` | `#EDE3CF` | Label, slip and index-card base under the scanned texture |
| `--paper-shade` | `#D9CCB0` | Paper edges, folds |
| `--kraft` | `#B98F5E` | Game boxes, sleeves |
| `--ink` | `#1A1410` | Text on paper |
| `--ink-soft` | `#4A3F35` | Secondary text on paper |
| `--stamp-red` | `#B4282C` | Stamp ink on paper only. Never a flash or a large area. |
| `--stamp-blue` | `#24479A` | Second stamp ink, date stamps |
| `--phosphor` | `#7CFFB2` | Replies only: "they replied", the verified-reply tick |
| `--rec` | `#FF3B5C` | The REC dot only |
| `--focus-dark` / `--focus-paper` | `#EDE6D6` / `#1A1410` | 2 px focus ring plus 2 px offset. **Not** cyan on amber buttons. |

Derived: `--void: color-mix(in oklab, var(--cold-void), var(--warm-void) calc(var(--temp) * 100%))`. Do the same for the surface. Set `--temp` per route, and per curse step in `/curse`.

### 2.2 Type (fonts are in `asset-pack/fonts`; subset and self-host them with `next/font/local` and `unicode-range`)
| Role | Face | Sizes | Rules |
|---|---|---|---|
| Body and UI (Latin) | **Anek Latin**, wdth 100, wght 400/600/700 | 16/24 body (phone minimum), 14/20 secondary, 12/16 fine print (never smaller) | `text-wrap: pretty` on paragraphs, measure ≤68ch |
| Body and UI (Hindi) | **Anek Devanagari** static 400/600 | Same sizes, line-height 1.6 | `lang="hi"` switches automatically |
| Headings | Anek Latin wght 700, **wdth 87.5** | 24/28, 32/36 | `text-wrap: balance` |
| Spine and sleeve labels | Anek Latin wdth 75, wght 600, uppercase, +0.04em | 12–15 px | Tape spines, sleeve credits |
| Signage (at most **one element per screen**) | **Yatra One** (Latin and Devanagari) | 40/44 → 56/60 | Poster titles, "FOUR IN A ROW!", NOW SHOWING |
| Fixed titles | **Hand-lettered SVG** (SHOOT_LIST S1) | — | `7 DAYS`, `BE KIND. REWIND.`, `THE HAUNT`, game names. Use real `<title>` / aria-label text. |
| VCR on-screen display | **Sixtyfour**, uppercase | 14–20 px (it's wide; test at 360 px) | Drive the `SCAN` axis from `--curse-left` (0–55). `BLED` 20–40 for glow. Calm: SCAN 0, BLED 0. Transport glyphs ▶ ◀ ■ ⏸ ⏪ come from Pixelarticons SVG. |
| VCR clock | **DSEG7 Classic** (unmodified, reserved name) | 20–32 px | "6D 04H 12M", the odometer |
| Handwriting, changing text | **Shantell Sans** static instance (wght 500, INFM 100). Randomise `BNCE` 20–80 per caption from a stable hash. | ≥20 px | Names on labels, captions |
| Handwriting, Devanagari | **Kalam** 400/700 | ≥20 px | — |
| Numbers | Anek with `font-variant-numeric: tabular-nums`; DSEG7 for clocks | — | **One number format** across the Spread |

Retired: Inter, VT323, Special Elite, Caveat, Noto Sans Devanagari. Update the OG font loader too (`next/og` needs TTF/OTF/WOFF, not WOFF2).

### 2.3 Space, shape, depth, texture
- **Spacing:** the 4 px scale stays (4, 8, 12, 16, 24, 32, 48, 64). Gutters are 16 px on phone and 32 px on laptop. Put more space above a heading than below it.
- **Radii:** paper objects 2–3 px (real paper is square), Polaroids 2 px, the TV screen 18 px with a bezel mask, VCR keys 6 px. **No pills**, except the 3-way switches, which are hardware slide switches (§3).
- **Depth:** contact shadows on physical objects only: `0 1px 0 rgb(0 0 0/.55), 0 14px 28px -10px rgb(0 0 0/.75)`, plus a slight rotation (−2°…+2°) seeded per object. No glow halos, no glassmorphism, no hard offset shadows.
- **Light pools** replace containers in the warm world. Use a radial gradient from `--flame-core` (alpha 0.20) through `--lantern` (0.08) to transparent. Scale the radius and opacity with the flame value. Cold pools use `--crt-glow`.
- **Grain:** the Kodak scan tile goes on flat voids only, at 5–8% opacity in the warm world. Static noise lives only in the cold world (the existing NoiseCanvas, pre-baked frames). **Never put grain over photos.**
- **Scanlines and vignette:** one static fixed layer, cold world only.
- **Browser surfaces carry the world:**
  - text selection: `--lantern` at 35%;
  - caret: `--lantern`;
  - thin scrollbars with a `--bone-dim` thumb;
  - underline offset 3 px, link underlines drawn as ink strokes on paper;
  - `accent-color: var(--lantern)`.
- **Icons:** a Phosphor duotone subset (about 20 SVGs, sprite). One stroke weight everywhere. **No emoji used as icons** (today 🕯 renders as a thin glyph).

---

## 3. The object kit

These replace generic cards and chips. Build them in `apps/web/src/components/objects/`. Every object is real DOM text on a real texture. Images are backgrounds and masks, never text baked into a picture.

| Object | What it is | Used for | Assets |
|---|---|---|---|
| `TV` | Bezel-masked screen. Static, OSD, captions inside. Glass glare. The power-off animation. | `/t`, `/demo` cold beats, error cards | R1 crop or the Poly Haven TV render; static canvas |
| `VCRPanel` | A front-panel strip: DSEG7 clock, three copy LEDs, REC dot | Curse status, the header in the cold world | C3 or a rendered panel |
| `Cassette` | Photographed or rendered tape with a **live label** (handwriting font over a scanned label sticker) | Hero tape, "name your ghost", pass to 3, app icon | V1 or the Blender render; S3 label |
| `Spine` | A tape lying flat, spine out: name, sticker, candle on the right end | Haunt rows, the shelf | W4 crop or render; S1 |
| `RentalSlip` | Ruled slip paper with stamp boxes | Rules/consent, "did you send it?", the demo end card | S3 slip; S2 stamps |
| `Stamp` | A scanned impression that lands with press physics | Every commit: Accept, Sent, Vote, Rewound | S2 |
| `Receipt` | Thermal paper: "WHAT LEFT YOUR PHONE" | Replaces the JSON payload viewer | S3 receipt |
| `MessageSlip` | An index card holding one AI draft; `{friend}` is a hand-ruled blank | AI drafts | S3 card |
| `SlideSwitch` | A VCR hardware slide switch | Tone (SP = warm, LP = funny, EP = short), language (EN / Hinglish / हिन्दी), Calm, Sound | Drawn with CSS on `--cold-surface` (a switch, not a real object, so CSS is fine) |
| `Candle` | **The only candle**, used everywhere. The filmed flame sprite (C1, 24 frames) composited with `mix-blend-mode: screen`. Height = flame/100; band drives flicker, lean, smoke (C3) and wick (C5). | Haunt, game headers, `/r`, the Spread, the lift | C1–C5 |
| `LightPool` | A radial light sized by a `Candle` or the TV | Warm-world layout | CSS |
| `ShadowPuppet` | The S4 costume silhouette, scaled 2.5×, blurred 2–6 px, behind the friend's candle. Opacity and sharpness follow the flame; it wobbles ≤2 px with the flicker. | Haunt rows, profile, game headers | S4 SVG |
| `CostumeAvatar` | The S4 silhouette on a warm paper disc (or over the user's optional photo) | Everywhere an avatar appears | S4, S3 |
| `Polaroid` | Scanned instant frame with the photo in the window; caption in handwriting; date imprint | Wall, profile, demo | S3 frame; P1 photos |
| `StringLine` | Jute string with clothespins | Memory Wall | W5 or a scanned string; clothespin cut-out |
| `GameBox` | Kraft box with a hand-lettered lid; the lid sits ajar when a room is open | Arcade | S3 kraft; S1 |
| `Envelope` | Sealed envelope with a wax-seal sticker | Trick or Treat, sealed rounds | S3 envelope |
| `JCard` | Mixtape J-card insert | Remember When, the rules on `/demo` | S3 |
| `Poster` | Hand-painted "NOW SHOWING" poster on newsprint | Summons | S3 newsprint; Yatra One |
| `TicketStub` | A torn ADMIT ONE stub with your costume | Summons votes | S5 |
| `Odometer` | DSEG7 digits that roll | Chain depth, the Spread counters, "⟫⟫ PASSED 14 TIMES" | — |
| `Reel` | Top-down tape reel with wound rings | The Spread | Render or photo |
| `Sticker` | A rental sticker as a state label: NEW RELEASE, REWOUND, SCREENER COPY, needs you | State labels instead of chips | S2/S1 |
| `Sleeve` | The back of a VHS sleeve | `/about`, the `/demo` right panel on laptop | S3 sleeve |

**Buttons:**
- **Primary in the cold world:** a chunky VCR key. Rectangular, 6 px radius, `--lantern` fill, `--ink` label in Anek 600 uppercase, a 1 px top highlight, pressed = translateY(1px) plus a darker fill. Height ≥48 px.
- **Primary in the warm world:** the same key, warm-lit.
- **Commit actions** (Accept, I sent it, Vote) are **stamp boxes** on paper: tap and the stamp lands (§5).
- **Secondary:** text-on-paper links with ink underlines, or ghost keys with a `--bone-dim` label.
- **Destructive actions** always get a confirm sheet and are never placed next to navigation.

---

## 4. Motion, sound and haptics

**The motion system** (Emil Kowalski rules):
- Animate `transform` and `opacity` only. `clip-path` is allowed.
- Never `scale(0)`.
- Entrances use `ease-out`, `cubic-bezier(0.23,1,0.32,1)`. On-screen movement uses `cubic-bezier(0.77,0,0.175,1)`.
- UI moves stay ≤250 ms. Screens take 300–450 ms. Hero moments have their own timing (§5).
- Use transitions, not keyframes, for anything a user can trigger twice.
- Hover effects only under `(hover: hover) and (pointer: fine)`.
- **Never animate something used dozens of times a day.**

**Route transitions:**
- Use React 19.3 `<ViewTransition>` with `<Link transitionTypes>`: "rewind" going back, "fast-forward" going forward, as stepped horizontal smears of 300–450 ms, with the OSD anchored.
- Wrappers go in `page.tsx`, not `layout.tsx`.
- Browser back/forward won't animate; that's acceptable.
- Low tier: a 150 ms cross-fade. Calm: instant.
- Recipe: playbook §5.2.

**Sound (§7 of the asset manifest):**
- Real recordings for the moments where a real sound is expected (below). Keep the Web Audio synths for hiss, heartbeat, ticks and the chime layer.
- Nothing plays before the first gesture, and every sound has a caption.
- Total UI sound ≤120 KB, mono Opus/AAC, loaded after first interaction.

| Moment | Sound |
|---|---|
| Tape inserted | Insert clunk (F1, or fs216766 trimmed) |
| Motor running | Synth motor + hiss |
| Stamp lands | Stamp thump (F4) |
| TV power-off | Reversed CRT-on (fs693860) + falling hiss |
| Match strike | F5 / fs248236 |
| Candle catches | Synth whoomph |
| Lift | Chime (fs351408, trimmed) |
| Paper slides | fs349698 / F6 |
| Envelope or stub tear | fs593146 / F6 |
| Polaroid | fs616967 |
| Coffin lands | F8 wood knock / F7 carrom coin (Kenney chips as fallback) |
| Creak | F9 |
| Candy | F10 |
| Wax seal | F12 |
| Rewind | fs407721; pitch it up for fast-forward |

**Haptics:**
- Android: `navigator.vibrate` after the first gesture, using the short patterns in §5.
- iOS: no programmatic haptics; only real switch toggles vibrate.
- Haptics have their own preference toggle and are off when muted.

**Device tiers** (the playbook §2 has detection code; use a frame-time probe, because `deviceMemory` doesn't exist on iOS):

| Effect | High | Mid | Low | Calm |
|---|---|---|---|---|
| Grain / static | 8 baked frames at 15 fps | 12 fps | static tile | none |
| Tracking band | slow, continuous | hero bursts | one burst | none |
| TV CRT pass | WebGL2 (~4 KB, Lottes math), half resolution, 24–30 fps | none (baked) | none | none |
| Candle | WAAPI baked-noise flicker on the sprite | same | 0.5 Hz breathe | static frame |
| Route transitions | 300–450 ms rewind/FF | ≤300 ms, no blur | 150 ms fade | instant |
| Polaroid develop | `@property --dev` filter, 3 s | layered cross-fade | 1.2 s cross-fade | shown developed |
| Coffin drop | `linear()` bounce + board shake | bounce | bounce | 120 ms fade |
| Videos on screen | ≤1 | ≤1 | poster only | poster only |

---

## 5. Hero moments (build these first; each ships with its calm version)

All times are from the tap (t = 0). Haptic arrays are `navigator.vibrate` patterns.

**H1: Insert the tape** (`/t/[token]` and the `/demo` cold open; cold, `--temp: 0`)

| t (ms) | What happens | Sound | Haptic |
|---|---|---|---|
| before | The cassette half in the slot, TV-lit, painted in <1 s. Glass glare. A big **INSERT TAPE** key. **No timer runs before the tap.** | — | — |
| 0–180 | The cassette slides in (translateY 0 → 56 px) | — | — |
| 180 | Seats; the VCR LED glows | Insert clunk | 25 |
| 180–700 | Black → static (300 ms); OSD `PLAY ▶ SP` | Motor, hiss at −30 dB | — |
| 700–1300 | One tracking band sweeps down | — | — |
| 1300–1900 | The odometer rolls 0000 → depth; "⟫⟫ PASSED 14 TIMES" | Tick per digit | 5,40,5,40,5 |
| 1900–8700 | Four OSD captions (spec §17.2.2 copy), 1.7 s each, with a 1-frame chroma offset. **SKIP ▶▶ always visible.** | Hiss | — |
| ~8700 | Static drops to 30%. The **RentalSlip** slides up with the rules and an empty stamp box. | Paper slide | — |
| Accept | "RENTED · DUE {date}" stamp lands (scale 1.08 → 1, 120 ms) | Thump | 40 |

- **Calm:** a still static frame, the final counter, the captions as a list, the slip visible, the stamp fading in over 150 ms.
- **`/demo` fix:** the 5 s auto-advance is removed. The beat moves on when the captions end or on SKIP. A visible countdown satisfies WCAG 2.2.1.

**H2: The lights go out (the curse lifts)** (`/curse` step 5 and `/demo` beat 5; 2.4 s, up from 1.8 s)

| t (ms) | What happens | Sound | Haptic |
|---|---|---|---|
| 0 | SENT stamp on the slip | Thump | 30 |
| 0–500 | **CRT power-off:** the image collapses to a horizontal line (scaleY → 0.004, 175 ms), the line pulls to the centre (125 ms), a dot holds (100 ms) and fades (100 ms). The room behind dims to black. | Reversed CRT-on + falling hiss | 20 |
| 500–750 | Darkness, a faint afterglow. **Silence.** | — | — |
| 750–900 | A match strikes (C4 frames, screen-blended) | Match | 15 |
| 900–1300 | The candle on the tape catches (C1 sprite grows from the wick). The warm world (R2, or the warm void plus pool) opens from the flame outward (radial mask 0 → 60 vw). `--temp` → 1. | Whoomph | — |
| 1300–1700 | The tape label's "CURSED · 7 DAYS" gets a hand-drawn strike-through (SVG dash, 250 ms); "rewound with love ✓" writes in (clip reveal, 300 ms) | Pencil scratch | — |
| 1700–1900 | **REWOUND** stamp (1.15 → 1, one overshoot) | Thump | 15,30,40 |
| 1900–2400 | The pool settles; three blank tapes slide in for "pass to 3". "LIFTED." in Sixtyfour display size | Chime | — |

- **Calm:** a 300 ms cross-fade from the cold composition to the warm one. The stamp appears without scaling. The chime plays.
- **On a laptop**, this fills the left 60% (the R1 → R2 room swap). Keep any simulated share sheet up for ≥2 s.
- This is **the thumbnail frame** for the video: a candle over a crossed-out label with a red REWOUND stamp in a dark room.

**H3: Someone remembered you** (`/r/[token]`; warm only, never static)
- **Before the tap:** an unlit candle (C5 cold-wick frame) in an 8% pool. "Someone remembered you today." in Anek 28/34. A 4 s breathing glow on the wick.
- **"Light the candle":**
  - 0–150 ms: a match flare (match sound, which also unlocks audio; haptic 15);
  - 150–900 ms: the flame grows and the pool widens from 8% to 35% vw, with paper grain showing as the light grows;
  - 900–2000 ms: the three choices fade in with an 80 ms stagger.
- **"It made my day":** the flame flares (1 → 1.15 → 1, 300 ms) with 6 sparks (haptic 10,40,10).
- **Calm:** the lit state fades in over 200 ms.

**H4: A candle relights** (`/haunt` row, after any game, Polaroid or Summon with that friend)
- 0–300 ms: a match flare at the wick.
- 300–900 ms: the flame grows to its new height. The pool grows. The shadow puppet rises up the wall and sharpens (blur 6 → 2 px, opacity 0.15 → 0.6).
- 900–1300 ms: the "lit again" hand label replaces "embers".
- Then the toast: "Meera's candle will remember that."
- **Calm:** an instant swap.

**H5: A Polaroid develops** (`/wall/new`; 3 s, up from 1.2 s)
- **Shutter:** a 60 ms white flash at 10% (shutter sound, haptic 10).
- **0–400 ms:** the print ejects (translateY 100% → 0).
- **400–3400 ms:** develop. A blue-grey field (`#9AA3A8`); the photo fades in while `sepia(.6) saturate(.4) contrast(.8)` eases to none.
- **Speed-up:** a tap or wiggle halves the remaining time. Hint: "shake it (we won't tell)". Shake (DeviceMotion) only with permission.
- **Then:** the caption in handwriting, then the date imprint.
- **Hang:** drag it to the string; a clothespin clips it at ±3° (clip sound, haptic 20).
- **Calm:** a 200 ms fade.

**H6: A Coffin Drop win** (`/g/[room]`)
- **Each drop:** the coffin sprite falls (350 ms, `linear()` gravity) and settles with one 80 ms bounce (knock sound, haptic 8).
- **Win:**
  - 0–200 ms: non-winning pieces dim to 35%;
  - 200–800 ms: the four winners' lids open in sequence (120 ms stagger), each releasing a small flame that rises 24 px (creaks rising in pitch);
  - 800–1300 ms: a thread of light joins the flames, and a Yatra One "FOUR IN A ROW!" board drops in on kraft;
  - then: the bond candle in the header grows.
- **Pieces are never colour alone:** light wood with a flame emboss (you), dark wood with a ghost emboss (them).
- **Loser's view:** "So close. Rematch?"

**H7: The Spread grows and rewinds** (`/spread`, `/demo` 45–55 s)
- **The screen opens zoomed in on the deepest real chain.** Its flames light up hand to hand ("12 hands"), then the view pulls back to the whole reel.
- **A new node:** a spark travels along the wound tape (500 ms), and the node burns from a cold static dot into a flame (300 ms). The odometers roll.
- **REWIND ◀◀** (hold): the reel turns backwards and nodes go out newest-first (≤20 s), then replay forwards at 4×.
- **"Your candle":** a lantern glow plus a leader-line label. Demo nodes sit on a separate small reel with a SCREENER COPY stamp.
- **Calm:** the list view updates, and rewind is a stepped slider.
- **Performance:** Canvas2D with a pre-rendered glow sprite, capped at 30 fps on low-end devices.

---

## 6. Screen by screen

The critique fixes (`00_design_critique.md`) are folded in. Effort: S = under 1 h of agent time, M = 1–3 h, L = longer than that.

| Route | World | Direction | Key fixes from the critique | Effort |
|---|---|---|---|---|
| `/t/[token]` | cold | H1. TV + cassette photo, RentalSlip for the rules, stamp to accept. "Already claimed" = an empty sleeve with a RENTED OUT stamp. | No timer before the tap. Language and Calm `SlideSwitch`es on the VCR panel (today they can't be reached). The rules ask for **one** decision at a time: move the city opt-in after Accept. | M |
| `/curse` 1: warm-up pass | twilight 0.15 | A blank tape: write a current friend's name on its label | — | S |
| `/curse` 2: name your ghost | twilight 0.25 | A full-width **blank cassette label**; the name is written *on* the label in handwriting. A "stays on this phone" padlock sticker. The safety box is a yellow staff note. Each character typed thins the static by 3%. | Keep the lock *inside* the field (a strength). Keep the "asked for space" line. | S |
| `/curse` 3: AI drafts | twilight 0.4 | Three `MessageSlip`s, selectable. Tone is a `SlideSwitch` (SP/LP/EP); language is a 3-way switch. The privacy proof is a `Receipt` ("WHAT LEFT YOUR PHONE": `language: hinglish · tone: warm · memory: college canteen · name: ________`), and "See the raw request" opens the JSON one tap away (open by default on laptop `/demo`). | **Delete the duplicate chip row** (the slips are the selector). **Pin "Use this one" in the thumb zone.** No JSON as the main UI. "cached example" becomes a small "OFFLINE DRAFTS" receipt header, only when true. | M |
| `/curse` 4: send it yourself | twilight 0.5 | The editable slip; clearly labelled share buttons; "Did you send it?" with SENT / NOT YET stamp boxes | — | S |
| `/curse` 5: the lift | 0 → 1 | **H2** | Make it the biggest moment: display size, full stage | M |
| `/curse` 6: pass to 3 | warm | Three blank tapes; tap one to write a label (stays on the phone). Sharing plays a 600 ms "dubbing" animation, "COPY 1 OF 3". | — | M |
| VCR status (`/curse` later) | cold | `VCRPanel` with the DSEG7 countdown, three copy LEDs, a small lantern; ◀◀ Rewind if the curse lapsed | — | S |
| `/r/[token]` | warm, no static | **H3**. One candle, three quiet paper buttons; "This was unwanted" stays a plain text link | — | S |
| `/haunt` | warm | **Lit rows, not cards.** Each friend is a `Spine` + `Candle` + `ShadowPuppet` in a `LightPool`. Order follows FR-BOND-014 (Flickering and Embers first). "Needs you" is a matchbox strip ("Strike a match for Meera"). Empty slots are blank spines, "Reserved for ______". Laptop: the R2 shelf photo as the backdrop. | **No "Lit 86" numbers.** The flame *is* the status; the accessible name keeps the number ("Candle with Kavya: flickering, 62 of 100"). Cut actions per row to **one** primary (Play) plus an overflow; the rest go in the friend's sheet. Fix the repeated line on the Meera card. | L |
| `/u/[handle]` | warm | An open **sleeve**: costume cover, handle as a film title (Yatra One), tagline as the epitaph. Inside: the Polaroids they're tagged in, then a membership card with stamped history. | — | M |
| `/arcade` | warm | **The games cupboard:** a `GameBox` per game, hand-lettered lid, "2 players · 2 min", lid ajar when a room is open, with the friend's shadow peeking | — | M |
| `/g/[room]`, shared header | warm | The friend's lit row shrunk into the header; turn state in handwriting ("your move" / "Meera is thinking…") | Hide "Press 1, 2 or 3" on touch devices | S |
| Coffin Drop | warm | Wooden rack, embossed pieces, **H6** | — | M |
| Trick or Treat | warm | Two `Envelope`s per round; choosing one seals it (wax-seal sound); when both are sealed, two doors open together (500 ms) with a creak then candy; the score is a candy jar that fills | — | M |
| Since We Last Spoke | warm | Three index cards with an "end-to-end sealed" sticker; **the fib glitches out** (a 400 ms tracking tear, the only glitch in the warm world; a cross-fade in Calm); truths get a TRUE stamp | The demo's pre-filled fib is too obvious, so Kavya always wins. Make the demo fib plausible so the round can go either way. | S–M |
| Remember When | warm | Prompts on a `JCard`; answers become "tracks"; when finished it folds into a case | — | M |
| `/wall` | warm | `StringLine`s across the void; prints at ±3°, a candle pool top-left; captions in handwriting; NEW RELEASE sticker for 24 h; phone: 2 prints per string | No electric string lights (it's a power cut) | M |
| `/wall/new` | warm | An instant-camera viewfinder, then **H5** | — | M |
| `/summons`, `/s/[token]` | warm | A `Poster` ("NOW SHOWING", Yatra One on newsprint); the options are showtimes; voting tears a `TicketStub` with your costume; confirmed = a HOUSEFULL stamp; the `/s` OG image is the poster | — | M |
| `/spread` | both | `Reel` on the cold void; **H7**; the stats rail is DSEG7 odometers with Anek labels and "as of hh:mm" | One number format; no padded "0134" next to "12" | L |
| `/demo` laptop | both | **Left 60%:** the R1 room photo with the TV playing each beat. **Right 40%:** a `Sleeve` back, "IN THIS SCREENER", with chapter rows and timecodes (00:00–01:00); the current row lit; "Next ▶" is a ▶▶\| key. **At the lift, the whole room swaps R1 → R2**, and the right panel stays in candlelight from then on. The end card is a `RentalSlip` with two stamp boxes: **Curse a real friend** and **Behind the tape**. | One progress system only (drop the separate 4-item checklist). Add a Back key. "Start over" sits away from nav and has a confirm. Nothing cut off at 1280×800; no empty lower half. | M |
| `/demo` phone | both | A tight crop of the same room pair; the tape counter as chapter progress; only one thing per beat; Next pinned bottom-right | Checklist, "Behind the tape" and reset no longer trail every beat; they go in a ⋯ sheet | M |
| `/about` | warm | A full-page scanned **sleeve back**: synopsis, "Special features", a "Technical specifications" box for privacy ("Your ghost's name: this phone only"), a "Rated K for Kindness" box (parody, no real rating marks), credits from `ASSETS.md`, and the tape-path diagram (phone → AI, redacted → phone → WhatsApp) | Make clear this is the privacy page | M |
| States | — | Offline: a VCR blue screen, "NO SIGNAL. Your tape is safe on this phone." Server error: "PLEASE STAND BY" (in Hinglish and Hindi with "Rukawat ke liye khed hai" underneath). 404: a photo of a chewed tape, "This tape got eaten by the VCR." Empty Haunt: three reserved spines. Empty Wall: an empty string with pegs. Loading: OSD "TRACKING…". Realtime down: a LIVE-ISH stamp. AI down: an OFFLINE DRAFTS receipt. | "The tape jammed" must say what went wrong | M |
| OG images (`next/og`) | — | 1200×630 JPEG ≤200 KB (WhatsApp previews reportedly fail above about 300 KB). `/t`: a cassette photo + label + "⟫⟫ PASSED n TIMES", no names. `/r`: a lit candle. `/g`: a game box. `/s`: the poster. `/h`: a shelf spine. | Flexbox only in `next/og`; TTF/OTF/WOFF fonts | M |
| App icon | — | The cassette with the hand-lettered "7" label, an amber rim light on the void. Plus maskable and monochrome variants. | — | S |

---

## 7. Performance, accessibility, culture

**Performance budgets** (target: a ₹10–15k Android over 4G):

| Metric | Budget |
|---|---|
| LCP | ≤2.5 s on 4G throttling |
| INP | ≤200 ms |
| JS added by the overhaul | ≤35 KB gz |
| Phone hero image | ≤120 KB AVIF |
| Row thumbnail | ≤15 KB |
| Flame sprite sheet | ≤60 KB WebP, shared by every candle |
| Tape loop video | ≤400 KB, loaded after first paint |
| Grain tile | ≤20 KB |
| Fonts per route | ≤150 KB |
| UI sound | ≤120 KB |
| Videos on screen (phone) | ≤1 |
| WebGL | Never required on phones |

**Accessibility:**
- WCAG 2.2 AA.
- State is never shown by colour alone (emboss, shape, label).
- Contrast ≥4.5:1 for text on every texture. Check the handwriting at ≥20 px.
- 44 px tap targets.
- Visible focus in the world's colours.
- A caption for every sound.
- Calm defaults on under reduced motion, and its toggle is reachable on every route, including `/t`, `/r`, `/curse` and `/demo`.
- No auto-advance without a visible, pausable countdown.
- Decorative media is `aria-hidden`. Objects carry real text.

**Culture:**
- Candles only in the first build; no diya, deity, ouija or ritual imagery.
- Have native speakers check Hinglish and Hindi.
- No "load-shedding" or inverter jokes.
- Pair Indian and US cues: PLEASE STAND BY / Rukawat ke liye khed hai.

## 8. Never ship (any one of these fails review)
1. A 1 px bordered rounded card as a container, or cards nested in cards.
2. Inter, or any of the retired faces. VT323/Sixtyfour or handwriting as body text. More than one Yatra One element per screen.
3. A number with no word or object next to it ("Lit 86").
4. Red outside the REC dot and stamp ink. Red or saturated flashes.
5. Glitch while the user reads or types, or anywhere in the warm world (except the SWLS fib).
6. Sound before a gesture, or without a caption.
7. Static, VHS blue or curse words on `/r`.
8. Countdowns on friendships.
9. AI-generated or stock imagery. Code-drawn imitations of physical objects. Emoji used as icons.
10. Third-party logos or trade dress anywhere.
11. Per-element DEMO badges (use one SCREENER COPY stamp plus the honest bot text).
12. Text that fades into darkness.
13. Gradient text, glassmorphism, glow halos, hard offset shadows, side-stripe borders, eyebrow labels above headings.
14. Any route over its performance budget. Two videos playing at once on a phone.

---

## 9. Spec changes to log in `docs/spec-decisions.md`
- **Typography:** Inter, VT323, Special Elite and Caveat replaced by Anek, Sixtyfour, DSEG7, Yatra One, Shantell Sans and Kalam (§2.2).
- **Lift:** 1.8 s → 2.4 s (H2).
- **Polaroid develop:** 1.2 s → 3 s with tap or shake to speed up (H5).
- **Candle:** one filmed-sprite `Candle` replaces the SVG, Lucide and emoji candles.
- **Avatars:** paper-cut silhouettes replace the 12 code-drawn costumes. The costume IDs in `@sd/contracts` stay the same; only the art changes.
- **DEMO badges:** replaced by one SCREENER COPY stamp per demo object. "DEMO GHOST · bot" stays word for word.
- **`/demo`:**
  - the 5 s auto-advance is removed (WCAG 2.2.1);
  - one progress system;
  - the JSON becomes a receipt, with the raw request one tap away.
- **The Pixi CRT pass:** replaced by a raw WebGL2 shader on the high tier only.

## 10. Definition of done (for each phase and for the whole overhaul)
- `pnpm typecheck && pnpm lint && pnpm test && pnpm test:props && pnpm guards` all pass.
- `pnpm e2e:demo` passes on Pixel 7 and Desktop Chrome, and the demo still fits in 60 s.
- **Screenshots** come from a **production build** (`pnpm build && pnpm --filter web start`), so the Next dev badge is absent:
  - at 390×844, 360×740 and 1280×800;
  - in `docs/shots/latest/`;
  - including the lift beat (add a `5-lift` shot).
- Then look at every screenshot and fix what's off before claiming done.
- **Calm mode** has been checked on every hero moment.
- **Lighthouse mobile:** Performance ≥85 and Accessibility ≥95 on `/t/[token]`, `/demo` and `/haunt`.
- **Every new asset** has a row in `ASSETS.md` and the needed credit in `docs/CREDITS.md`. No placeholder drawings remain; grey placeholders are allowed only where a capture is still missing, and they're listed in `ASSETS.md`.
- **None of the §8 bans** appear. Run the Impeccable detector from the repo root, and resolve any `grep -rn "rounded-card\|border-line" apps/web/src` hits.
