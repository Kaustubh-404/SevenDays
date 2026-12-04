# Design Document: `invite-links-og`

## Overview

Link pages are pure server renders. `/t/[token]` and `/r/[token]` read the token's state, print generic
metadata and render a client component; every claim, verification and join is a `POST` from a button the
person taps (ADR-005). Tokens are derived on the server and only their hash is stored. OG cards are rendered
with `next/og` and fall back to a static card on any failure. Share hand-offs are built on the device, so the
server never sees message text or the `#f=` name.

Steering that applies: #[[file:.kiro/steering/api-and-contracts.md]] (GET never mutates; POST after a tap),
#[[file:.kiro/steering/privacy.md]] (`#f=` stays client-side; no ghost identity stored),
#[[file:.kiro/steering/database.md]] (`token_hash bytea`).

## Architecture

The ghost's answer on a remembered link (`ghost_links.response`, FR-GHOST-009):

```mermaid
stateDiagram-v2
  [*] --> none: POST /api/ghost-link
  none --> none: Light the candle (L1)
  none --> not_now: Not now
  none --> heart: It made my day (L2b)
  not_now --> heart: It made my day
  none --> joined: Join (L3)
  not_now --> joined: Join
  heart --> joined: Join
```

Every verify sets `verified_at` if it is still null. Any other tap keeps the current response: `heart` and
`joined` never fall back. A change to `heart` or `joined` whispers `ghost_lit` to a sender who has a Haunt;
"Not now" is never reported.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `deriveLinkToken`, `randomLinkToken`, `hashToken`, `isLinkTokenShape`, `LINK_TOKEN_LENGTH` | `packages/chain-core/src/tokens.ts` | 22-char base64url tokens from `HMAC-SHA256(secret, kind\|creator\|ref)`; SHA-256 hash |
| `mintLink`, `tokenHash` | `apps/web/src/lib/server/tokens.ts` | Mints with `LINK_TOKEN_SECRET`, so an idempotent replay re-derives the same URL |
| `tapeLinkInfo`, `ghostLinkInfo` | `apps/web/src/lib/server/links.ts` | Read-only lookups for the link pages |
| `/t/[token]` page | `apps/web/src/app/t/[token]/page.tsx` | `generateMetadata`; renders `TapeLanding`; no claim, no counters |
| `/r/[token]` page | `apps/web/src/app/r/[token]/page.tsx` | `generateMetadata`; renders `GhostLanding` |
| OG image routes | `apps/web/src/app/t/[token]/opengraph-image.tsx`, `apps/web/src/app/r/[token]/opengraph-image.tsx` | `OG_STATIC=1` forces the static card (WhatsApp runbook) |
| `tapeCard`, `ghostCard`, `staticCard`, `OG_SIZE` | `apps/web/src/lib/server/og.tsx` | 1200×630 with app tokens; immutable cache; static card on any render failure |
| Static cards | `apps/web/public/og/` | `og-default.png`, `og-game.png`, `og-haunt.png`, `og-summon.png` |
| `ShareButtons` | `apps/web/src/features/curse/ShareButtons.tsx` | The share sheet: Web Share → WhatsApp → Copy → SMS |
| `PassComposer` | `apps/web/src/features/curse/PassComposer.tsx` | Pass the tape; optional Contact Picker label saved with `saveLabel` (IndexedDB) |
| `contactsApi`, `hasContactPicker` | `apps/web/src/features/curse/local.ts` | Contact Picker detection |
| `shareVia`, `whatsappUrl`, `smsUrl`, `withNameFragment` | `apps/web/src/lib/share/index.ts` | Device-side hand-offs; `#f=` from the local display name |
| `fitWhatsAppUrl`, `WA_URL_MAX`, `passMessage`, `rememberedLinkSuffix` | `packages/copy/src/share-text.ts` | `wa.me` under 2,000 characters, shortening the opener and never the link; CP-WA-01, CP-WA-03 |
| `useCandleLink` | `apps/web/src/features/curse/SendStep.tsx` | Add a little candle: creates the link and appends CP-WA-03 |
| Ghost-link create | `apps/web/src/app/api/ghost-link/route.ts` | `canCreateGhostLink` (`packages/chain-core/src/invite-rules.ts`): named ghost only, 3 per node |
| Ghost-link verify | `apps/web/src/app/api/ghost-link/verify/route.ts` | Idempotent by `clientEventId`; strongest response wins; Join creates the `edge='ghost'` node |
| `GhostLanding` | `apps/web/src/features/ghost/GhostLanding.tsx` | Light the candle, It made my day, Join, Not now, This was unwanted |
| G6 | `scripts/guards/og-snapshots.mjs`, `docs/og-snapshots/fixtures.json` | Size, dimensions and baselines for the fixture cards |

Contracts: `GhostLinkCreateRequest`, `GhostLinkVerifyRequest` (`token`, `response`, `ageOk`, `startCurse`,
`clientEventId`) in `packages/contracts/src/curse.ts`; `PASS_INVITE_TTL_MS`, `GHOST_LINK_TTL_MS` in
`packages/contracts/src/constants.ts`.

