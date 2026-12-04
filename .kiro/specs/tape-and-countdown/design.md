# Design Document: `tape-and-countdown`

## Overview

The tape is a baked video, not a live effect: one 15-second MP4/WebM with a poster, played by `TapePlayer`.
Everything that changes per person (tape counter, day, the curser's first name from `#f=`) and every caption
is DOM over the video, so it stays readable, translatable and private. Every glitch burst passes a pure flash
limiter. Calm tape and `prefers-reduced-motion` swap motion for a static frame and soft fades. The countdown is
computed from server time and shown in lantern colour, never red. A lapse lands on the forgiven screen.

Steering that applies: #[[file:.kiro/steering/ui-and-accessibility.md]] (contrast, tap targets, reduced
motion), #[[file:.kiro/steering/voice-and-copy.md]] (no doom, no film references),
#[[file:.kiro/steering/privacy.md]] (`#f=` is read on the client only).

## Architecture

Countdown from server time (FR-CURSE-021):

```mermaid
flowchart LR
  R["any /api/* response"] -->|Date header| N["noteServerDate<br/>lib/clock.ts"]
  N --> S["serverNow = Date.now() + offset"]
  S --> U["useServerNow<br/>30 s step"]
  D["node.deadlineAt"] --> C["Countdown (VcrStep)<br/>countdownParts(deadline − now)"]
  U --> C
```

The tape player has three phases, `preview` (muted loop) → `playing` (after INSERT TAPE) → `ended`. Skip
appears after 5 s of playback. The optional CRT pass runs only in `playing`, only with the `pixi` flag, and
never under Calm tape or reduced motion.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `TapePlayer` | `apps/web/src/components/tape/TapePlayer.tsx` | Video, INSERT TAPE audio unlock, DOM overlays, captions toggle (on by default), Skip after 5 s, Calm handling |
| `OsdBar`, `formatCounter` | `apps/web/src/components/tape/OsdBar.tsx` | OSD text in VT323: tape counter and day label |
| `CaptionCard` | `apps/web/src/components/tape/CaptionCard.tsx` | Captions in a live region; strings CP-TAPE-02…04 from `packages/copy` |
| `NoiseCanvas`, `TrackingBand`, `Scanlines` | `apps/web/src/components/tape/` | VHS noise and tracking effects (off under Calm) |
| `FlashLimiter`, `admitFlashes`, `maxInAnyWindow`, `FLASH_BUDGET` | `apps/web/src/components/tape/flash-limiter.ts` | Pure limiter: at most 3 flashes in any 1,000 ms |
| `CrtPass` | `apps/web/src/components/tape/CrtPass.tsx` | Lazy Pixi CRT pass over the playing video (spec decision #55) |
| `CRT_BUDGET_MS`, `crtEligible`, `startWithin` | `apps/web/src/components/tape/crt/budget.ts` | 2 s budget and eligibility; falls back to the baked video |
| `LiftSequence` | `apps/web/src/components/tape/LiftSequence.tsx` | The lift; a crossfade under Calm (E2E-18) |
| `CalmToggle` | `apps/web/src/components/shared/CalmToggle.tsx` | Calm tape switch |
| Preferences | `apps/web/src/lib/prefs.ts`, `apps/web/src/lib/use-prefs.ts` | `sd.pref.calm`, `sd.pref.tape-captions` in `localStorage`; never leave the device |
| `TapeLanding` | `apps/web/src/features/curse/TapeLanding.tsx` | `/t/[token]` body (`apps/web/src/app/t/[token]/page.tsx`); reads `#f=` with `readFragment("f")` |
| `Countdown`, `ReminderLine`, `Reminders` | `apps/web/src/features/curse/VcrStep.tsx` | Countdown (CP-CURSE-18), the day 1/3/6 line once per day, `.ics` and WhatsApp self-reminder (CP-WA-02) |
| `noteServerDate`, `serverNow` | `apps/web/src/lib/clock.ts` | Server offset from the last API `Date` header |
| `useServerNow` | `apps/web/src/features/curse/ui.tsx` | Server-corrected "now" for the countdown |
| `remainingMs`, `stepCountdown`, `countdownParts`, `reminderSchedule`, `currentReminderDay` | `packages/chain-core/src/countdown.ts` | Countdown maths and reminder times |
| `buildCurseIcs`, `CURSE_ICS_TITLE` | `packages/chain-core/src/ics.ts` | "Seven Days — your tape", 3 alarms, URL `/curse`, no names |
| Calendar route | `apps/web/src/app/api/calendar/[file]/route.ts` | `GET /api/calendar/<nodeId>.ics` for the caller's own node; 10/h per player |
| `ForgivenScreen` | `apps/web/src/features/curse/EndScreens.tsx` | Grey candle, CP-LAPSE-01…04, Rewind once, Start fresh |
| Media | `apps/web/public/tape/` | `tape-720x1280.mp4`, `tape-720x1280.webm`, `tape-poster.jpg`, `tape-loop-3s.mp4` |
| Tokens | `apps/web/src/styles/tokens.css` | Colour and type tokens (see `docs/guidelines/design-system.md`, `docs/guidelines/accessibility.md`) |

`/` sends a player with an active curse to `/curse` (`apps/web/src/features/curse/HomeScreen.tsx`), where the
countdown is shown.

## Data Models

This module adds no tables. It reads:

- `nodes.deadline_at` and `nodes.rewinds_used` (through the curse API and the calendar route).
- `profiles.tz`, else `players.tz`, for reminder times (`safeTimeZone`); alarms on days 1, 3 and 6 at 19:00
  local (`REMINDER_DAYS`, `REMINDER_HOUR_LOCAL` in `packages/contracts/src/constants.ts`).

Device-only: `sd.pref.calm` (`on`/`off`; absent follows `prefers-reduced-motion`), `sd.pref.tape-captions`
and `sd.curse.reminderSeen` (the day-line "seen" flag) in `localStorage`. The `.ics` file carries no names.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier).*

