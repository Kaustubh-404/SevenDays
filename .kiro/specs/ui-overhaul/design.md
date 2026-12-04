# Design Document: `ui-overhaul`

## Overview

The overhaul re-skins every screen as one of two worlds on a single dial, `--temp`. The look comes from
#[[file:docs/design/ui-brief.md]]; the recipes, tier detection and gotchas come from the research playbook
(`research_notes/UI research (2026-12-03)/03_ui_craft_playbook.md`). This design fixes the architecture the phase
prompts build into, so that P2–P9 can work in parallel without stepping on each other.

What changes: `tokens.css`, `globals.css`, fonts, shared primitives, every screen's markup and classes, motion,
sound cues, OG images, icons and `public/` assets.

What does not change: routes, `/api/*`, `packages/contracts`, the reducers, `lib/api.ts`, `lib/ghosts`, Supabase,
the privacy layers, roles, accessible names and `data-testid`s. A task that needs to touch any of those is out of
scope and stops for review.

### Design decisions

| Decision | Chosen | Rejected, and why |
|---|---|---|
| World temperature | One CSS variable `--temp` on a page wrapper; tokens use `color-mix(in oklab, …)` | Two themes switched by class: no twilight, and H2 can't animate between them |
| Containers | Objects in `components/objects/` plus `LightPool` | Restyled cards: still cards (§8.1) |
| Image slots before captures land | Grey placeholder cut to the final ratio, labelled with the asset ID | Drawn stand-ins: banned (§0.1), and they'd ship by accident |
| Fonts | `next/font/local` with subset woff2 files under `apps/web/src/styles/fonts/` | `@font-face` in `globals.css` (today): no preload, no per-route split |
| Icons | One SVG sprite of about 20 Phosphor duotone icons and the Pixelarticons transport glyphs, through `<Icon name>` | `lucide-react` (removed from screens) and `@phosphor-icons/react` (1 MB) |
| CRT pass | Raw WebGL2 shader (about 4 KB), high tier only | Pixi + pixi-filters (about 178 KB gz) |
| Route transitions | React 19.3 `<ViewTransition>` + `<Link transitionTypes>`, wrappers in `page.tsx` | `AnimatePresence` across App Router routes |
| Hero timing | Pure timeline tables in `lib/fx/timelines.ts`, played by Motion `useAnimate` / WAAPI | Timings spread across components: untestable, and Calm versions drift |
| Ban detection | `scripts/guards/ui-bans.mjs` (G9), a ratchet against a checked-in baseline | A hard fail today: 522 existing hits would block every phase until P10 |

## Architecture

```
apps/web/src/
  styles/tokens.css            §2.1 palette, --temp mixing, type/space/radius/depth/motion tokens
  styles/globals.css           @theme inline mapping, calm + tier variants, browser surfaces, grain, scanlines
  styles/fonts.ts              next/font/local declarations (CSS variables --font-anek, --font-osd, …)
  styles/fonts/*.woff2         subset fonts (P1)
  lib/world.ts                 pure: worldFor(route, curseStep) → { temp, world: "cold"|"twilight"|"warm" }
  lib/tier.ts                  client: resolveTier(), governor; persisted as sd.fxTier
  lib/fx/timelines.ts          pure: H1–H7 timeline tables + Calm variants
  lib/fx/haptics.ts            navigator.vibrate wrapper (pref, mute, first-gesture gate)
  lib/fx/seed.ts               pure: stable per-object rotation, BNCE, flicker phase from an id hash
  lib/fx/crt-gl.ts             WebGL2 CRT pass (high tier), replaces components/tape/crt/engine.ts
  lib/sound/cues.ts            + sample cues (insert, stamp, match, …) with captions
  components/shell/World.tsx   sets --temp / data-world on the page wrapper; animates it for H2
  components/shared/Icon.tsx   <svg><use href="/icons/sprite.svg#name"/></svg>
  components/objects/*.tsx     the object kit (brief §3)
  features/**                  screens re-composed from objects; behaviour untouched
public/
  calm-init.js                 + copies sd.fxTier onto <html data-tier> before first paint
  icons/sprite.svg, fx/*, tape/*, room/*, paper/*, sound/*   processed assets (P3)
scripts/assets/                processing scripts (fonts, sprites, grading, audio) run by hand in P1/P3
scripts/guards/ui-bans.mjs     G9 + ui-bans-baseline.json
ASSETS.md, docs/CREDITS.md     one row per shipped asset
```

### The two worlds

`tokens.css` defines the cold and warm families, then:

```css
:root { --temp: 0; }
[data-world] {
  --void: color-mix(in oklab, var(--cold-void), var(--warm-void) calc(var(--temp) * 100%));
  --surface: color-mix(in oklab, var(--cold-surface), var(--warm-surface) calc(var(--temp) * 100%));
}
@property --temp { syntax: "<number>"; inherits: true; initial-value: 0; }
```

