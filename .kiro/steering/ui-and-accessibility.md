---
inclusion: fileMatch
fileMatchPattern: ["apps/web/src/components/**", "apps/web/src/features/**/*.tsx", "apps/web/src/app/**/*.tsx", "apps/web/src/styles/**"]
---

# UI: "Tape & Lantern" design system and accessibility

## Design system

- Dark-first, phone-first. Laptop layouts exist for `/demo`, `/spread` and first-time laptop visitors.
- The look follows `ui-world.md` and `docs/design/ui-brief.md` (two worlds on `--temp`, the object kit, the
  Anek / Sixtyfour / DSEG7 / Yatra One / Shantell Sans / Kalam faces). Colours come only from
  `apps/web/src/styles/tokens.css`; Tailwind's default palette is removed.
- Every spooky effect carries a mechanic. Respect **Calm tape** and `prefers-reduced-motion`: every hero moment has
  its Calm version, no flashes, no CRT pass, no continuous motion.

## Accessibility (WCAG 2.2 AA, FR-A11Y-001…005)

- Text ≥ 4.5:1 on every texture and at every `--temp` (property UIP-02); handwriting ≥ 20 px; 12 px is the floor.
- State is never colour alone: the candle's flame height and light carry the band, the band word or the
  accessible name ("Candle with Meera: flickering, 62 of 100") carries the value; game pieces differ by finish and
  emboss. No visible bare numbers on friendships.
- Tap targets ≥ 44×44 px. 200% text zoom with no loss. No horizontal scroll at 360 px.
- Visible focus: 2 px `--focus-dark` (on dark) or `--focus-paper` (on paper and lantern keys) at 2 px offset.
  Focus is trapped only inside an open `Sheet`; Escape closes.
- Every game is playable by keyboard. Captions are on by default; sound is off until a tap; every cue is
  captioned. The Calm switch is reachable on every route. No auto-advance without a visible, pausable countdown.
- E2E-22 runs axe-core on key routes: zero serious or critical violations.

Full guidelines: #[[file:docs/guidelines/design-system.md]] #[[file:docs/guidelines/accessibility.md]]
