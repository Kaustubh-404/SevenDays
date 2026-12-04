# Implementation Plan: `tape-and-countdown`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/tape-and-countdown.md]] §5.

- [ ] 1. Tokens, fonts and tape footage
  - 15 s static + label, ffmpeg VHS pass; plays at 360 px
  - `apps/web/src/styles/tokens.css`, `apps/web/public/tape/`
  - Open: tokens, fonts and the 15 s tape (2.2 MB MP4/WebM) exist; no record of a 360 px playback check
  - _Requirements: FR-TAPE-001_

- [ ] 2. Module doc reviewed
  - Open: owner review not recorded

- [x] 3. Tape player
  - `TapePlayer` + `OsdBar` + `CaptionCard` captions + INSERT TAPE audio unlock (`apps/web/src/components/tape/`)
  - Covered by `apps/web/src/components/tape/media.test.ts` and `e2e/tape.spec.ts`
  - _Requirements: FR-TAPE-001, FR-TAPE-002, FR-TAPE-003, FR-TAPE-004, FR-TAPE-007_

- [x] 4. Calm tape, reduced motion and the flash limiter
  - [x] 4.1 Calm tape (`CalmToggle`, `sd.pref.calm`) and `prefers-reduced-motion`
    - _Requirements: FR-TAPE-005, FR-A11Y-004_
  - [x] 4.2 Flash limiter in `apps/web/src/components/tape/flash-limiter.ts`
    - **Property P-TAPE-a** in `apps/web/src/components/tape/flash-limiter.prop.test.ts`
    - _Requirements: FR-TAPE-006_

- [x] 5. Countdown and reminders
  - [x] 5.1 Countdown from server time on the VCR screen
    - **Property P-CORE-g** in `packages/chain-core/src/node.prop.test.ts`, `packages/chain-core/src/countdown.test.ts`
    - _Requirements: FR-TAPE-008_
  - [x] 5.2 `.ics` (`GET /api/calendar/<nodeId>.ics`) and the WhatsApp self-message (CP-WA-02)
    - _Requirements: FR-TAPE-009_
  - [x] 5.3 In-app reminder line on days 1, 3 and 6, once per day
    - _Requirements: FR-TAPE-010_

- [ ] 6. INSERT TAPE works on iPhone Safari (real device)
  - Open: needs a real iPhone
  - _Requirements: FR-TAPE-002_

- [x] 7. Forgiven screen and Rewind copy
  - `ForgivenScreen` in `apps/web/src/features/curse/EndScreens.tsx`, CP-LAPSE-01…04
  - _Requirements: FR-TAPE-011_

- [ ] 8. Contrast and tap-target pass on `/t`, `/curse`, `/`
  - Open: contrast is covered only by the E2E-22 axe run; no 44 px tap-target or 200% zoom pass is recorded
  - _Requirements: FR-A11Y-001, FR-A11Y-005_

- [ ] 9. E2E-18 green on the preview
  - `e2e/calm.spec.ts`
  - Open: needs a preview deployment
  - _Requirements: FR-TAPE-005, FR-A11Y-004_

- [x] 10. (P2) Pixi CRT pass with fallback
  - `CrtPass` and `apps/web/src/components/tape/crt/budget.ts`, behind the `pixi` flag
  - Verified in headless Chromium on a production build, not yet on a real phone GPU (spec decision #55)
  - _Requirements: FR-TAPE-012_