`@property` lets H2 transition `--temp` itself. `lib/world.ts` owns the route table (requirement UI-WORLD-02/03);
each `page.tsx` wraps its screen in `<World temp={…}>`, and `/curse` passes the step. Cold-only layers (static,
scanlines, tracking) render only when `world === "cold" | "twilight"`, with opacity from `staticLevel(step,
typedChars)`; `/r` never mounts them.

### Device tiers

`lib/tier.ts` follows playbook §2.1 (Calm → Save-Data and static hints → WebGL2 probe → frame-time probe →
battery), runs after LCP, persists to `localStorage["sd.fxTier"]`, and sets `<html data-tier>`. `calm-init.js` copies
the cached tier before first paint; a first visit renders as `mid` with no continuous animation until the probe
finishes. A runtime governor (EMA of frame deltas > 1.5× target for 2 s) demotes one tier for the session and never
promotes. Tailwind variants `tier-high:`, `tier-mid:`, `tier-low:` sit next to the existing `calm:`.

### Hero moments

Each hero moment is a pure timeline table (`{ at, dur, target, effect, sound?, haptic? }[]`) plus a Calm table in
`lib/fx/timelines.ts`. A small player (`useTimeline`) runs it with Motion `useAnimate`, fires sounds and haptics
through `lib/sound` and `lib/fx/haptics`, and routes every flash-like step through the existing `FlashLimiter`
(`components/tape/flash-limiter.ts`). Components never hard-code hero timings. This keeps the brief's numbers in one
reviewable place and makes them property-testable (UIP-05).

### Sound

`lib/sound` keeps its synths (hiss, heartbeat, ticks, chime layer) and gains sample cues decoded from
`public/sound/*.opus` (AAC fallback) after the first gesture. Every cue has a caption string in the feature's
`strings.ts` (en, hinglish, hi), shown by the existing caption mechanism. Total ≤ 120 KB.

### Privacy

Nothing in this design adds a request, a field, a header, a URL parameter or a Realtime frame. Objects that show a
ghost name or pass label (the cassette label, the blank tapes) receive it as a prop from components that already read
`lib/ghosts`; the name is never put into an OG image, a URL, `document.title`, a `data-*` attribute or a CSS custom
property. The `Receipt` is built from the outgoing draft request object (already redacted), never from the ghost
store, so it can't show the name (UIP-08). E2E-04 (the canary) stays the proof.

## Components and Interfaces

All objects take `className`, render semantic HTML with real text, and accept `calm` from context (not props). Image
slots take an `asset` id and fall back to `<Placeholder id ratio world>`.

| Object | Key props | Notes |
|---|---|---|
| `TV` | `children`, `powered`, `onPowerOff?` | Bezel mask, glare, static canvas slot; exposes `powerOff()` for H2 |
| `VCRPanel` | `clock?: {d,h,m}`, `copies: 0–3`, `rec?: boolean`, `children` (switches) | DSEG7 clock, copy LEDs, REC dot |
| `Cassette` | `label: ReactNode`, `state: "out"|"half"|"in"`, `struck?: boolean` | Live label in handwriting; H1 insert, H2 strike-through |
| `Spine` | `title`, `sticker?`, `children` (candle slot) | Haunt rows, shelf, empty "Reserved for ______" |
| `RentalSlip` | `title`, `children`, `stamps?: StampBox[]` | Rules, "did you send it?", end card |
| `Stamp` / `StampBox` | `text`, `ink: "red"|"blue"`, `onCommit` | StampBox is a real `<button>`; press physics 1.08 → 1, 120 ms |
| `Receipt` | `lines: {k, v}[]`, `header?`, `raw?: ReactNode` | Replaces the payload viewer; keeps `data-testid="payload-preview"` |
| `MessageSlip` | `text`, `selected`, `onSelect` | `{friend}` drawn as a ruled blank; keeps `data-testid="draft-card"` |
| `SlideSwitch` | `options`, `value`, `onChange`, `label` | Radio group over real inputs; arrow keys; no pill except here |
| `Candle` | `flame: 0–100`, `band`, `label`, `size` | The only candle; sprite + WAAPI flicker; sr text per FR-CANDLE-008 |
| `LightPool` | `intensity: 0–1`, `world` | Radial gradient sized by intensity |
| `ShadowPuppet` / `CostumeAvatar` | `costume: CostumeId`, `flame?` | S4 silhouettes; IDs from `@sd/contracts` unchanged |
| `Polaroid` / `StringLine` | `src`, `alt`, `caption`, `date`, `seed` | ±3° from `seed`; no grain over the photo |
| `GameBox`, `Envelope`, `JCard`, `Poster`, `TicketStub`, `Sleeve` | content slots | Paper and kraft textures |
| `Odometer` | `value: number`, `label` | DSEG7; one number format (`formatCount`) |
| `Reel` | canvas host | The Spread's projection; see `features/spread/render.ts` |
| `Sticker` | `text`, `kind` | NEW RELEASE, REWOUND, SCREENER COPY, needs you, LIVE-ISH, OFFLINE DRAFTS |

