# Implementation Plan: `curse-chain-core`

Tick a task only when its code is merged and the named tests are green. Tasks marked `*` are optional.
Status mirrors #[[file:docs/modules/curse-chain-core.md]] §5.

- [x] 1. Module doc and properties named before code
  - Write `docs/modules/curse-chain-core.md` sections 1–3; name P-CORE-a…i
  - _Requirements: FR-CURSE-001…022_

- [x] 2. Contracts v0
  - Strict Zod schemas for curse, invite, ghost link, stats and draft in `packages/contracts/src/curse.ts`
  - _Requirements: FR-CURSE-002, FR-CURSE-011, FR-CURSE-020_

- [x] 3. Pure reducers with fast properties
  - [x] 3.1 `nodeReducer` and `createNode` (T1–T14) in `packages/chain-core/src/node.ts`
    - _Requirements: FR-CURSE-009, FR-CURSE-011, FR-CURSE-012, FR-CURSE-015…018_
  - [x] 3.2 `checkClaim`, `checkRoot`, `passWindow`, `recordPass` in `invite-rules.ts`
    - _Requirements: FR-CURSE-004…008, FR-CURSE-010_
  - [x] 3.3 Property tests for the lifecycle
    - **Property P-CORE-c, P-CORE-e, P-CORE-f, P-CORE-g, P-CORE-i** in `node.prop.test.ts`
    - _Requirements: FR-CURSE-009…012, FR-CURSE-015…018, FR-CURSE-021_
  - [x] 3.4 Property tests for the forest
    - **Property P-CORE-a, P-CORE-b, P-CORE-d** in `forest.prop.test.ts`
    - _Requirements: FR-CURSE-002, FR-CURSE-005, FR-CURSE-007, FR-CURSE-008_
  - [x] 3.5 `applyOnce` idempotency
    - **Property P-CORE-h** in `idempotency.prop.test.ts`
    - _Requirements: FR-CURSE-020_

- [ ] 4. Show G4 blocking a deliberately broken branch once (screenshot to `docs/shots/`)
  - Open: no screenshot in docs/shots/; G4 is the CI gate and has not run (docs/guards/smoke-tests.md records only a local G3 block of a broken staged property, as text)

- [x] 5. Database
  - [x] 5.1 Migration `0002_curse.sql`: players, nodes, invites, ghost_links, stats, events, rate_limits
  - [x] 5.2 RLS (`0008_rls.sql`), triggers and the `claim_invite` RPC (`0007_triggers.sql`)
    - _Requirements: FR-CURSE-003_
  - [x] 5.3 Integration tests green on the local DB
    - **Property P-CORE-j** in `supabase/tests/curse-loop.int.test.ts`, `claimLimits.int.test.ts`
    - _Requirements: FR-CURSE-003…006_

- [x] 6. Routes
  - [x] 6.1 `/api/curse/{claim,root,demo,pass,advance,rewind}` with contract tests
    - _Requirements: FR-CURSE-001…022_
  - [x] 6.2 `GET /api/health` and `GET /api/me` (spec decision #5)
    - _Requirements: FR-OPS-001, FR-CURSE-022_
  - [x] 6.3 Sweep route, pg_cron job (`0009_cron.sql`) and the `sweep_lease` row
    - _Requirements: FR-CURSE-015, FR-OPS-002_

- [x] 7. `/curse` screens (owner B)
  - Steps 1–6 against mocks, then the real API; resume from `GET /api/me`
  - _Requirements: FR-CURSE-013, FR-CURSE-022_

- [x] 8. Keep-alive from two independent schedulers
  - Vercel cron (`apps/web/vercel.json`), `.github/workflows/keepalive.yml`, `railway/keepalive/`
  - _Requirements: FR-OPS-003_

- [ ] 9. Production deploy
  - Tag `p0-live`; E2E-01, E2E-06 and E2E-17 green on the Vercel preview
  - Open: nothing is deployed yet
  - _Requirements: FR-CURSE-001…022_
