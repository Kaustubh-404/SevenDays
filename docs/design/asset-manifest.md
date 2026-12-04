# Asset pack: what's in this folder and the licence for each file

Assembled 2026-12-03. Every licence was opened and read, except where marked (I). This folder is the **input**. Kiro processes the files into `apps/web/public/` (subsetting, AVIF/WebP, trimming) and writes `docs/CREDITS.md` and `ASSETS.md` in the repo.

**Status key**
- **FINAL**: ships as it is, after processing.
- **PLACEHOLDER**: use it until the team's own capture (`SHOOT_LIST.md`) replaces it.

## Fonts (`fonts/`, all SIL OFL 1.1; licence texts in `fonts/LICENSES/`)

| File | Role | Notes | Status |
|---|---|---|---|
| `AnekLatin[wdth,wght].ttf` | Body and UI text (Latin) | Ek Type, Mumbai. Instance to wdth 100, wght 400–700 and subset to Latin (~39 KB woff2). Condensed `wdth 75` is for tape spines. | FINAL |
| `AnekDevanagari[wdth,wght].ttf` | Body and UI text (Hindi) | The variable Devanagari file is 742 KB, so ship **static** 400 and 600 instances (~90 KB each) behind `unicode-range`. | FINAL |
| `YatraOne-Regular.ttf` | Display and signage (Latin + Devanagari) | Drawn from Mumbai railway signage. **At most one element per screen.** | FINAL |
| `Sixtyfour[BLED,SCAN].ttf` | VCR on-screen display | Latin subset is about 5 KB. Its `SCAN` and `BLED` axes are live CRT effects: tie SCAN to how much curse is left. It has no ▶ ◀ ■ glyphs, so draw those as SVG (Pixelarticons). | FINAL |
| `DSEG7Classic-Regular/Bold.woff2` | VCR LCD clock ("6D 04H") | OFL with Reserved Font Name "DSEG": **ship it unmodified, do not subset**. About 5 KB. | FINAL |
| `Kalam-Regular/Bold.ttf` | Handwriting (Devanagari, plus the Latin fallback) | Indian Type Foundry. | FINAL |
| `ShantellSans[BNCE,INFM,SPAC,wght].ttf` | Handwriting for changing text (Latin) | Make a static instance (`wght 500, INFM 100, BNCE 50`, ~62 KB). Randomise `BNCE` per caption so it doesn't read as a font. Replace it with the team's own hand-lettering where the text never changes (SHOOT_LIST H). | FINAL (dynamic text) |

Retire VT323, Special Elite, Caveat and Inter. The 4 px spacing scale stays.

## Textures (`textures/`, CC0 1.0)

| File | Source | Use | Status |
|---|---|---|---|
| `film-grain-kodak-ultramax400-crop.jpg` | Wikimedia Commons, `File:KodakUltramax400GrainScan01.jpg` by Wiley.andrew.r, CC0 | A real 35 mm grain scan. High-pass it to mid-grey and tile it at 256–512 px (~17–65 KB WebP). **Flat surfaces only, never over photos.** | FINAL |
| `Paper003_Color.jpg` | ambientCG Paper003, CC0 | Label paper, index cards, slips. Tint it in CSS. | FINAL until our scans exist |
| `Paper006_Color.jpg` | ambientCG Paper006, CC0 | Kraft card: game boxes, the sleeve | FINAL until our scans exist |
| `Tape005_Color.jpg` and `_Opacity.jpg` | ambientCG Tape005, CC0 | Torn tape strips, using the opacity map as WebP alpha | FINAL |
| `CardboardSet001_Color.jpg` and `_Opacity.jpg` | ambientCG CardboardSet001, CC0 | Sleeve and box edges | FINAL |

## Audio (`audio-placeholders/`)

These are **Freesound HQ previews** (MP3) of CC0 sounds; the licence of each was checked on its sound page. Download the originals (free Freesound login) for best quality, or replace them with our own foley (SHOOT_LIST F). Trim each to the cue (≤120 ms for UI ticks, longer for hero moments), normalise to −3 dB, and export mono Opus with an AAC fallback. Keep the whole UI sound set at **≤120 KB**.

