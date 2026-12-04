# Implementation Plan: `safety-consent`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/safety-consent.md]] §5.

- [x] 1. 18+ gate on claim, root and Haunt claim
  - `ageOk` required by `POST /api/curse/claim`, `POST /api/curse/root`, `POST /api/haunt/claim`; `AgeCheckbox` in the UI
  - Covered by `supabase/tests/age-gate.int.test.ts`
  - _Requirements: FR-SAFE-001_

- [x] 2. Ghost-safety line and required checkbox
  - CP-SAFE-02 on the ghost step (`apps/web/src/features/curse/GhostStep.tsx`); the tick stays on the device
  - _Requirements: FR-SAFE-002_

- [x] 3. Rate limiter
  - [x] 3.1 `rate_limit_hit` RPC and `enforceLimits` with salted-hash keys and `429` + `Retry-After`
    - _Requirements: FR-SAFE-007_
  - [x] 3.2 Per-route limits from §15.6 in each route's `limits` option
    - **Property P-LINK-d** in `supabase/tests/claimLimits.int.test.ts`
    - _Requirements: FR-SAFE-007_

- [x] 4. Break and report entry points on the curse and ghost screens
  - Break the chain itself (FR-CURSE-018) is wired in `curse-chain-core`

- [x] 5. `POST /api/ghost-link/report` and the 30-day ghost-link lock
  - Report by public token (spec decision #10); `canCreateGhostLink` returns `ghost_links_disabled`
  - Covered by `supabase/tests/ghost-haunt.int.test.ts`
  - _Requirements: FR-GHOST-007, FR-GHOST-008_

- [x] 6. `/about#safety` crisis lines, linked from the forgiven screen and the report flow
  - Tele-MANAS 14416 and 988 (spec decision #14); `SafetyLink` on report sheets (spec decision #51)
  - _Requirements: FR-SAFE-006_

- [x] 7. Review: `/r` and tape copy carry no sender free text
  - Covered by `supabase/tests/free-text.int.test.ts`
  - _Requirements: FR-SAFE-003_

- [ ] 8. E2E-25 green on the preview
  - `e2e/ghost-link.spec.ts`
  - Open: needs a preview deployment
  - _Requirements: FR-GHOST-007, FR-GHOST-008_

- [ ] 9. §18.5 item 9: helpline numbers verified on the day
  - Open: human check on launch day
  - _Requirements: FR-SAFE-006_
