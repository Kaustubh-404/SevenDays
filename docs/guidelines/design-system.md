# Design system: "Tape & Lantern: the night the lights went out"

Read this before touching UI components, CSS or tokens. **Source of truth for the look:**
`docs/design/ui-brief.md` (approved 2026-12-03; it supersedes spec §17.4–§17.10 where they differ, logged in
`docs/spec-decisions.md` #58–#69). Object rules: `docs/design/object-kit-conventions.md`. Dark-first, phone-first.

## Two worlds on one dial
`--temp` (0–1, a registered `@property`, so it transitions) is curse state. `0` = the cold curse world (CRT blue,
static, VCR); `1` = the warm kindness world (a power-cut night lit by candles). `lib/world.ts` holds the route table
(`/t` 0; `/curse` twilight 0.15 → 0.5 then 1 at the lift; `/r`, the Haunt, `/wall`, `/arcade`, `/g`, `/summons`, `/s`,
`/u`, `/about` 1; `/spread` cold with warm flames) and `staticLevel(step, typedChars)`. `components/shell/World.tsx`
sets `--temp` + `data-world` (AppChrome wraps every route; nest `<World paint={false}>` to retint a region).
Static, scanlines and glitch live only in the cold world; `/r` never has static.

## Tokens (`apps/web/src/styles/tokens.css`)
Tailwind's default palette is removed; `globals.css` maps tokens with `@theme inline`.

| Family | Tokens | Use |
|---|---|---|
| Cold | `--cold-void` `#06080D`, `--cold-surface` `#0E131C`, `--crt-glow` `#9FC3FF`, `--osd` `#5AC8FA` | curse world; `--osd` for VCR OSD only |
| Warm | `--warm-void` `#110C09`, `--warm-surface` `#1C1410`, `--flame-core` `#FFE7B0`, `--lantern` `#FFB347`, `--ember` `#E8743B`, `--wick` `#7A7588` | kindness world, primary actions, candle bands |
| Derived | `--void`, `--surface`, `--surface-2`, `--pool` | mixed by `--temp` |
| Text on dark | `--bone` `#EDE6D6`, `--bone-dim` `#B8AF9E` | ≥ 4.5:1 at every `--temp` (UIP-02) |
| Paper and ink | `--paper`, `--paper-shade`, `--kraft`, `--ink`, `--ink-soft`, `--stamp-red`, `--stamp-blue` | objects; red is stamp ink only |
| Signals | `--phosphor` (replies only), `--rec` (the REC dot only), `--focus-dark` / `--focus-paper` | |

Radii: paper 3 px, photos 2 px, VCR keys 6 px, the TV screen 18 px, no pills except `SlideSwitch`. Depth: one contact
shadow (`--shadow-object`) on physical objects only. Light pools (`LightPool`, `.light-pool`) replace containers in
the warm world. Grain (`.grain-void`, Kodak scan, 6%) on flat warm voids only; one fixed scanline + vignette layer
(`.crt-room`) in the cold world only; both sit behind content.

## Type (`styles/fonts.ts`, `next/font/local`, built by `scripts/assets/fonts.py`)
| Utility | Face | Use |
|---|---|---|
| `font-body` | Anek Latin / Anek Devanagari | body 16/24 on phones, 14/20 secondary, 12/16 floor; headings 700 at 87.5% width with `text-wrap: balance` |
| `font-spine` | Anek Latin wdth 75, 600, uppercase +0.04em | spines, sleeve credits, labels |
| `font-sign` | Yatra One | **one** signage element per screen |
| `font-osd` | Sixtyfour (`SCAN` = `--curse-left`) | VCR OSD only, 14–20 px; Calm = SCAN 0, BLED 0 |
| `font-clock` | DSEG7 Classic (unmodified) | clocks, odometers |
| `font-hand` | Shantell Sans / Kalam (`lang="hi"`) | names on labels, captions; ≥ 20 px |

Retired: Inter, VT323, Special Elite, Caveat, Noto Sans Devanagari. Canvas text reads the faces through
`lib/fx/canvas-font.ts`. One number format: `features/spread/format.ts` `formatCount` (no zero padding).

## Objects (`apps/web/src/components/objects/`)
`TV`, `VCRPanel`, `Cassette` / `BlankLabel`, `Spine`, `RentalSlip`, `Stamp` / `StampBox`, `Receipt`, `MessageSlip`,
`SlideSwitch` / `ToggleSwitch`, `Candle` (**the only candle**), `LightPool`, `ShadowPuppet`, `CostumeAvatar`,
`Polaroid`, `StringLine`, `GameBox`, `Envelope`, `JCard`, `Poster`, `TicketStub`, `Odometer`, `Reel`, `Sticker`,
`Sleeve`, `Placeholder`. Gallery: `/dev/objects` (dev only). Real DOM text on scanned textures (`.paper`,
`.paper-card`, `.paper-kraft`, `.receipt`, `.ruled`). Photographed objects that haven't been captured yet are grey
`Placeholder`s, listed in `ASSETS.md`; never draw them.

Buttons: primary = the lantern VCR key (`.key .key-lantern`, `PrimaryButton`), secondary = `.key-ghost`
(`GhostButton`) or ink links; commits (Accept, I sent it, Vote) = `StampBox`; destructive = a confirm `Sheet`.
Icons: one sprite (`public/icons/sprite.svg`, Phosphor duotone + Pixelarticons, `<Icon name>`); no emoji as icons.

## Motion, sound, tiers
- `transform`, `opacity`, `clip-path` only; UI ≤ 250 ms (`--motion-ease-out`), screens 300–450 ms, hero moments per
  the brief §5. Hero timelines are pure tables in `lib/fx/timelines/h1…h7.ts` (+ Calm variants, UIP-05), played by
  `lib/fx/useTimeline.ts`. Every flash goes through `FlashLimiter` (≤ 3 per second, no red flashes).
- Tiers: `lib/tier.ts` (`high | mid | low | calm`, `<html data-tier>`, `tier-*:` variants). Static = 8 pre-baked
  frames (15 / 12 fps / still). The CRT pass is a raw WebGL2 shader, high tier only (`lib/fx/crt-gl.ts`).
- Sound: synth beds + recorded cues (`public/sound/`, ≤ 120 KB, after the first gesture, every cue captioned).
  Haptics: `lib/fx/haptics.ts` (Android only, own preference, off when muted).
- Calm (`html.calm`, also under reduced motion) is first-class: every hero ships its Calm version; the Calm
  switch is reachable on every route, including `/t`, `/r`, `/curse` and `/demo`.

## Never ship
The brief §8 list. Guard G9 (`node scripts/guards/ui-bans.mjs`, hook + `pnpm guards` + CI) catches bordered
rounded cards, retired fonts, emoji icons in JSX, DEMO badges and text under 12 px; the baseline is empty, so any
hit fails.

## Layout
Phone 360–767 (design 390×844, test 360×740) · tablet 768–1023 · laptop ≥ 1024 (`/demo` and `/spread` at 1280×800
and 1440×900). Primary actions in the bottom 40% on phones. No horizontal scroll at 360 px. Static OG cards and
icons: `pnpm og:static`; the tape footage: `scripts/make-tape.sh`; screenshots from a production build:
`bash scripts/ui/prod-up.sh && node scripts/ui/shots.mjs <prefix> <paths…>`.
