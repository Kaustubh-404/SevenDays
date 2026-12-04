# Module: `curse-chain-core`

| Field | Value |
|---|---|
| Owner | A (data, reducers, routes); B builds the `/curse` screens on top (step 1.8) |
| Priority | P0 |
| Depends on | contracts v0 (`packages/contracts`) |
| Branch | `mod/curse-chain-core` |
| Code | `packages/chain-core/src/`, `apps/web/src/app/api/curse/*`, `apps/web/src/app/api/health/`, `apps/web/src/app/api/cron/sweep/`, `apps/web/src/app/api/me/`, `apps/web/src/app/curse/`, `supabase/migrations/0002_curse.sql`, `0007_triggers.sql`, `0008_rls.sql`, `0009_cron.sql` |
| Spec | §5.1, §5.19, §6, §10.5.1, §10.5.3, §12.2, §12.7, §13.2, §13.5, §16.5 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-CURSE-001 | INSERT TAPE with no session creates an anonymous session before any state change | M | P0 |
| FR-CURSE-002 | Accept the tape → `POST /api/curse/claim` creates exactly one `pass` node at parent depth + 1, `received`, 7-day deadline | M | P0 |
| FR-CURSE-003 | Pass-invite claims are atomic; the loser gets `409 already_claimed` | M | P0 |
| FR-CURSE-004 | Claimed, revoked or expired invite → "This tape already found its person" + **Start your own tape** | M | P0 |
| FR-CURSE-005 | A player with an active curse gets `409 already_cursed`; the invite stays `open` | M | P0 |
| FR-CURSE-006 | The invite's creator gets `422 self_claim` | M | P0 |
| FR-CURSE-007 | A claimer in the inviting node's ancestor path is refused the pass edge and offered a fresh root | M | P0 |
| FR-CURSE-008 | Own tape = root node (depth 0), max 1 root per player per 24 h | M | P0 |
| FR-CURSE-009 | Pass 1 must be created and confirmed before the ghost step; `received → warmed` | M | P0 |
| FR-CURSE-010 | Max 3 passes: pass 1 in `received` (or `rewound` with 0 passes), passes 2–3 only in `lifted` | M | P0 |
| FR-CURSE-011 | Naming a ghost sends only the event `summon` (no name, no number); `warmed → summoned` | M | P0 |
| FR-CURSE-012 | **I sent it** records `reached_out_at` + `lifted_at`; `summoned → lifted` | M | P0 |
| FR-CURSE-013 | On lift: play the lift sequence, offer passes 2–3 and the remembered link | M | P0 |
| FR-CURSE-014 | **They replied** sets `ghost_replied` (yes / not_yet / no), changeable until day 30 | M | P0 |
| FR-CURSE-015 | Past `deadline_at`, active nodes become `lapsed` within 5 minutes (sweep) | M | P0 |
| FR-CURSE-016 | Rewind from `lapsed` with 0 rewinds → `rewound`, new 7-day deadline, progress kept | M | P0 |
| FR-CURSE-017 | Second lapse: "Tape returned. Be kind, rewind." + **Start fresh**; no second rewind | M | P0 |
| FR-CURSE-018 | **Break the chain** → `broken`, open invites revoked, no more reminders | M | P0 |
| FR-CURSE-019 | Never message anyone about a lapse, break or missed deadline | M | P0 |
| FR-CURSE-020 | Every curse POST carries a `clientEventId`; each is applied at most once | M | P0 |
| FR-CURSE-021 | Deadlines from server time; client corrects skew from the `Date` header | M | P0 |
| FR-CURSE-022 | An active node resumes at the correct `/curse` step on `/` or `/curse` | M | P0 |
| FR-OPS-001 | `GET /api/health` touches the DB and returns `200 {"ok":true}` within 1 s | M | P0 |
| FR-OPS-002 | `POST /api/cron/sweep` every 5 min (pg_cron + pg_net, `CRON_SECRET`) | M | P0 |
| FR-OPS-003 | Keep the prod DB awake: ≥ 2 independent health pingers, or a paid tier | M | P0 |

## 2. Design summary

