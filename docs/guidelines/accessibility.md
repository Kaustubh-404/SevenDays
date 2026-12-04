# Accessibility

Read this before touching any UI, captions, motion or canvas. Target: **WCAG 2.2 AA** (spec §17.9,
FR-A11Y-001…005). The spooky UI is the product, so it has to work for everyone.

## Contrast
- Body text ≥ 4.5:1; large text and UI glyphs ≥ 3:1. All text tokens pass on `--void`
  (`--bone` ~16:1, `--static` ~6:1, `--lantern` ~10:1, `--tracking` ~9:1).
- `--line` is decorative only (1.6:1): never the only boundary of an input or a state.
- `--candle-ghost` (~4.5:1) is never the only signal: candle state is always icon + label + value.
- Primary buttons are `--void` on `--lantern`. Re-check every new pairing with a contrast checker.

## Targets, zoom and layout
- Every tap target ≥ 44×44 px (`tap`, `min-h-11`); base styles enforce it on buttons and inputs.
  Checkbox/radio labels make the whole row the target.
- Support 200% text zoom with no loss of content: no fixed heights on text containers, captions wrap.
- No horizontal scroll at 360 px. Body text ≤ 68ch (`measure`).

## Focus and keyboard
- Visible focus: 2 px `--focus` outline + 2 px offset (global `:focus-visible`). Never remove it.
- Focus is never trapped except inside an open `Sheet` (Radix returns focus on close). Escape closes.
- Logical tab order on `/demo`; a "Skip to content" link (`.skip-link`) is the first focusable element.
- `TapePlayer` moves focus to the player region after INSERT TAPE so focus isn't lost.
- `CostumePicker` is a native radio group (arrow keys move, one tab stop). Toggles use `role="switch"`.
- Every game is playable by keyboard:
  - Coffin Drop: 1–7 or ←/→, then Enter
  - Trick or Treat: T / R, Enter to seal
  - Since We Last Spoke / Remember When: form fields, F to mark the fib
  - Tracking (S): A/D and ←/→, with a "no timer" practice mode

## Motion and flashing
- Never more than **3 flashes in any 1 s** (WCAG 2.3.1). `FlashLimiter` gates every glitch burst;
  property P-TAPE-a proves the budget for arbitrary event streams. No saturated-red flashes. The
  tracking band changes luminance by < 10%; the baked tape was checked frame-by-frame (`make-tape.sh`).
- **Calm tape** (`CalmToggle`, persisted) is on by default under `prefers-reduced-motion: reduce`.
  Under calm: no noise animation (static grain), no tracking band, no flicker or drift, crossfades
  replace rewinds, the tape becomes a static frame with soft caption fades, the lift is a crossfade.
- `<html class="calm">` comes from `CALM_INIT_SCRIPT` before first paint, so motion never starts
  and then stops. Without JS, the reduced-motion media query applies the same rules.
- The ghost landing (`/r`) has no static at all.

## Captions and sound
- Tape captions are DOM text over the video, uppercase Sixtyfour (the OSD face), in a polite live region. They are on by
  default with a Captions toggle (`aria-pressed`); screen readers get them even when hidden.
- Sound is off until the first tap and has a persistent mute (`SoundToggle`). Every cue has a caption
  string (`SOUND_CAPTIONS`, e.g. "[tape hiss]") for caption mode (`useCueCaption`).
- The summon bell is muted by default. No sound carries meaning on its own.

## Screen readers
- Canvas elements get an `aria-label` plus a non-canvas alternative: the Spread has a List view;
  Coffin Drop announces moves ("Your coffin landed in column 3, row 2").
- Candle state is text: `Candle` (and `CandleBadge`) read "Candle with Kavya: flickering, 62 of 100".
- `OsdBar` reads as a sentence ("Playing. Tape counter 14.") instead of glyphs.
- Decorative SVG (noise, scanlines, cassette, lantern without a label) is `aria-hidden`.
- Status messages use polite live regions (`OfflineBanner`, toasts, the handle availability check).
  Errors that replace content after an action use `ErrorState live`.

## Images and alt text
- Polaroids require alt text (the author's own description; `polaroids.alt`, ≤ 200 characters).
- Avatars: `alt="{handle}'s costume: {costume}"` (`AvatarCostume`); photos: "{handle}'s photo".
  Pass `alt=""` only when the visible name sits right next to the avatar.
- OG images never contain personal names.

## Language
- Set `lang="hi"` on Hindi fragments; Devanagari uses Anek Devanagari (handwriting: Kalam), line-height 1.6
  (automatic via `:lang(hi)`). Hinglish stays in Latin script with `lang="en"`.

## Forms
- Visible labels (never placeholder-only); hints tied with `aria-describedby`.
- Errors are announced and say how to fix the problem; nothing is colour-only.
- Time limits: game rooms last 7 days; no timed inputs except Tracking (S), which has a no-timer mode.

## Testing
- axe-core in Playwright on `/`, `/t`, `/curse`, `/r`, `/demo`, `/haunt`, `/g`, `/wall`: zero serious
  or critical violations (CI gate).
- Manual pass before launch: keyboard-only run of the curse flow and `/demo`; VoiceOver (iOS) and
  TalkBack (Android) on `/t` and `/r`; 200% zoom at 360 px; Calm tape on and off; sound muted.
- Property test: `pnpm vitest run --project props apps/web/src/components/tape` (P-TAPE-a).
