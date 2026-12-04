# Implementation Plan: `ai-opener-drafting`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/ai-opener-drafting.md]] §5.

- [x] 1. Module doc written
  - `docs/modules/ai-opener-drafting.md`; P-AI-a…c and P-PRIV-b named
  - _Requirements: FR-AI-001…009, FR-OPS-004_

- [x] 2. Draft request/response contracts and redaction
  - `packages/contracts/src/draft.ts`; `buildDraftPayload`, `restoreOpener` in `packages/privacy/src/redact.ts`
  - _Requirements: FR-AI-001, FR-AI-002, FR-AI-008_

- [x] 3. `/api/draft` with the SDK call, structured output and `stop_reason` handling
  - `apps/web/src/app/api/draft/route.ts`, `callOpenerModel` in `apps/web/src/lib/server/ai.ts`
  - _Requirements: FR-AI-003, FR-AI-004_

- [x] 4. Prompt v1 and the versioned file; deterministic validator
  - `packages/copy/src/prompt.ts` = `packages/copy/src/prompts/opener.v1.md`; `packages/copy/src/opener-validator.ts`
  - _Requirements: FR-AI-005_

- [x] 5. Template deck, 6 s timeout, refusal path, mock and off modes
  - `packages/copy/src/templates.ts`, `assembleOpeners`, `mockOpeners`; `DRAFT_MODE=live|mock|off`
  - _Requirements: FR-AI-006, FR-AI-009_

- [ ] 6. Rate limits and global daily cap; Console spend limit set and screenshotted
  - Open: per-player limits and the global cap are in /api/draft; the Console spend limit and its screenshot need the real API account
  - [x] 6.1 Per-player limits (8/h, 20/day; spec decision #3) and the global `DRAFT_DAILY_CAP` in `/api/draft`
    - Covered by `supabase/tests/draft-cap.int.test.ts`
    - _Requirements: FR-AI-007, FR-OPS-004_
  - [ ] 6.2 Console spend limit set on the API key and screenshotted
    - _Requirements: FR-OPS-004_

- [ ] 7. P-AI-a…c and P-PRIV-b green; p50 draft ≤ 6 s
  - Open: P-AI-a…c and P-PRIV-b are green; p50 ≤ 6 s has not been measured against the live API
  - [x] 7.1 Drafting is total
    - **Property P-AI-a** in `packages/copy/test/opener-assemble.prop.test.ts`
    - _Requirements: FR-AI-004, FR-AI-006_
  - [x] 7.2 Every shown opener passes the validator
    - **Property P-AI-b** in `packages/copy/test/templates.prop.test.ts`, `packages/copy/test/opener-validator.test.ts`
    - _Requirements: FR-AI-004, FR-AI-005_
  - [x] 7.3 Drafting limits hold
    - **Property P-AI-c** in `packages/copy/test/draft-limiter.prop.test.ts`
    - _Requirements: FR-AI-007_
  - [x] 7.4 Redaction round-trips
    - **Property P-PRIV-b** in `packages/privacy/test/redact.prop.test.ts`
    - _Requirements: FR-AI-002, FR-AI-008_
  - [ ] 7.5 p50 draft ≤ 6 s against the live API

- [ ] 8. `pnpm eval:prompt` run on the fixture outputs before each prompt version bump
  - Open: scripts/eval-prompt.ts exists, but no run is recorded (it needs the paid API key)
  - _Requirements: FR-AI-005_

- [ ] 9. E2E-26 green on a preview without the key (§18.5 item 5)
  - `e2e/ai-off.spec.ts`
  - Open: needs a preview deployment
  - _Requirements: FR-AI-006, FR-AI-009_