### Property P-TAPE-a: At most 3 flashes a second
*For any* random stream of glitch events, the flash limiter never lets more than 3 flashes occur in any 1 s
window.
**Validates: FR-TAPE-006** · `apps/web/src/components/tape/flash-limiter.prop.test.ts`

### Property P-CORE-g: The countdown never runs backwards
*For any* clock sequence with skew and jumps, `deadline_at` never moves backwards except by a successful
rewind, and the remaining time shown never increases otherwise. Shared with `curse-chain-core`.
**Validates: FR-CURSE-021, FR-TAPE-008** · `packages/chain-core/src/node.prop.test.ts`,
`packages/chain-core/src/countdown.test.ts`

## Error Handling

- **Video fails, offline or Calm**: the player times captions from a 15 s clock (`durationMs`) instead of the
  video.
- **CRT pass**: no WebGL, a failed import, context loss, any error, a median frame cost over 12 ms across the
  first 24 frames, or nothing drawn within 2 s → Pixi is torn down and the baked video keeps playing; no retry
  in that player (spec decision #55).
- **Calendar**: an unknown or foreign node id returns `404 not_found`; the VCR shows its "calendar failed"
  line.
- **Rewind refused** (`illegal_transition`): the forgiven screen shows its blocked-rewind line; a second lapse
  shows "Tape returned. Be kind, rewind." (CP-LAPSE-04).

No imagery, names or footage from any film; footage is original or CC0 (§15.11). Sounds are synthesised with
Web Audio. "died" is allowed in CP-TAPE-06 only (spec decision #34); the ≤ 32-character rule applies to OSD
strings, not caption cards (spec decision #35).

## Testing Strategy

- **Properties**: P-TAPE-a (flash limiter); P-CORE-g (`node.prop.test.ts`, `countdown.test.ts`).
- **Unit**: `apps/web/src/components/tape/media.test.ts` (FR-TAPE-001), `apps/web/src/components/tape/crt/budget.test.ts`
  (FR-TAPE-012), `apps/web/src/lib/calm-init.test.ts` (FR-TAPE-005, FR-A11Y-004),
  `packages/chain-core/src/ics.test.ts` (FR-TAPE-009).
- **E2E**: `e2e/tape.spec.ts` (FR-TAPE-001…004, 007, 010); E2E-18 Calm tape / reduced motion
  (`e2e/calm.spec.ts`); E2E-17 forgiven screen, one Rewind, second-lapse copy (`e2e/lapse.spec.ts`); E2E-22
  axe-core on key routes, zero serious or critical (`e2e/a11y.spec.ts`).
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