## Data Models

- `invites`: `token_hash bytea unique` (sha256 of the raw token; the raw token is never stored), `from_node_id`,
  `kind` (`pass | demo | root`), `status` (`open | claimed | revoked | expired`), `max_claims` (default 1),
  `claims`, `claimed_node_id`, `client_ref`, `expires_at` (creation + 7 days for a pass) (`0002_curse.sql`).
- `ghost_links`: `token_hash`, `node_id`, `verified_at` (L1, set only by a POST), `response`
  (`none | heart | joined | not_now`), `joined_node_id`, `joined_player_id`, `expires_at` (creation + 30 days),
  `revoked_at`, `client_ref`. **No ghost identity of any kind is stored.**
- Expiry: the sweep (`sweep_run` in `0007_triggers.sql`, owned by `curse-chain-core`) marks open invites past
  `expires_at` as `expired`. A ghost link past `expires_at` or revoked is refused at verify (`link_expired`) and
  `/r` shows the expired page (CP-GHOST-05).
- The `#f=` name and Contact Picker labels never reach the server.

## Correctness Properties

*P-LINK-b and P-LINK-c are fast-check tests (200 cases per commit, 20,000 nightly). P-LINK-a and P-LINK-d are
integration properties against local Supabase.*

### Property P-LINK-a: GETs never write
*For any* GET route, random token and crawler user agent, no GET handler changes any table (an instrumented DB
client in tests).
**Validates: FR-LINK-002** · `supabase/tests/rls-sweep.int.test.ts`

### Property P-LINK-b: Clean OG cards
*For any* fixture and random aggregates, OG images are 1200×630, ≤ 300 KB, and contain no personal name.
**Validates: FR-LINK-004, FR-LINK-005** · `apps/web/src/lib/server/og.prop.test.ts`

### Property P-LINK-c: Strong, hashed tokens
*For any* run of the token generator, every link token has 128 random bits and is stored only as a SHA-256
hash. Tokens are 22 base64url characters, 132 bits of the HMAC (spec decision #23).
**Validates: FR-LINK-001** · `packages/chain-core/src/tokens.prop.test.ts`

### Property P-LINK-d: Claim limits hold under concurrency
*For any* set of parallel claims, claims never exceed `max_claims`, and the demo and claim rate limits hold.
Shared with `safety-consent`.
**Validates: FR-DEMO-002, FR-SAFE-007** · `supabase/tests/claimLimits.int.test.ts`

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `illegal_transition` | 422 | A remembered link before a ghost is named (allowed on `summoned`, `lifted`, or `rewound` with `summoned_at` set: spec decision #22) | "That step isn't available right now." |
| `pass_limit` | 409 | A 4th remembered link on one node | "3 copies per tape." |
| `link_expired` | 410 | Verify on a revoked or expired ghost link | "This light has gone out, but they still remembered you." |
| `not_found` | 404 | Unknown ghost-link token | The same expired page (CP-GHOST-05) |
| `self_claim` | 422 | The sender taps their own `/r` link | The "own link" screen |
| `age_required` | 403 | Join without the 18+ confirmation | "Please confirm you're 18 or older." |
| `handle_required` | 403 | Join before claiming a Haunt | The Haunt claim opens first, then returns to Join |

A failed OG render serves the static card of the same size (FR-LINK-011). Broken WhatsApp previews follow
`docs/runbooks/whatsapp-preview.md`: test with new tokens, because WhatsApp caches per URL. The pass message is
CP-WA-01 (spec decision #40). `Permissions-Policy: contacts=(self)` is not sent; the Contact Picker isn't gated
by it (spec decision #47).

## Testing Strategy

- **Properties**: P-LINK-b, P-LINK-c (fast-check); P-LINK-a, P-LINK-d (integration, `pnpm db:start && pnpm db:reset`).
- **Unit**: `packages/chain-core/src/tokens.test.ts`, `apps/web/src/lib/share/fragment.test.ts` (FR-LINK-007),
  `packages/copy/test/share-text.test.ts`, `packages/copy/test/share-text.prop.test.ts` (FR-LINK-006,
  FR-LINK-009, FR-GHOST-001).
- **Integration**: `supabase/tests/ghost-haunt.int.test.ts` (FR-GHOST-003…006, FR-GHOST-009),
  `supabase/tests/free-text.int.test.ts` (FR-GHOST-002).
- **Guards**: G6 (`scripts/guards/og-snapshots.mjs`) needs a running server; `pnpm og:fixtures` mints throwaway
  links on the local stack (spec decision #52). G2 (`scripts/guards/copy-lint.mjs`) fails WhatsApp strings over
  2,000 characters.
- **E2E**: E2E-05 crawler-safe GETs of `/t`, `/r`, `/h`, `/s`, `/g` and OG images with crawler user agents and
  HEAD (`e2e/crawler-safety.spec.ts`); E2E-07 remembered link: Light the candle → It made my day, the sender's
  candle turns green (`e2e/ghost-link.spec.ts`).
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