- `packages/chain-core/src/nodeReducer.ts`: the §6.3 transition table (T1–T14) as a pure reducer `reduce(state, event, ctx)`; no clock reads, no randomness; illegal pairs return `illegal_transition`.
- `packages/chain-core/src/inviteRules.ts`: pass windows (pass 1 / passes 2–3), claim checks (self-claim, already cursed, ancestor path via `ltree`).
- `packages/chain-core/src/statsProjection.ts`: what counts as real (shared with `impact-counters`).
- Routes: `apps/web/src/app/api/curse/{claim,root,demo,pass,advance,rewind}/route.ts`, each validating with the strict Zod schema from `packages/contracts/src/curse.ts`, calling the reducer, then writing with the service-role client from `apps/web/src/lib/server/`.
- Atomic claim: the `claim_invite(token_hash, claimer, now)` RPC (§10.5.1 step 5) in `supabase/migrations/0007_triggers.sql`; the unique index `nodes_one_active_per_player` backs FR-CURSE-005.
- Idempotency: `events(player_id, client_event_id)` unique index; the stored `result` is replayed on a duplicate (FR-CURSE-020).
- `GET /api/me` (spec decision #5) returns the active node and its step so `/curse` can resume (FR-CURSE-022).
- Sweep: `apps/web/src/app/api/cron/sweep/route.ts` lapses curses and expires invites; a lease row prevents concurrent runs (decision #18). pg_cron schedule in `0009_cron.sql`, secret from Supabase Vault.
- Keep-alive: Vercel cron (`apps/web/vercel.json`), `.github/workflows/keepalive.yml`, `railway/keepalive/` (§16.5).
- Server stores no names: `players` has no name column; the curser's name rides in `#f=` only (§15.3).

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-CORE-a | Non-root nodes have one parent and `depth = parent.depth + 1`; roots depth 0 | `packages/chain-core/src/forest.prop.test.ts` |
| P-CORE-b | The forest is acyclic; `path` matches the parent chain | `packages/chain-core/src/forest.prop.test.ts` |
| P-CORE-c | `0 ≤ passes_used ≤ 3`; pass windows respected | `packages/chain-core/src/node.prop.test.ts` |
| P-CORE-d | At most one active node per player | `packages/chain-core/src/forest.prop.test.ts` |
| P-CORE-e | `lifted` only via `summoned` (or a fully progressed `rewound`); never twice | `packages/chain-core/src/node.prop.test.ts` |
| P-CORE-f | `rewinds_used ∈ {0,1}`; rewind only from `lapsed` with 0 | `packages/chain-core/src/node.prop.test.ts` |
| P-CORE-g | `deadline_at` never moves backwards except by rewind | `packages/chain-core/src/node.prop.test.ts` |
| P-CORE-h | Same `clientEventId` twice = once | `packages/chain-core/src/idempotency.prop.test.ts` |
| P-CORE-i | Every illegal (state, event) pair → `illegal_transition`, state unchanged | `packages/chain-core/src/node.prop.test.ts` |
| P-CORE-j | Concurrent claims: one winner, `already_claimed` / `self_claim` / `already_cursed` for the rest | `supabase/tests/curse-loop.int.test.ts`, `supabase/tests/claimLimits.int.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-01 | Core loop on a seeded `/t/[token]`, stats +1 for cursed, reached_out and lifted |
| E2E-06 | Claim errors: already claimed, self-claim, already cursed |
| E2E-17 | Day-7 lapse with an injected clock → forgiven → Rewind once → second lapse copy |

## 5. Tasks

- [x] 1.1 Write this module doc; P-CORE-a…i named before code
- [x] 1.2 Contracts v0 for curse, invite, ghost link, stats, draft (merged at the first sync)
- [x] 1.3 `nodeReducer`, `inviteRules`, `statsProjection` + fast properties P-CORE-a…i (FR-CURSE-002…018)
- [ ] 1.3 G4 blocks a deliberately broken branch once (screenshot to `docs/shots/`) — open: no screenshot in docs/shots/; G4 is the CI gate and has not run (docs/guards/smoke-tests.md records only a local G3 block of a broken staged property, as text)
- [x] 1.4 Migrations `0002_curse.sql` (players, nodes, invites, ghost_links, stats, events, rate_limits), RLS, triggers, `claim_invite` RPC
- [x] 1.4 P-CORE-j and P-STATS-a integration green on the local DB (FR-CURSE-003)
- [x] 1.5 Routes `/api/curse/{claim,root,demo,pass,advance,rewind}`, `/api/health`, `/api/me` with contract tests (FR-CURSE-001…022, FR-OPS-001)
- [x] 1.5 Sweep route + pg_cron job + lease (FR-CURSE-015, FR-OPS-002)
- [x] 1.8 (B) `/curse` steps 1–6 against mocks, then the real API; resume logic (FR-CURSE-013, FR-CURSE-022)
- [x] Keep-alive: Vercel cron, GitHub Actions, Railway cron (FR-OPS-003)
- [ ] 1.14 Production deploy, tag `p0-live`, E2E-01 / 06 / 17 green on the preview — open: nothing is deployed; no tag or preview yet

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #5: `GET /api/me` added for resume state.
- Spec decision #18: the sweep lock is a lease row (`sweep_lease`), not an advisory lock.
- FR-CURSE-019 has no route: it holds because the server never sends messages; reviewers check no new outbound channel appears.
