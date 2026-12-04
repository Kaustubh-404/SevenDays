# Module: `tape-and-countdown`

| Field | Value |
|---|---|
| Owner | B |
| Priority | P0 (FR-TAPE-012 is P2) |
| Depends on | 1 (`curse-chain-core`) |
| Branch | `mod/tape-and-countdown` |
| Code | `apps/web/src/components/tape/` (`TapePlayer`, `OsdBar`, `CaptionCard`, `NoiseCanvas`, `TrackingBand`), `apps/web/src/components/curse/` (`Countdown`, `ReminderButtons`), `apps/web/src/components/motion/LiftSequence.tsx`, `apps/web/src/app/t/[token]/page.tsx`, `apps/web/src/app/api/calendar/[nodeId].ics/`, `apps/web/public/tape/` |
| Spec | §5.2, §5.18, §6.4, §13.8, §17.2.2, §17.6–§17.9 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-TAPE-001 | Baked VHS video (MP4 + WebM, ≤ 15 s, ≤ 2.5 MB each), poster, muted autoplay preview | M | P0 |
| FR-TAPE-002 | INSERT TAPE restarts from 0 with sound unlocked inside the tap handler | M | P0 |
| FR-TAPE-003 | DOM overlay: tape counter (depth), "DAY 1 OF 7", "from {curserName}" from `#f=` | M | P0 |
| FR-TAPE-004 | Captions for all tape content, on by default, toggleable | M | P0 |
| FR-TAPE-005 | Reduced motion or **Calm tape**: static frame + soft fade, no flashing | M | P0 |
| FR-TAPE-006 | Never more than 3 flashes in any 1 s (WCAG 2.3.1) | M | P0 |
| FR-TAPE-007 | Skip the tape after 5 s | M | P0 |
| FR-TAPE-008 | Countdown on `/curse` and `/`, never red, never a skull | M | P0 |
| FR-TAPE-009 | Optional `.ics` reminders (days 1, 3, 6 at 19:00 local) and **Remind me on WhatsApp** | M | P0 |
| FR-TAPE-010 | In-app reminder copy on days 1, 3, 6 for an unlifted curse, once per day | S | P0 |
| FR-TAPE-011 | Forgiven screen: grey candle, "Nothing bad happens. Promise.", Rewind (if available), Start fresh | M | P0 |
| FR-TAPE-012 | Lazy WebGL/Pixi CRT pass with fallback to the baked video after 2 s | S | P2 |
| FR-A11Y-001 | WCAG 2.2 AA contrast for all text and UI glyphs | M | P0 |
| FR-A11Y-004 | Respect `prefers-reduced-motion` across the app | M | P0 |
| FR-A11Y-005 | Tap targets ≥ 44×44 px; 200% text zoom without loss | M | P0 |

## 2. Design summary

- `TapePlayer` plays `apps/web/public/tape/tape-720x1280.{mp4,webm}` with `tape-poster.jpg`; muted `autoplay playsinline loop` until INSERT TAPE, which resets `currentTime = 0`, unmutes and resumes the Web Audio context in the same handler.
- Overlay text is DOM (OSD in VT323): depth counter, day label and the fragment name read client-side only (FR-PRIV-004).
- Captions are a DOM live region (`CaptionCard`), strings from `packages/copy` (CP-TAPE-02…04).
- Flash limiter: `apps/web/src/components/tape/flashLimiter.ts`, a pure function over glitch events (P-TAPE-a); Calm tape persisted in `localStorage` via `CalmToggle`.
- Countdown = `deadline_at − (Date.now() + serverOffset)`; offset from the last API `Date` header (FR-CURSE-021); P-CORE-g guarantees it never jumps up except on rewind.
- `.ics`: `GET /api/calendar/[nodeId].ics` (§13.8): title "Seven Days — your tape", 3 alarms, URL `/curse`, no names; WhatsApp self-reminder via `apps/web/src/lib/share/` (CP-WA-02).
- Forgiven screen and second-lapse copy (CP-LAPSE-01…04) reuse the curse flow components.
- Pixi CRT pass (P2) behind the `pixi` flag in `NEXT_PUBLIC_FLAGS`, lazy-loaded, with a 2 s timeout fallback.
- Tokens and contrast: `apps/web/src/styles/tokens.css` (see `docs/guidelines/design-system.md` and `accessibility.md`).

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-TAPE-a | The flash limiter never allows more than 3 flashes in any 1 s window | `apps/web/src/components/tape/flash-limiter.prop.test.ts` |
| P-CORE-g | The remaining time shown never increases except by a rewind (shared with `curse-chain-core`) | `packages/chain-core/src/node.prop.test.ts`, `packages/chain-core/src/countdown.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-18 | Calm tape / reduced motion: no animated noise, captions present, lift uses a crossfade |
| E2E-17 | Forgiven screen after a lapse; Rewind once; second-lapse copy |
| E2E-22 | axe-core on key routes: zero serious or critical |

## 5. Tasks

- [ ] 0.6 Tokens, fonts, tape footage (15 s static + label, ffmpeg VHS pass); plays at 360 px — open: tokens, fonts and the 15 s tape (2.2 MB MP4/WebM) exist; no record of a 360 px playback check
- [ ] 1.7 Module doc reviewed — open: owner review not recorded
- [x] 1.7 `TapePlayer` + `OsdBar` + captions + INSERT TAPE audio unlock (FR-TAPE-001…004, FR-TAPE-007)
- [x] 1.7 Calm tape + reduced motion + flash limiter; P-TAPE-a green (FR-TAPE-005, FR-TAPE-006, FR-A11Y-004)
- [x] 1.7 Countdown and reminders (`.ics`, WhatsApp self-message) (FR-TAPE-008…010)
- [ ] 1.7 INSERT TAPE works on iPhone Safari (real device) — open: needs a real iPhone
- [x] Forgiven screen and Rewind copy (FR-TAPE-011)
- [ ] Contrast and tap-target pass on `/t`, `/curse`, `/` (FR-A11Y-001, FR-A11Y-005) — open: contrast is covered only by the E2E-22 axe run; no 44 px tap-target or 200% zoom pass is recorded
- [ ] 1.11 E2E-18 green on the preview — open: needs a preview deployment
- [x] (P2) Pixi CRT pass with fallback (FR-TAPE-012) (behind the `pixi` flag; verified in headless Chromium on a production build, not yet on a real phone GPU: spec-decisions #55)

## 6. Notes, decisions and `fix-<slug>` entries

- No imagery, names or footage from any film; footage is original or CC0 (§15.11).
- Sounds are synthesised with Web Audio; no third-party audio files.
