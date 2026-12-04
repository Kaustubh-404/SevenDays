# Module: `invite-links-og`

| Field | Value |
|---|---|
| Owner | C (pages, OG, share); A owns `/api/ghost-link*` routes and tables |
| Priority | P0 |
| Depends on | 1 (`curse-chain-core`), 2 (`privacy-guard`) |
| Branch | `mod/invite-links-og` |
| Code | `apps/web/src/app/t/[token]/` (`page.tsx`, `opengraph-image.tsx`), `apps/web/src/app/r/[token]/`, `apps/web/src/app/api/ghost-link/`, `apps/web/src/lib/share/`, `apps/web/src/components/share/ShareSheet.tsx`, `apps/web/public/og/`, `packages/chain-core/src/tokens.ts`, `scripts/guards/og-snapshots.mjs` |
| Spec | §5.3, §5.4, §10.5.4, §13.1.7, §13.7, §13.9, §17.2.2–§17.2.6 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-LINK-001 | Every link token: 128 random bits, base64url (22 chars), only the SHA-256 hash stored | M | P0 |
| FR-LINK-002 | No state change on any link-page GET; claims, verifications, joins are POSTs after a tap | M | P0 |
| FR-LINK-003 | Server-rendered `og:*` + `twitter:card` for `/t/[token]` and `/r/[token]` | M | P0 |
| FR-LINK-004 | OG images 1200×630, PNG/JPEG, ≤ 300 KB, immutable cache | M | P0 |
| FR-LINK-005 | OG copy generic, no personal data ("You've been cursed. 7 days." / "Someone remembered you 🕯") | M | P0 |
| FR-LINK-006 | **Pass the tape** creates one invite and opens Web Share → `wa.me` → Copy → `sms:` | M | P0 |
| FR-LINK-007 | `#f=<name>` appended only when a local display name exists; never sent to the server | M | P0 |
| FR-LINK-008 | Contact Picker MAY label a pass locally (IndexedDB only) | Y | P1 |
| FR-LINK-009 | `wa.me` prefilled text < 2,000 characters | M | P0 |
| FR-LINK-010 | Pass invites expire after 7 days, ghost links after 30 | M | P0 |
| FR-LINK-011 | A failed OG render falls back to a static card of the same size | M | P0 |
| FR-GHOST-001 | **Add a little candle** creates a remembered link (max 3 per node) appended to the opener | M | P0 |
| FR-GHOST-002 | `/r/[token]` is a warm candle page: no sender text, only the fragment first name, no data request | M | P0 |
| FR-GHOST-003 | First **Light the candle** tap → verify with `response='none'`, sets `verified_at` (L1) | M | P0 |
| FR-GHOST-004 | **It made my day** → `heart` (L2b), sender notified in-app | M | P0 |
| FR-GHOST-005 | **Join** → anonymous session, `edge='ghost'` node under the sender, `joined` (L3) | M | P0 |
| FR-GHOST-006 | **Not now** → `not_now`, kind close screen, no further prompts | M | P0 |
| FR-GHOST-009 | Verify is idempotent and keeps the strongest response | M | P0 |

FR-GHOST-007/008 (unwanted contact) live in `safety-consent`.

## 2. Design summary

- Tokens: `packages/chain-core/src/tokens.ts` (128-bit, base64url) + `sha256` hashing; derivation with `LINK_TOKEN_SECRET` per §13.1.7. Only `token_hash bytea` reaches the DB.
- `/t/[token]/page.tsx` and `/r/[token]/page.tsx` are pure server renders with `generateMetadata`; all mutations are `POST` from client buttons (ADR-005).
- `opengraph-image.tsx` renders with `next/og` at 1200×630 using tokens shared with the app; text is generic plus the tape counter; `OG_STATIC=1` forces the static fallback (`apps/web/public/og/og-default.png`), per the WhatsApp runbook.
- `ShareSheet` + `apps/web/src/lib/share/waMe.ts`: Web Share → `wa.me` → Copy → `sms:`; length-checked (FR-LINK-009, guard G2).
- `#f=` is appended client-side from the local display name; `/t` reads it with `location.hash` only.
- Ghost link routes (A): `POST /api/ghost-link` (3 per node, hard), `POST /api/ghost-link/verify` (idempotent, strongest response wins); `ghost_links` stores no ghost identity.
- Expiry of invites and ghost links runs in the sweep (`curse-chain-core`).
- G6 (`scripts/guards/og-snapshots.mjs`) checks size, dimensions and baselines for the fixtures in `docs/og-snapshots/fixtures.json`.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-LINK-a | No GET handler changes any table (instrumented DB client) | `supabase/tests/rls-sweep.int.test.ts` |
| P-LINK-b | OG images 1200×630, ≤ 300 KB, no personal name | `apps/web/src/lib/server/og.prop.test.ts` |
| P-LINK-c | Every link token has 128 random bits and is stored only as SHA-256 | `packages/chain-core/src/tokens.prop.test.ts` |
| P-LINK-d | Claims never exceed `max_claims` under concurrency; limits hold | `supabase/tests/claimLimits.int.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-05 | Crawler-safe GETs of `/t`, `/r`, `/h`, `/s`, `/g` and OG images with crawler UAs and HEAD: nothing changes |
| E2E-07 | Remembered link: Light the candle (`verified` +1) → It made my day (`replies_verified` +1); sender's candle turns green |

## 5. Tasks

- [x] 1.9/1.10 Write this module doc (P-LINK-a…d named)
- [x] 1.10 Token helper + hashing; P-LINK-c green (FR-LINK-001)
- [x] 1.10 `/t/[token]` and `/r/[token]` metadata, pages without side effects (FR-LINK-002, FR-LINK-003, FR-GHOST-002)
- [x] 1.10 OG images + static fallbacks ≤ 300 KB; P-LINK-b green (FR-LINK-004, FR-LINK-005, FR-LINK-011)
- [x] 1.10 `ShareSheet` and `wa.me` builders with length checks (FR-LINK-006, FR-LINK-007, FR-LINK-009)
- [x] 1.5 (A) `/api/ghost-link` and `/api/ghost-link/verify` (FR-GHOST-001, FR-GHOST-003…006, FR-GHOST-009)
- [ ] 1.10 A real WhatsApp preview renders on Android and iPhone with fresh tokens — open: needs real Android and iPhone devices
- [x] G6 baselines captured in `docs/og-snapshots/` (10 cards; fixtures via `pnpm og:fixtures`, spec-decisions #52)
- [ ] 1.11 E2E-05 and E2E-07 green on the preview — open: needs a preview deployment
- [x] (P1) Contact Picker label stored locally (FR-LINK-008)

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #10: unwanted-contact reports use the public token, handled in `safety-consent`.
- Runbook `docs/runbooks/whatsapp-preview.md` covers broken previews (test with new tokens; WhatsApp caches per URL).