Buttons: `components/shared/Button.tsx` keeps its exports (`PrimaryButton`, `GhostButton`) and re-skins them as VCR
keys (cold and warm). `Chip` is retired once its call sites move to `SlideSwitch`, `Sticker` or `MessageSlip`.
`DemoBadge` is replaced by one `Sticker kind="screener"` per demo object; "DEMO GHOST · bot" stays as text next to
Kavya's name, word for word.

## Data Models

No server data changes. Client-only additions:

| Key | Where | Values |
|---|---|---|
| `sd.fxTier` | `localStorage` | `high | mid | low` (Calm is not cached; it comes from `lib/prefs`) |
| `sd.haptics` | `localStorage` via `lib/prefs` | `on | off` (default on where supported, off when muted) |
| `data-tier`, `data-world` | `<html>`, page wrapper | as above |

Asset inventory: `ASSETS.md` at the repo root, one row per shipped file (ID, path, source, author, licence, model
release, notes), and placeholders still waiting for a capture.

## Correctness Properties

These use `UIP-NN` IDs: G7 treats any `P-<AREA>-<letter>` it doesn't find in `docs/requirements.json` as an error, so
the overhaul's properties stay outside that namespace. Each runs in the `props` Vitest project.

### Property UIP-01: World temperature follows the route table
*For any* route and curse step, `worldFor(route, step).temp` is in [0, 1], equals the brief §1 table, is exactly 1 for
`/r/*` and every Haunt route, and is exactly 0 for `/t/*`.
**Validates: UI-WORLD-02, UI-WORLD-03** · `apps/web/src/lib/world.prop.test.ts`

### Property UIP-02: Text never fades into darkness
*For any* `--temp` in [0, 1], `--bone` and `--bone-dim` on the mixed void, and `--ink` and `--ink-soft` on `--paper`
and `--paper-shade`, have a WCAG contrast ratio ≥ 4.5:1 (computed by the same oklab mix the CSS uses).
**Validates: UI-CORE-04, UI-A11Y-01, FR-A11Y-001** · `apps/web/src/styles/contrast.prop.test.ts`

### Property UIP-03: Tier resolution is safe and never promotes
*For any* combination of Calm, Save-Data, effective type, device memory, core count, iOS, WebGL2 availability, frame
percentiles and battery, `resolveTier` returns `calm` whenever Calm is on, `low` under Save-Data, never `high` without
WebGL2, and the governor's tier sequence within a session is non-increasing.
**Validates: UI-MOT-03, UI-MOT-04** · `apps/web/src/lib/tier.prop.test.ts`

### Property UIP-04: The candle shows its band, and its number only to screen readers
*For any* flame in [0, 100], `Candle`'s band equals `candleState(flame)` from `@sd/haunt-core`, its height is
`flame / 100`, its accessible name contains the band word and the rounded value, and its visible text contains no
digits.
**Validates: UI-OBJ-02, UI-SCR-04, FR-CANDLE-008** · `apps/web/src/components/objects/candle.prop.test.ts`

### Property UIP-05: Hero timelines match the brief and respect the flash budget
*For any* hero timeline H1–H7 and either variant (full, Calm), steps are sorted by start time, every step ends by the
timeline's stated total (H2 = 2400 ms), every full timeline has a Calm variant, Calm variants contain no scale or
translate steps, and the flash-like steps of any window of 1 s pass `FlashLimiter` (≤ 3).
**Validates: UI-CORE-05, UI-H1-02, UI-H2-01, UI-H2-02, FR-TAPE-006** · `apps/web/src/lib/fx/timelines.prop.test.ts`

### Property UIP-06: Seeded variation is bounded and stable
*For any* id string, `seed.rotation(id)` is in [−2°, 2°] (Polaroids: [−3°, 3°]), `seed.bounce(id)` is in [20, 80],
and both return the same value on every call.
**Validates: UI-TOK-07, UI-SCR-08** · `apps/web/src/lib/fx/seed.prop.test.ts`

### Property UIP-07: One number format
*For any* non-negative integer, `formatCount` output has no leading zeros, uses the viewer locale's grouping, and is
what every `Odometer` and the Spread stats rail render.
**Validates: UI-H7-06** · `apps/web/src/features/spread/format.prop.test.ts`

