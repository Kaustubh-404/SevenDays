---
inclusion: fileMatch
fileMatchPattern: ["apps/web/src/**", "packages/copy/**", "e2e/**"]
---

# UI world: "Tape & Lantern, the night the lights went out"

The look is set by #[[file:docs/design/ui-brief.md]]. Behaviour, data, privacy, routes, roles, accessible
names and `data-testid`s do not change. Work from `.kiro/specs/ui-overhaul/tasks.md`; the object rules are
#[[file:docs/design/object-kit-conventions.md]] and every shipped asset or placeholder is in `ASSETS.md`.

## Two worlds, one dial (brief §1)

`--temp` is curse state: `0` = cold curse world (CRT blue, static, VCR), `1` = warm kindness world (a
power-cut night lit by candles). `/t` and the tape are 0; `/curse` moves through twilight 0.15 → 0.5 and
flips to 1 at the lift; `/r`, `/haunt`, `/wall`, `/arcade`, `/summons`, `/u` are always 1; `/spread` is a cold
void with warm flames. Static, scanlines and glitch live only in the cold world. `/r` never has static.

## Containers are objects (brief §3)

Content sits on real objects from `apps/web/src/components/objects/` (`TV`, `VCRPanel`, `Cassette`, `Spine`,
`RentalSlip`, `Stamp`, `Receipt`, `MessageSlip`, `SlideSwitch`, `Candle`, `LightPool`, `ShadowPuppet`,
`CostumeAvatar`, `Polaroid`, `StringLine`, `GameBox`, `Envelope`, `JCard`, `Poster`, `TicketStub`,
`Odometer`, `Reel`, `Sticker`, `Sleeve`) or in a `LightPool` on the void. Objects carry real DOM text;
images are backgrounds and masks. `Candle` is the only candle. Commit actions are stamp boxes.
No AI imagery and no code-drawn imitations of real objects: until a capture lands, use a grey placeholder
cut to the final aspect ratio and list it in `ASSETS.md`.

## Tokens and type (brief §2)

- Colours only from `apps/web/src/styles/tokens.css` (cold, warm, paper and ink families; Tailwind's palette
  stays removed). Red is the REC dot and stamp ink only. Focus: `--focus-dark` / `--focus-paper`.
- Faces: Anek Latin / Anek Devanagari (body, UI, headings at wdth 87.5), Sixtyfour (VCR OSD only), DSEG7
  (clocks), Yatra One (one signage element per screen), Shantell Sans / Kalam (handwriting ≥ 20 px).
  Body 16/24 minimum; 12/16 is the floor for any text.
- Radii 2–3 px on paper, 6 px on VCR keys, no pills (except `SlideSwitch`). Contact shadows on physical
  objects only. Grain on flat voids only, never over photos.
- Motion: `transform`/`opacity`/`clip-path`; UI ≤ 250 ms, screens 300–450 ms, hero moments per §5. Every
  hero moment ships with its Calm version. The flash limiter wraps every burst. Device tiers per §4.

## Never ship (brief §8, guard G9 catches the first five)

1. 1 px bordered rounded cards (`border-line`, `rounded-card`) or cards in cards.
2. Inter, VT323, Special Elite, Caveat, Noto Sans Devanagari; display or handwriting faces as body text.
3. Emoji used as icons (use the Phosphor sprite or Pixelarticons for transport glyphs).
4. Per-element DEMO badges: one SCREENER COPY stamp plus the existing "DEMO GHOST · bot" text.
5. Text under 12 px (`text-[10px]`, `text-[11px]`).
6. A bare number with no word or object ("Lit 86"); countdowns on friendships.
7. Red or saturated flashes; glitch while reading or typing, or in the warm world (SWLS fib excepted).
8. Sound before a gesture or without a caption; static, VHS blue or curse words on `/r`.
9. Third-party logos or trade dress; gradient text, glassmorphism, glow halos, hard offset shadows,
   side-stripe borders, eyebrow labels; text that fades into darkness; any route over budget (§7).

`node scripts/guards/ui-bans.mjs` runs after every write (hook) and in `pnpm guards` / CI. Since the overhaul
landed (2026-12-04) the baseline `scripts/guards/ui-bans-baseline.json` is **empty**, so any hit fails; never grow
it. Escape a deliberate case with `ui-bans-ignore` plus a reason.

## Definition of done (brief §10)

- `pnpm typecheck && pnpm lint && pnpm test && pnpm test:props && pnpm guards` pass.
- `pnpm e2e:demo` passes on Pixel 7 and Desktop Chrome within 60 s.
- Screenshots from a production build at 390×844, 360×740 and 1280×800 in `docs/shots/latest/`
  (including `5-lift`), each one looked at and fixed.
- Calm checked on every hero moment; Lighthouse mobile Perf ≥ 85 and A11y ≥ 95 on `/t`, `/demo`, `/haunt`.
- Every new asset has an `ASSETS.md` row and a `docs/CREDITS.md` credit. Copy changes land in en,
  hinglish and hi. Look and timing changes that differ from the spec are logged in `docs/spec-decisions.md`.