| File | Freesound ID, author | Cue |
|---|---|---|
| `fs216766_tape-insert_PanZen.mp3` | #216766 PanZen | Tape insert clunk (trim to ~0.6 s) |
| `fs216765_tape-eject_PanZen.mp3` | #216765 PanZen | Eject |
| `fs407721_vcr-rewind_airblock.mp3` | #407721 airblock | Rewind whirr; pitch it up for fast-forward |
| `fs134779_vhs-tracking-hiss_raymonster.mp3` | #134779 raymonster | Hiss bed (8 s seamless loop) |
| `fs693860_crt-switch-on_Fission9.mp3` | #693860 Fission9 | TV on. **Reverse it** for the power-off "tunk" in the lift. |
| `fs248236_match-strike_JarredGibb.mp3` | #248236 JarredGibb | Match strike (the lift, relighting a candle, `/r`) |
| `fs242867_candle-blowout_Reitanna.mp3` | #242867 Reitanna | Candle goes to embers |
| `fs349698_soft-swoosh_Mikes-MultiMedia.mp3` | #349698 Mikes-MultiMedia | Sheet and slip slide |
| `fs616967_polaroid-click-whirr_TRP.mp3` | #616967 TRP | Polaroid shutter and eject |
| `fs181774_paper-rustle_keweldog.mp3` | #181774 keweldog | Paper pick-up |
| `fs593146_envelope-tear_21100375.mp3` | #593146 21100375 | Envelope, ticket-stub tear |
| `fs351408_lift-chime_newagesoup.mp3` | #351408 newagesoup | "Curse lifted" chime (trim to 2 s) |
| `fs171233_windup-spring_OrbitalChiller.mp3` | #171233 OrbitalChiller | Rewind wind-up |
| `fs210799_music-box_Yuval.mp3` | #210799 Yuval | Optional music-box loop on the lifted screen (≤150 KB) |
| `fs181252_gentle-wind_mario1298.mp3` | #181252 mario1298 | Optional room-tone bed for the warm world |
| `chipLay1.ogg`, `chipsCollide1.ogg`, `chipsHandle1.ogg` | Kenney "Casino Audio", CC0 | Fallback Coffin Drop knock. A recorded wooden-box knock is better. |

Keep these synthesised (they already exist in `lib/sound`): static bursts, the heartbeat, UI ticks and countdown beeps.

## Not in this folder (fetch with an account, or via npm)

| What | Where | Licence | Notes |
|---|---|---|---|
| UI icons | `@phosphor-icons/core` (npm). Copy about 20 duotone SVGs into a sprite. | MIT | Don't import `@phosphor-icons/react` wholesale (1 MB). |
| OSD transport icons | `pixelarticons` (npm or GitHub `halfmage/pixelarticons`) | MIT | Matches the Sixtyfour pixel grid. Draw rewind and fast-forward from two play triangles. |
| VHS cassette 3D, **only if no real tape can be shot** | Sketchfab "VHS" by Dolgov12 (login) | CC BY 4.0. Credit: `"VHS" by Dolgov12 is licensed under CC BY 4.0. Changes: sleeve meshes removed, new label, rendered to images.` | **Delete both sleeve meshes** (one shows "The Thing" film art). Render to AVIF stills only and never ship the GLB. |
| CRT TV 3D | Poly Haven `television_02` | CC0 | Render only (OG image, the `/demo` room fallback) |
| Coffins | Kenney "Graveyard Kit" (kenney.nl, "Continue without donating") | CC0 | Render top-down to sprites in two finishes; never ship live 3D |
| CRT shader math | libretro `crt-lottes.glsl` (Timothy Lottes) | Public domain | About 3 KB of GLSL in our own WebGL2 pass |

## Rejected (don't use)
- **Fontshare fonts** (Satoshi, Clash and the others): their licence forbids subsetting and public repos.
- **Sound and footage libraries:** Sonniss, Pixabay, BBC SFX, Freepik/Videvo, Lost and Taken, Rawpixel, ActionVFX. Their licences either forbid redistribution in a repo or weren't clear enough to rely on.
- **Code and art:** Shadertoy code (CC BY-NC-SA, (I)), stock Halloween photos, and anything AI-generated.
- **Logos:** any photo showing a Blockbuster, VCR brand, Polaroid/Instax or Doordarshan logo.
- **The current assets:** every current `public/tape/*`, `public/demo/polaroid-*.svg`, the code-drawn costumes, the candle and cassette SVGs, the app icons and the OG images.
