# Object kit conventions (for everyone building in `apps/web/src/components/objects/`)

Read with `docs/design/ui-brief.md` §2–§5 and `.kiro/steering/ui-world.md`. These are the rules the foundations
(P1) already put in place; follow them so the objects compose.

## What already exists (use it, don't re-create it)

| Thing | Where | Notes |
|---|---|---|
| Tokens | `styles/tokens.css` | Utilities: `bg-void`, `bg-surface`, `bg-surface-2`, `bg-cold-surface`, `text-bone`, `text-bone-dim`, `bg-paper`, `bg-paper-shade`, `bg-kraft`, `text-ink`, `text-ink-soft`, `text-stamp-red`, `text-stamp-blue`, `text-lantern`, `text-ember`, `text-wick`, `text-osd`, `text-phosphor` (replies only), `bg-rec` (REC dot only), `bg-placeholder-warm/-cold`. Legacy names (`bg-tape`, `text-static`, `border-line`, `text-tracking`) are transitional aliases: **don't use them in new code**. |
| Faces | `styles/fonts.ts` | `font-body` (Anek), `font-spine` (Anek condensed, uppercase, +0.04em), `font-osd` (Sixtyfour; SCAN follows `--curse-left`; **OSD only, never body**), `font-clock` (DSEG7; clocks/odometers), `font-sign` (Yatra One; **max one element per screen**), `font-hand` (Shantell Sans, ≥ 20 px, Kalam under `lang="hi"`). Sizes: `text-xs` 12 (floor) … `text-3xl` 40, `text-hand` 20/26, `text-display` 40/44, `text-display-lg` 56/60. Headings get Anek 700 at 87.5% width and `text-wrap: balance` from the base layer. |
| Paper surfaces | `styles/globals.css` | `.paper` (label paper), `.paper-card` (index card), `.paper-kraft` (boxes, sleeves), `.receipt` (thermal), `.ruled` (blue ruled lines), `.on-paper` (ink text + dark focus ring). Each has the scanned texture, 3 px radius and the contact shadow. |
| Light | `objects/LightPool.tsx`, `.light-pool` | Warm containers are light, not boxes. `intensity` 0–1. |
| Candle | `objects/Candle.tsx` | **The only candle.** `flame`, `band`, `name`, `size`, `showLabel`, `decorative`. |
| Placeholder | `objects/Placeholder.tsx` | Any photo/scan/film slot whose capture hasn't landed: `<Placeholder id="R1" ratio={16/9} />`. **Never draw the object instead.** |
| Stamp / StampBox | `objects/Stamp.tsx` | Commit actions are `StampBox` (a real `<button>`; its children are the accessible name). `Stamp` is an inked impression (press physics, thump, haptic; Calm = 150 ms fade). |
| SlideSwitch / ToggleSwitch | `objects/SlideSwitch.tsx` | The only pill shape. Real radio / checkbox inputs underneath. |
| VCR keys | `.key .key-lantern` / `.key .key-ghost`, or `PrimaryButton` / `GhostButton` | ≥ 48 px, 6 px radius. |
| Icons | `components/shared/Icon.tsx` | `<Icon name="lock" />`; names in `shared/icon-names.ts`. Transport: `tr-play`, `tr-ff`, `tr-rew`, `tr-next`, `tr-prev`, `tr-stop`, `tr-pause`. **No emoji as icons.** |
| Seeded tilt | `lib/fx/seed.ts` | `seedRotation(id, max=2)`; Polaroids use 3. Stable per id. |
| Tier | `lib/tier.ts` | `currentTier()` → `high | mid | low | calm`. Tailwind variants `tier-low:` etc., plus `calm:`, `cold:`, `warm:`, `hover-fine:`. |
| Sound / haptics | `lib/sound`, `lib/fx/haptics.ts` | `sound.play("stamp" | "paperSlide" | "tear" | "seal" | "matchStrike" | "powerOff" | "cassetteClunk" | "tapeEject" | "candy" | "creak" | "blowout" | "rewind" | "polaroidShutter" | "coffinDrop" | "liftChime" | …)`. `haptic(pattern)`. Nothing plays before a gesture; every cue already has a caption. |
| World | `components/shell/World.tsx`, `lib/world.ts` | AppChrome wraps every route; nest `<World temp={…} paint={false}>` to retint a region. |

## Rules for every object

1. **Real DOM text on a real texture.** Images are backgrounds and masks; never text baked into an image.
2. **No 1 px bordered rounded cards** (`border-line`, `rounded-card`), no cards in cards, no glassmorphism, no glow
   halos, no gradient text, no hard offset shadows, no side-stripe borders, no eyebrow labels above headings.
3. **No code-drawn imitations of physical objects.** CSS/SVG may draw *light*, *ruled lines*, *ink boxes*, *torn
   edges as a clip-path on real paper texture*, and *controls* (switches, keys). A cassette, TV, candle, reel,
   clothespin, coffin or costume silhouette is a capture → `Placeholder` until it lands.
4. **Text ≥ 12 px**, body ≥ 16 px on phones, handwriting ≥ 20 px. Contrast ≥ 4.5:1 (ink on paper, bone on void).
5. **Motion:** `transform`, `opacity`, `clip-path` only; UI ≤ 250 ms; never `scale(0)`; entrances
   `cubic-bezier(0.23,1,0.32,1)`; hover only via `hover-fine:`. Every animated object has a Calm branch (check
   `document.documentElement.classList.contains("calm")` in effects, or `calm:` classes).
6. **Props:** optional props are typed `prop?: T | undefined` (the repo uses `exactOptionalPropertyTypes`). Accept
   `className`. Keep objects presentational: no data fetching, no `lib/api`, no `lib/ghosts`. Copy comes in as props.
7. **Accessibility:** decorative media `aria-hidden`; objects that convey state have text or an accessible name;
   44 px targets; focus rings come from the base layer (`.on-paper` / `.paper*` switch the ring to dark ink).
8. **360 px:** no horizontal scroll. Objects shrink; nothing has a fixed width wider than 328 px on phones.
9. **Tests:** put pure logic (layout maths, formatting, state → look) in exported functions and test them in a
   `*.test.ts` / `*.prop.test.ts` next to the file. The unit environment is Node (no DOM rendering). The first line
   of every test file is `// Validates: FR-…[, UIP-…]` with IDs that exist in `docs/requirements.json` (FR-, P-,
   E2E-; `UIP-NN` IDs are ours and ignored by the trace guard).
10. **Guards:** `node scripts/guards/ui-bans.mjs` runs after every write; new hits fail.
