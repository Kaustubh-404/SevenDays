# ASSETS: every shipped asset, its source and licence

The UI overhaul (`docs/design/ui-brief.md` §0.1, §10) needs one row per shipped file, plus every grey placeholder still
waiting for a capture. Credits and licence texts are in `docs/CREDITS.md`; the downloaded inputs are described in
`docs/design/asset-manifest.md`. Capture IDs (C1, R1, S4, …) refer to `plans/ui-overhaul/SHOOT_LIST.md`.

Re-run the processing scripts after a capture lands: `python3 scripts/assets/fonts.py`, `textures.py`, `audio.py`
(prefers team recordings in `plans/ui-overhaul/raw/`), `node scripts/assets/icons.mjs`, `bash scripts/make-tape.sh`,
`pnpm og:static`.

## Shipped files

| ID | Path | Source | Author | Licence | Model release | Notes |
|---|---|---|---|---|---|---|
| font-anek | `apps/web/src/styles/fonts/AnekLatin-var.woff2`, `AnekDevanagari-{400,600}.woff2`, `src/assets/og-fonts/AnekLatin-{400,700}.ttf` | asset pack | Ek Type | OFL 1.1 | n/a | instanced + subset (`fonts.py`) |
| font-yatra | `…/fonts/YatraOne-{latin,deva}.woff2`, `og-fonts/YatraOne.ttf` | asset pack | Catherine Leigh Schmidt | OFL 1.1 | n/a | subset |
| font-sixtyfour | `…/fonts/Sixtyfour-var.woff2`, `og-fonts/Sixtyfour.ttf` | asset pack | Jens Kutilek | OFL 1.1 | n/a | SCAN + BLED axes kept |
| font-dseg7 | `…/fonts/DSEG7Classic-{Regular,Bold}.woff2` | asset pack | keshikan | OFL 1.1, RFN "DSEG" | n/a | **unmodified** |
| font-shantell | `…/fonts/ShantellSans-hand.woff2`, `og-fonts/ShantellSans.ttf` | asset pack | Shantell Martin, Arrow Type | OFL 1.1 | n/a | static wght 500 / INFM 100 / BNCE 50 |
| font-kalam | `…/fonts/Kalam-{400,700}.woff2` | asset pack | Indian Type Foundry | OFL 1.1 | n/a | Devanagari handwriting |
| font-licences | `apps/web/public/fonts/LICENSES/OFL-*.txt` | asset pack | — | — | n/a | licence texts |
| tex-grain | `apps/web/public/fx/grain.webp` (17.7 KB) | Wikimedia Commons `File:KodakUltramax400GrainScan01.jpg` | Wiley.andrew.r | CC0 1.0 | n/a | high-passed, tileable 256 px; warm voids only |
| tex-paper-label | `apps/web/public/paper/paper-label.webp` | ambientCG Paper003 | ambientCG | CC0 1.0 | n/a | luminance detail, tinted in CSS |
| tex-paper-kraft | `apps/web/public/paper/paper-kraft.webp` | ambientCG Paper006 | ambientCG | CC0 1.0 | n/a | boxes, sleeves |
| tex-paper-card | `apps/web/public/paper/paper-card.webp` | ambientCG CardboardSet001 | ambientCG | CC0 1.0 | n/a | index cards, Polaroid frames |
| tex-tape-strip | `apps/web/public/paper/tape-strip.webp` | ambientCG Tape005 (+ opacity) | ambientCG | CC0 1.0 | n/a | torn tape strips |
| icons | `apps/web/public/icons/sprite.svg` | `@phosphor-icons/core` 2.1.1 (duotone), `pixelarticons` 2.4.2 | Phosphor Icons; Gerrit Halfmann | MIT | n/a | built by `scripts/assets/icons.mjs` |
| snd-tape-insert | `apps/web/public/sound/tape-insert.{webm,m4a}` | Freesound #216766 (placeholder for F1) | PanZen | CC0 1.0 | n/a | trimmed 0.55 s |
| snd-tape-eject | `…/sound/tape-eject.*` | Freesound #216765 | PanZen | CC0 1.0 | n/a | |
| snd-power-off | `…/sound/power-off.*` | Freesound #693860, reversed | Fission9 | CC0 1.0 | n/a | H2 |
| snd-match | `…/sound/match.*` | Freesound #248236 (placeholder for F5) | JarredGibb | CC0 1.0 | n/a | H2, H3, H4 |
| snd-chime | `…/sound/chime.*` | Freesound #351408 | newagesoup | CC0 1.0 | n/a | trimmed 2 s |
| snd-paper | `…/sound/paper.*` | Freesound #349698 (placeholder for F6) | Mikes-MultiMedia | CC0 1.0 | n/a | |
| snd-tear | `…/sound/tear.*` | Freesound #593146 (placeholder for F6) | 21100375 | CC0 1.0 | n/a | |
| snd-shutter | `…/sound/shutter.*` | Freesound #616967 | TRP | CC0 1.0 | n/a | H5 |
| snd-rewind | `…/sound/rewind.*` | Freesound #407721 | airblock | CC0 1.0 | n/a | |
| snd-knock | `…/sound/knock.*` | Kenney Casino Audio `chipLay1` (placeholder for F8/F7) | Kenney | CC0 1.0 | n/a | Coffin Drop |
| snd-candy | `…/sound/candy.*` | Kenney Casino Audio `chipsHandle1` (placeholder for F10) | Kenney | CC0 1.0 | n/a | |
| snd-seal | `…/sound/seal.*` | Freesound #181774 (placeholder for F12) | keweldog | CC0 1.0 | n/a | |
| snd-blowout | `…/sound/blowout.*` | Freesound #242867 | Reitanna | CC0 1.0 | n/a | |
| tape-video | `apps/web/public/tape/tape-720x1280.{mp4,webm}`, `tape-loop-3s.mp4`, `tape-poster.jpg` | `scripts/make-tape.sh` (ffmpeg generators only) | Seven Days team | MIT (ours) | n/a | pure CRT signal since 2026-12-04: the drawn cassette and lantern glow were removed |
| og-cards | `apps/web/public/og/og-{default,game,haunt,summon}.jpg`, dynamic `/t`, `/r` cards | `scripts/make-static-assets.tsx`, `lib/server/og-cards.ts` | Seven Days team | MIT (ours) | n/a | JPEG ≤ 200 KB; grey capture slots until V1/C1 land |
| app-icons | `apps/web/public/icons/{icon-192,icon-512,maskable-512,monochrome-512,apple-touch-icon}.png` | `scripts/make-static-assets.tsx` | Seven Days team | MIT (ours) | n/a | typeset stand-in ("7" in Shantell Sans over the V1 slot) until V1 + S1 land |
| cap-candle | `apps/web/public/capture/c1-sprite.webp` (C1, 24 frames), `c3-sprite.webp` (C3 blow-out), `c4-sprite.webp` (C4 lighting, with a gas lighter, not a match), `c5-{tall,lean,glow,cold}.{avif,webp}` | Wikimedia Commons, `File:027_Lighting_And_Blowing_Of_A_Candle_(Slow_Motion)_Video_By_Giles_Laurent.webm` (cut into C1/C3/C4/C5 by the team; not filmed by the team) | Giles Laurent | **CC BY-SA 4.0** (derived sprites and stills stay CC BY-SA 4.0) | n/a | trimmed, cropped to 9:16, scaled; then `scripts/assets/captures.py`: tight crop on the flame, feathered + luminance-keyed alpha (the warm bokeh background removed) |
| demo-polaroids | `apps/web/public/demo/polaroids.json` | ours | Seven Days team | MIT | n/a | captions and alt text only; photos are P1-demo placeholders |

