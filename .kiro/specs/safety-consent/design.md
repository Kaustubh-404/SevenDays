# Design Document: `safety-consent`

## Overview

Most of safety is what the product refuses to do. Tape copy is fixed, so no sender's words reach a stranger.
The ghost page asks the ghost for nothing and can be reported by its public token alone. The ghost step can't
continue until the player ticks the safety checkbox, and that tick never leaves the device. Write routes
declare their §15.6 limits, enforced by one database counter (`rate_limit_hit`). Break the chain (FR-CURSE-018) is wired in
`curse-chain-core`; this module owns the copy review that nothing happens to anyone.

Steering that applies: #[[file:.kiro/steering/privacy.md]] (the ghost never learns a node id),
#[[file:.kiro/steering/voice-and-copy.md]] (safety and crisis copy),
#[[file:.kiro/steering/api-and-contracts.md]] (error codes, `429` headers).

## Architecture

"This was unwanted" and the 30-day lock:

```mermaid
sequenceDiagram
  participant G as Ghost on /r/[token]
  participant R as POST /api/ghost-link/report
  participant DB as reports
  participant S as Sender
  participant L as POST /api/ghost-link
  G->>R: { token } (anonymous session)
  R->>DB: upsert target_type='node', reason='unwanted_contact' (one per reporter)
  R-->>G: { ok: true } (no node id returned)
  S->>L: Add a little candle
  L->>DB: count unwanted_contact reports on the sender's nodes, last 30 days
  L-->>S: 403 ghost_links_disabled when the count ≥ 2
```

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| 18+ gate (routes) | `apps/web/src/app/api/curse/claim/route.ts`, `apps/web/src/app/api/curse/root/route.ts`, `apps/web/src/app/api/curse/demo/route.ts`, `apps/web/src/app/api/haunt/claim/route.ts` | Refuse with `age_required` unless the body carries `ageOk`; set `players.age_ok` through `ensurePlayer` |
| `AgeCheckbox` | `apps/web/src/features/curse/ui.tsx` | The 18+ checkbox before Accept the tape and Start a tape |
| Ghost-safety card | `apps/web/src/features/curse/GhostStep.tsx` | CP-SAFE-02 and the required checkbox (`safeOk`); the state never leaves the device |
| Ghost landing | `apps/web/src/features/ghost/GhostLanding.tsx` | `/r/[token]`: candle page with no sender text; This was unwanted; link to `/about#safety` |
| Report route | `apps/web/src/app/api/ghost-link/report/route.ts` | Files the report by public token (spec decision #10); rate-limited per player and per IP |
| `canCreateGhostLink` | `packages/chain-core/src/invite-rules.ts` | Returns `ghost_links_disabled` at 2 unwanted reports |
| Ghost-link create | `apps/web/src/app/api/ghost-link/route.ts` | Counts the sender's `unwanted_contact` reports in the last `GHOST_LINKS_DISABLED_MS` (30 days) |
| `enforceLimits`, `per`, `limitScale` | `apps/web/src/lib/server/rate-limit.ts` | Calls the `rate_limit_hit` RPC; throws `429` with `RateLimit-*` and `Retry-After` headers |
| `rate_limit_hit(p_key, p_window_s, p_lim)` | `supabase/migrations/0007_triggers.sql` | Atomic fixed-window counter on `rate_limits` |
| Salted IP keys | `apps/web/src/lib/server/ip.ts` | `sha256(ip ‖ daily salt)`; raw IPs are never stored |
| Link-page limiter | `apps/web/src/proxy.ts` | Per-instance limiter for link pages (60/min per IP, §15.6) |
| `DRAFT_LIMITS` | `packages/copy/src/draft-limiter.ts` | 8/h and 20/day per player, 2,000/day global (spec decision #3) |
| Crisis lines | `apps/web/src/features/about/AboutPage.tsx` (`#safety`) | Tele-MANAS 14416 and 988 (spec decision #14) |
| `SafetyLink` | `apps/web/src/components/shared/SafetyLink.tsx` | CP-SAFE-crisis_intro and a link to `/about#safety` on every report sheet (spec decision #51) |
| `ForgivenScreen` | `apps/web/src/features/curse/EndScreens.tsx` | Links to `/about#safety` |

Routes declare their limits in the `limits` option of `route()` (`apps/web/src/lib/server/handler.ts`), for
example ``per.hour(`ghostlink:p:${playerId}`, 10)`` on `POST /api/ghost-link`, or call `enforceLimits` inside
the handler (as `/api/draft` does).

## Data Models

- `players.age_ok boolean not null default false`: self-declared 18+, set through `ensurePlayer` by the claim,
  root, demo and Haunt claim routes and by Join on `/r`, only when the request carries the confirmation
  (`0002_curse.sql`).
- `reports(reporter_id, target_type, target_id, reason, note, status, created_at, resolved_at)`, unique on
  `(reporter_id, target_type, target_id)` so each reporter counts once (`0003_haunt.sql`). `reason` is the
  `report_reason` enum, which includes `unwanted_contact`; `target_type` includes `node`.
- `trg_reports_thresholds` (`0007_triggers.sql`) handles the Polaroid and profile thresholds; the ghost-link
  lock is checked in the route at creation time.
- `rate_limits(key, window_start, count)`; keys look like `draft:p:<uuid>` or `claim:ip:<sha256(ip||salt)>`.
- The ghost-safety checkbox has no column. `ghost_links` stores no ghost identity.

## Correctness Properties

*P-LINK-d is an integration property against the real database; P-BOND-c is a fast-check property (200 cases
per commit, 20,000 nightly).*

### Property P-LINK-d: Claim limits hold under concurrency
*For any* set of parallel claims, claims never exceed `max_claims`, and the demo and claim rate limits hold.
Shared with `invite-links-og`.
**Validates: FR-DEMO-002, FR-SAFE-007** · `supabase/tests/claimLimits.int.test.ts` (integration, against local
Supabase)

### Property P-BOND-c: A block leaves no bond
*For any* sequence with blocks, a block always results in no `active` or `pending` bond between the pair.
Later; owned by `haunt-profiles-bonds`.
**Validates: FR-SAFE-004** · `packages/haunt-core/src/bonds.prop.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `age_required` | 403 | Claim, root, demo, Haunt claim or Join without the 18+ confirmation | "Please confirm you're 18 or older." |
| `ghost_links_disabled` | 403 | The sender has 2 `unwanted_contact` reports in the last 30 days | "Candle links are paused for this tape." |
| `rate_limited` | 429 | Any §15.6 limit; `Retry-After` says when | "Too much static. Try again in a bit." |

Under-18s can watch the tape only (T17). Breaking the chain sends nothing to anyone (FR-CURSE-019, owned by
`curse-chain-core`).

## Testing Strategy

- **Integration** (local Supabase): `supabase/tests/age-gate.int.test.ts` (FR-SAFE-001),
  `supabase/tests/free-text.int.test.ts` (FR-SAFE-003), `supabase/tests/ghost-haunt.int.test.ts`
  (FR-GHOST-007, FR-GHOST-008; T6 search limit), `supabase/tests/claimLimits.int.test.ts` (P-LINK-d; claim, demo
  and link-page limits).
- **Rate-limit unit and property tests**: `apps/web/src/lib/server/rate-limit.test.ts` (limiter),
  `packages/copy/test/draft-limiter.prop.test.ts` (T10).
- **Copy**: `packages/copy/test/copy.test.ts` and `packages/copy/test/banned.test.ts` (FR-SAFE-002).
- **E2E**: E2E-25 (`e2e/ghost-link.spec.ts`): "This was unwanted" files a report; after 2 the sender can't
  create ghost links for 30 days. The 18+ checkbox is part of E2E-01 setup (T17). `e2e/lapse.spec.ts` checks
  the crisis link (FR-SAFE-006).
- On previews, `RATE_LIMIT_SCALE` (1–100) multiplies every DB-backed limit so E2E fits one runner IP; it is
  ignored in production (spec decision #53). Supabase Auth's anonymous sign-in limit is to be raised from 30/h
  to 300/h per IP; that item in `docs/ops/README.md` is still unticked.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
