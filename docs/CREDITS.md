# Credits and licences

Seven Days is MIT-licensed (`LICENSE`). Everything below ships with the app. Nothing comes from
*The Ring* / *Ringu* or any other film: no imagery, names, footage, music or quotes.

## Fonts
From the UI overhaul asset pack (`plans/ui-overhaul/asset-pack/fonts`, assembled 2026-12-03 from the foundries'
releases). Processed by `scripts/assets/fonts.py` (fontTools: variable instancing + subsetting) into
`apps/web/src/styles/fonts/` (woff2, self-hosted with `next/font/local`) and `apps/web/src/assets/og-fonts/`
(static TTF instances for `next/og`). The OFL texts ship in `apps/web/public/fonts/LICENSES/`.

| Font | Licence | Bundled as |
|---|---|---|
| Anek Latin — Ek Type | SIL Open Font License 1.1 | `AnekLatin-var.woff2` (wdth 75–100, wght 400–700, Latin), `og-fonts/AnekLatin-400.ttf`, `-700.ttf` |
| Anek Devanagari — Ek Type | SIL Open Font License 1.1 | `AnekDevanagari-400.woff2`, `-600.woff2` (static instances, Devanagari) |
| Yatra One — Catherine Leigh Schmidt | SIL Open Font License 1.1 | `YatraOne-latin.woff2`, `YatraOne-deva.woff2`, `og-fonts/YatraOne.ttf` |
| Sixtyfour — Jens Kutilek | SIL Open Font License 1.1 | `Sixtyfour-var.woff2` (SCAN + BLED axes, Latin), `og-fonts/Sixtyfour.ttf` (SCAN 0, BLED 0) |
| DSEG7 Classic — keshikan | SIL Open Font License 1.1, Reserved Font Name "DSEG" | `DSEG7Classic-Regular.woff2`, `-Bold.woff2`, **unmodified** (not subset, not renamed) |
| Shantell Sans — Shantell Martin, Arrow Type | SIL Open Font License 1.1 | `ShantellSans-hand.woff2` (static wght 500, INFM 100, BNCE 50, Latin), `og-fonts/ShantellSans.ttf` |
| Kalam — Indian Type Foundry | SIL Open Font License 1.1 | `Kalam-400.woff2`, `Kalam-700.woff2` |

Subset and instanced files keep their original family names except where noted; none of these except DSEG
declares a Reserved Font Name. Retired on 2026-12-04: VT323, Special Elite, Caveat, Inter, Noto Sans Devanagari.

## Icons
- [Phosphor Icons](https://phosphoricons.com) (`@phosphor-icons/core`, duotone) — MIT License, © Phosphor Icons.
- [Pixelarticons](https://pixelarticons.com) (`pixelarticons`) — MIT License, © Gerrit Halfmann. Transport glyphs; rewind,
  fast-forward and skip are composed from its play triangle.
- Both are copied into one sprite, `apps/web/public/icons/sprite.svg`, by `scripts/assets/icons.mjs`.

## Sound
- **Synthesised at runtime** with the Web Audio API (`apps/web/src/lib/sound/`): the tape hiss bed, mains hum, motor
  whir, heartbeat, UI ticks, the reply shimmer, the summon bell and the chime layer.
- **Recorded cues** in `apps/web/public/sound/` (mono Opus + AAC, 37 KB / 62 KB in total), trimmed and normalised by
  `scripts/assets/audio.py`. They are CC0 placeholders until the team's own foley (SHOOT_LIST F*) replaces them:
  - Freesound (CC0 1.0): #216766 and #216765 by PanZen (tape insert, eject); #693860 by Fission9 (CRT switch-on,
    reversed for the power-off); #248236 by JarredGibb (match strike); #351408 by newagesoup (lift chime);
    #349698 by Mikes-MultiMedia (paper slide); #593146 by 21100375 (envelope tear); #616967 by TRP (Polaroid);
    #407721 by airblock (VCR rewind); #181774 by keweldog (paper rustle, used for the seal); #242867 by Reitanna
    (candle blow-out).
  - Kenney "Casino Audio" (CC0 1.0): `chipLay1` (Coffin Drop knock), `chipsHandle1` (candy).
- The tape's own audio track is synthesised by ffmpeg's `anoisesrc` / `aevalsrc` in `scripts/make-tape.sh`.

## Tape footage
- `apps/web/public/tape/*` is **procedurally generated** by `scripts/make-tape.sh` from ffmpeg's built-in sources and
  filters: CRT snow, a tracking band, tears, head-switching noise, colour bleed, scanlines. Since 2026-12-04 it shows
  no drawn objects (the old drawn cassette and lantern glow were removed, UI brief §0.1). No camera or stock footage.
- Flash safety is checked per frame by the script (luminance change < 10%, at most 3 flashes per second).

## Textures
- Film grain: Wikimedia Commons `File:KodakUltramax400GrainScan01.jpg` by Wiley.andrew.r, CC0 1.0.
- Paper, kraft, card and tape: ambientCG Paper003, Paper006, CardboardSet001, Tape005 (CC0 1.0).
- Processed by `scripts/assets/textures.py` into `apps/web/public/{fx,paper}/`.

## Candle footage
- **"027 Lighting And Blowing Of A Candle (Slow Motion)" by Giles Laurent**, Wikimedia Commons,
  https://commons.wikimedia.org/wiki/File:027_Lighting_And_Blowing_Of_A_Candle_(Slow_Motion)_Video_By_Giles_Laurent.webm,
  licensed **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/). Changes: trimmed into the C1 (steady
  flame), C3 (blow-out), C4 (lighting; a gas lighter, not a match) and C5 (four still states) cuts, cropped to 9:16,
  scaled to 1080×1920; then cropped tight on the flame, given a feathered, luminance-keyed alpha and turned into
  sprites and stills by `scripts/assets/captures.py`. The derived files in `apps/web/public/capture/` are shared under
  the same licence, CC BY-SA 4.0. The team did not film this footage. Also credited on `/about`.

## Images
- Apart from the candle footage above, no photos yet: every other photographed object (candles, cassette, TV, room pair, spines, string, costumes, the demo
  Polaroids) is a grey placeholder until the team's captures land; the full list is in `ASSETS.md`.
- OG cards (`public/og/`, dynamic `/t` and `/r` cards) and PWA icons (`public/icons/`) are flat typeset compositions
  made for this project (`scripts/make-static-assets.tsx`, `lib/server/og-cards.ts`). No photos, no faces, no brand
  marks, no third-party trade dress.

## Libraries
Runtime and build dependencies and their licences are listed in `docs/DEPENDENCIES.md`.