## Grey placeholders still waiting for a capture

Each is a flat neutral rectangle (`#2A2622` warm, `#1A1F28` cold) cut to the final ratio (`components/objects/Placeholder.tsx`).

| Placeholder ID | Capture | Where it shows | Ratio |
|---|---|---|---|
| ~~`C1`, `C5-*`~~ | **landed 4 Dec 23:20** (Giles Laurent footage, above) | every `Candle` in the app | — |
| `C1` on OG `/r` | the OG card still draws a grey candle slot (next/og) | OG `/r` | 9:16 |
| `V1` | V1 cassette photo (or the Dolgov12 render) | `Cassette` on /t, the curse flow, pass to 3, OG /t, app icons | 1.6:1 |
| `R1-tv` | R1 crop or Poly Haven `television_02` render | `TV` bezel (where `bezel="placeholder"`) | 4:3 |
| `R1`, `R2` | R1 / R2 room pair (one tripod position) | `/demo` laptop backdrop, phone crop; R1 → R2 swap at the lift | 3:2 |
| `R2-shelf` | R2 crop (the shelf) | `/haunt` laptop backdrop | 3:2 |
| `W4` | W4 tape spine crop or render | `Spine` (Haunt rows, OG /h) | 7.5:1 |
| `W5-string`, `W5-peg` | W5 jute string, clothespin cut-out | `StringLine` (/wall, demo wall) | strip / 0.35 |
| `S4-<costumeId>` (12) | S4 paper-cut silhouettes | `CostumeAvatar`, `ShadowPuppet` everywhere | 3:4 |
| `P1` | the user's own photo slot | Polaroids without a loaded image | 1:1 |
| `P1-demo-1` … `P1-demo-6` | P1 instant photos of consenting friends | the demo Memory Wall | 1:1 |
| `X-reel` | a top-down reel photo or render | `/spread` `Reel`, the demo reel | 1:1 |
| `X-chewed-tape` | a photo of a chewed tape | the 404 page | 4:3 |
| S1 lettering | S1 hand-lettered titles | game-box lids, "7 DAYS", "THE HAUNT" are typeset until scanned | — |
| S2 stamps | S2 stamp impressions | `Stamp` is ink-boxed type until scanned | — |
| Coffin pieces | Kenney Graveyard Kit renders (two finishes) | Coffin Drop pieces are flat finishes + sprite emboss until rendered | 1:1 |

`plans/ui-overhaul/raw/` was empty when this list was written (2026-12-04 03:20 IST).
