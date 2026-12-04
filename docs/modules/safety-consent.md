# Module: `safety-consent`

| Field | Value |
|---|---|
| Owner | A (B builds the UI pieces: `AgeCheckbox`, safety line, report sheets) |
| Priority | P0 |
| Depends on | 1 (`curse-chain-core`) |
| Branch | `mod/safety-consent` |
| Code | `apps/web/src/lib/server/rateLimit.ts`, `apps/web/src/app/api/ghost-link/report/`, `apps/web/src/components/curse/AgeCheckbox.tsx`, `apps/web/src/features/curse/`, `apps/web/src/app/about/`, `supabase/migrations/0003_haunt.sql` (`reports`), `0007_triggers.sql` (`trg_reports_thresholds`) |
| Spec | §5.17, §5.4 (FR-GHOST-007/008), §15.2, §15.6, §15.9, §15.10 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-SAFE-001 | Self-declared 18+ before claiming or starting a tape and before claiming a Haunt | M | P0 |
| FR-SAFE-002 | Ghost-safety line + required checkbox before naming a ghost | M | P0 |
| FR-SAFE-003 | Never deliver one person's free text to a non-bond (the ghost page shows no sender text) | M | P0 |
| FR-SAFE-006 | Crisis resources on `/about#safety`, linked from the forgiven screen and the report flow | M | P0 |
| FR-SAFE-007 | Enforce the §15.6 rate limits (claims, roots, passes, ghost links, drafts, searches, requests, uploads, moves) | M | P0 |
| FR-GHOST-007 | **This was unwanted** on `/r/[token]` files an `unwanted_contact` report against the sender's node | M | P0 |
| FR-GHOST-008 | 2 `unwanted_contact` reports disable ghost-link creation for that player for 30 days | M | P0 |

FR-SAFE-004 (block), FR-SAFE-005 (reports) and FR-SAFE-008 (reserved handles) live in `haunt-profiles-bonds`.

## 2. Design summary

- 18+ gate: `players.age_ok` set by the claim/root/haunt-claim routes only when the request carries the explicit confirmation; under-18s can watch the tape only (T17).
- Ghost-safety line (CP-SAFE-02) and the required checkbox sit on the ghost step of `/curse`; the checkbox state never leaves the device.
- Fixed tape copy: no sender free text reaches a recipient. `/r/[token]` renders only the candle page and the fragment first name (FR-SAFE-003).
- Rate limiter: `rate_limit_hit(key, window_s, lim)` RPC with salted-hash keys (`apps/web/src/lib/server/rateLimit.ts`); limits from the §15.6 table in one config object; `429` + `Retry-After` headers (§13.1.5).
- Unwanted contact: `POST /api/ghost-link/report { token }` (spec decision #10) files `reports(target_type='node', reason='unwanted_contact')`; the ghost never learns the node id. The ghost-link route refuses creation for 30 days after 2 such reports (FR-GHOST-008).
- Crisis lines: Tele-MANAS 14416 and 988 (spec decision #14), verified before launch (§18.5 item 9).
- Break the chain (FR-CURSE-018) is wired in `curse-chain-core`; this module owns the copy review that nothing happens to anyone.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-LINK-d | Claims never exceed `max_claims` under concurrency; demo and claim rate limits hold (shared with `invite-links-og`) | `supabase/tests/claimLimits.int.test.ts` |
| P-BOND-c | A block always leaves no `active` or `pending` bond (later; owned by `haunt-profiles-bonds`) | `packages/haunt-core/src/bonds.prop.test.ts` |

Rate-limit tests: `apps/web/src/lib/server/rate-limit.test.ts` (limiter unit), `packages/copy/test/draft-limiter.prop.test.ts` (T10), `supabase/tests/ghost-haunt.int.test.ts` (T6 search) and `supabase/tests/claimLimits.int.test.ts` (claim, demo and link-page limits).

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-25 | "This was unwanted" on `/r` files a report; after 2 the sender can't create ghost links for 30 days |
| (age gate) | 18+ checkbox required before Accept the tape (T17; added to E2E-01 setup) |

## 5. Tasks

- [x] 1.6 18+ gate on claim, root and haunt claim (FR-SAFE-001)
- [x] 1.6 Ghost-safety line and required checkbox (FR-SAFE-002)
- [x] 1.6 Rate limiter RPC + per-route config from §15.6 (FR-SAFE-007)
- [x] 1.6 Break / report entry points on curse and ghost screens
- [x] `POST /api/ghost-link/report` + 30-day ghost-link lock (FR-GHOST-007, FR-GHOST-008)
- [x] `/about#safety` crisis lines, linked from forgiven screen and report flow (FR-SAFE-006)
- [x] Review: `/r` and tape copy carry no sender free text (FR-SAFE-003)
- [ ] 1.11 E2E-25 green on the preview — open: needs a preview deployment
- [ ] §18.5 item 9: helpline numbers verified on the day — open: human check on launch day

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #10: the ghost reports by public token, never by node id.
- Spec decision #14: Tele-MANAS 14416 (India) and 988 (US), per FR-SAFE-006.
- Supabase Auth's anonymous sign-in limit is raised to 300/h per IP (§15.6, `docs/ops/README.md`).