### Property UIP-08: The receipt can't show the ghost
*For any* ghost name from the fixture arbitraries (including "Zq Canary Ghostname" and Devanagari names) and any
draft request built by the existing redaction, the `Receipt` lines are derived from the request alone, the name slot
is always the blank, and no line contains the name or any 3+ letter token of it.
**Validates: UI-SCR-03, UI-CORE-06, FR-PRIV-002, FR-AI-002** · `apps/web/src/components/objects/receipt.prop.test.ts`

### Property UIP-09: Static only thins with kindness
*For any* curse step and typed-character count, `staticLevel(step, chars)` is in [0, 1], non-increasing in both
arguments, 0 under Calm, and 0 for every warm route.
**Validates: UI-WORLD-03, UI-WORLD-04** · `apps/web/src/lib/world.prop.test.ts`

### Property UIP-10: SlideSwitch always holds a valid option
*For any* option list of length 2–3 and any sequence of arrow, Home, End and click events, the switch value is always
one of the options, and arrow keys move exactly one position (wrapping like a radio group).
**Validates: UI-OBJ-04** · `apps/web/src/components/objects/slide-switch.prop.test.ts`

## Error Handling

- **Missing asset:** objects render the grey placeholder with the asset ID (dev) or without it (production); they
  never throw. The `/dev/objects` gallery lists missing IDs.
- **Font load failure:** each `next/font/local` declaration has a system fallback with `size-adjust` tuned to keep
  layout stable.
- **WebGL2 failure or slow start:** the CRT pass falls back to the baked video within 2 s (FR-TAPE-012), and the tier
  drops to `mid`.
- **Audio decode failure:** the cue is skipped silently; its caption still shows.
- **View transitions unsupported:** navigation happens without animation.
- **Error states:** every state in UI-SCR-13 keeps the existing recovery action and says what went wrong.

## Testing Strategy

| Layer | What | Where |
|---|---|---|
| Properties | UIP-01…10 | `*.prop.test.ts` next to the code (`pnpm test:props`) |
| Unit | Each object's Calm branch, `Stamp`/`SlideSwitch` keyboard use, `Icon` names exist in the sprite, `formatCount` | `*.test.ts` (`pnpm test`) |
| Guards | G9 ui-bans ratchet → `--strict` at P10; G1 privacy; G2 copy (new strings); G6 OG snapshots | `pnpm guards` |
| E2E | All existing specs stay green; `demo.spec.ts` gains the `5-lift` shot; `a11y.spec.ts` (E2E-22) covers new screens | `pnpm e2e`, `pnpm e2e:demo` |
| Visual | Production-build screenshots at 390×844, 360×740, 1280×800 in `docs/shots/latest/`, reviewed by eye | per phase |
| Performance | Lighthouse mobile on `/t`, `/demo`, `/haunt`; bundle and asset sizes vs §7 | P10 (spot checks per phase) |

### Tests that must change deliberately

These assert things the brief changes. Each change lands in the same phase as the UI change, with a
`docs/spec-decisions.md` row, and keeps the original intent:

| Test | Today | After | Phase |
|---|---|---|---|
| `e2e/tape.spec.ts` FR-TAPE-007 | Skip appears only after 5 s | SKIP ▶▶ visible from the start and ends the tape | P4 |
| `e2e/demo.spec.ts` E2E-02/03 | Cold open auto-advances at 5 s; `cold` budget 6 s | Moves on when captions end or on SKIP; budget re-derived so the total stays ≤ 60 s | P4, P7 |
| `e2e/demo.spec.ts` E2E-02/03 | `demo-checklist` visible | One progress system (the sleeve chapter list) | P7 |
| `e2e/demo.spec.ts` FR-DEMO-003 | "DEMO" text in the header on every beat and on each Haunt card | One SCREENER COPY stamp per demo object; every Kavya label still carries "DEMO GHOST · bot" | P6, P7 |
| `e2e/demo.spec.ts`, `e2e/ai-off.spec.ts` FR-DEMO-006 | `cached-badge` reads "cached example" | Same test ID, reads "OFFLINE DRAFTS" | P5 |
| `e2e/calm.spec.ts` E2E-18 | "Curse lifted." text, cross-fade wrappers in the lift | Same assertions against the H2 Calm version | P5 |
| `lib/server/og.prop.test.ts`, G6 snapshots | PNG fallbacks and current art | JPEG ≤ 200 KB and the new art; snapshots regenerated on purpose | P4, P6, P9 |

### Spec decisions to log (task 1.1)

Typography; lift 1.8 → 2.4 s; Polaroid develop 1.2 → 3 s; one filmed candle; paper-cut avatars (costume IDs
unchanged); DEMO badges → SCREENER COPY (FR-DEMO-003); "cached example" → "OFFLINE DRAFTS" (FR-DEMO-006); `/demo`
auto-advance removed and one progress system (FR-DEMO-001); SKIP always visible (FR-TAPE-007); the Pixi CRT pass →
raw WebGL2 (FR-TAPE-012, decision #55).
