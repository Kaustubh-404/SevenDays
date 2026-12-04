# Implementation Plan: `privacy-guard`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/privacy-guard.md]] §5.

- [ ] 1. `docs/guidelines/privacy.md` reviewed by all three developers
  - Open: needs sign-off from the developers; no review is recorded

- [x] 2. Guard G1 smoke-tested
  - A migration adding `ghost_name text` is blocked once; recorded in `docs/guards/smoke-tests.md`
  - _Requirements: FR-PRIV-003_

- [x] 3. Local-only storage
  - [x] 3.1 `LocalOnly<T>` brand and the deep "no LocalOnly" contract type in `packages/privacy/src/local-only.ts`
    - _Requirements: FR-PRIV-001_
  - [x] 3.2 `lib/ghosts` IndexedDB stores in `apps/web/src/lib/ghosts/index.ts`
    - `ghosts`, `labels`, `localNodeIds`, `roomKeys`, `pendingEvents`; `hydrateRegistry` loads the registry
    - _Requirements: FR-PRIV-001_

- [x] 4. The chokepoint
  - `apps/web/src/lib/api.ts` + `scanPayload` (`packages/privacy/src/scanner.ts`) + the blocked-request message
  - ESLint and G1 code scan keep `lib/api.ts` and `lib/ghosts` apart
  - _Requirements: FR-PRIV-002_

- [x] 5. Event meta whitelist in contracts and route
  - `EventMeta` in `packages/contracts/src/events.ts`, the `POST /api/events` check and the `events.meta` DB checks
  - _Requirements: FR-PRIV-005_

- [x] 6. Properties P-PRIV-a…d green (fast tier)
  - [x] 6.1 No LocalOnly value on the wire
    - **Property P-PRIV-a** in `packages/privacy/test/privacy-a.prop.test.ts`
    - _Requirements: FR-PRIV-001, FR-PRIV-002_
  - [x] 6.2 Redaction round-trips
    - **Property P-PRIV-b** in `packages/privacy/test/redact.prop.test.ts`
    - _Requirements: FR-AI-002, FR-AI-008_
  - [x] 6.3 Fragments never reach the server
    - **Property P-PRIV-c** in `packages/privacy/test/fragment.prop.test.ts`
    - _Requirements: FR-PRIV-004_
  - [x] 6.4 Whitelisted event meta
    - **Property P-PRIV-d** in `packages/privacy/test/events.prop.test.ts`
    - _Requirements: FR-PRIV-005_

- [x] 7. Body-free logging and an error log with request IDs
  - [x] 7.1 Server: `apps/web/src/lib/server/handler.ts` logs request ID, route, status and latency only
    - _Requirements: FR-PRIV-006, FR-OPS-006_
  - [x] 7.2 Client: `apps/web/src/lib/error-report.ts` → `POST /api/client-error`, no free text (spec decision #50)
    - _Requirements: FR-OPS-006_

- [x] 8. `/about#privacy` page copy
  - `apps/web/src/features/about/AboutPage.tsx`, strings from `packages/copy`
  - _Requirements: FR-PRIV-007_

- [ ] 9. E2E-04 canary green on the preview
  - `e2e/privacy-canary.spec.ts`
  - Open: needs a preview deployment
  - _Requirements: FR-PRIV-001, FR-PRIV-002, FR-AI-002_

- [ ] 10. Day 2 privacy review of `main` against `privacy.md`
  - Open: human review; not done or recorded
