# Module: `privacy-guard`

| Field | Value |
|---|---|
| Owner | A |
| Priority | P0 |
| Depends on | 1 (`curse-chain-core`) |
| Branch | `mod/privacy-guard` |
| Code | `packages/privacy/src/` (`LocalOnly<T>`, `redact`, `payloadScanner`, `fixtures/`), `apps/web/src/lib/api.ts`, `apps/web/src/lib/ghosts/`, `apps/web/src/app/about/`, `scripts/guards/privacy-scan.mjs`, `scripts/guards/migration-pii-check.mjs` |
| Spec | §5.16, §14.3, §15.3, §15.4, §19.3 (G1) |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-PRIV-001 | Ghost names, numbers, pass labels and room keys live only in IndexedDB, typed `LocalOnly<T>` | M | P0 |
| FR-PRIV-002 | Every client request goes through `lib/api.ts`, which refuses `LocalOnly` values and registered local names | M | P0 |
| FR-PRIV-003 | No server column can hold a ghost name or phone; PII-looking migrations are blocked (G1) | M | P0 |
| FR-PRIV-004 | The curser's name only in `#f=`, the game key only in `#k=` | M | P0 |
| FR-PRIV-005 | `events.meta` keys whitelisted (`channel`, `lang`, `game_kind`, `step`, boolean `found`); no free text | M | P0 |
| FR-PRIV-006 | Never log request bodies (route, status, latency, request ID only) | M | P0 |
| FR-PRIV-007 | `/about#privacy` lists what leaves the phone, what is stored, for how long | M | P0 |
| FR-PRIV-008 | "What leaves your phone" shows the exact draft request JSON before sending | M | P0 |
| FR-OPS-006 | Client errors and server 5xx go to an error log with a request ID, no personal data | S | P0 |

FR-PRIV-009 (Delete my Haunt) lives in `haunt-profiles-bonds`.

## 2. Design summary

- Layer 1, schema: no ghost/phone/note column anywhere; `scripts/guards/migration-pii-check.mjs` checks `supabase/migrations/*.sql` against `scripts/guards/column-allowlist.json` (derived from §15.3).
- Layer 2, one local module: `apps/web/src/lib/ghosts/` is the only reader/writer of the `ghosts`, `labels`, `localNodeIds`, `roomKeys`, `pendingEvents` stores (via `idb`). Values are `LocalOnly<T>` from `packages/privacy/src/localOnly.ts`; contract request types are declared deeply free of `LocalOnly`, so passing one is a compile error.
- Layer 3, the chokepoint: `apps/web/src/lib/api.ts` serialises each body, runs `packages/privacy/src/payloadScanner.ts` against every ghost token (3+ letters, case-insensitive, Unicode), every stored number (last 7+ digits) and every friend label, and blocks with `privacy_block` logged locally only.
- ESLint (`eslint.config.mjs`): `lib/api.ts` ↔ `lib/ghosts` imports forbidden both ways; `idb` only inside `lib/ghosts`; `fetch(` only in `lib/api.ts` on client paths.
- Layer 4, redaction for the AI: `packages/privacy/src/redact.ts` (owned with `ai-opener-drafting`); the `PayloadPreview` component shows the exact JSON (FR-PRIV-008).
- Layer 5, fragments: `#f=` and `#k=` are read on the client only; share builders in `apps/web/src/lib/share/`.
- Layer 6, tests: P-PRIV-a…d plus the canary E2E (E2E-04) recording every request and Realtime frame.
- Event meta whitelist: Zod schema in `packages/contracts/src/events.ts` plus the route check (spec decision #4).
- Logging: `apps/web/src/lib/server/log.ts` writes route, status, latency and request ID only (FR-PRIV-006, FR-OPS-006).
- `/about#privacy`: `apps/web/src/app/about/page.tsx`, text from `packages/copy`.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-PRIV-a | No `LocalOnly` value appears in any serialised payload (body, URL, headers) for any action sequence | `packages/privacy/test/privacy-a.prop.test.ts` |
| P-PRIV-b | Redaction round-trips: `{friend}` out, exact name back in (shared with `ai-opener-drafting`) | `packages/privacy/test/redact.prop.test.ts` |
| P-PRIV-c | `#f` / `#k` values never reach any server-received path, query or body | `packages/privacy/test/fragment.prop.test.ts` |
| P-PRIV-d | `events.meta` holds only whitelisted keys with enum or boolean values | `packages/privacy/test/events.prop.test.ts` |

Later: P-PRIV-e (ciphertext-only moves) in `game-engine`; P-PRIV-f (EXIF-free images) in `memory-wall`.

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-04 | Privacy canary: unique ghost name + memory through the whole loop; it appears in no request body, URL or header |

## 5. Tasks

- [ ] 0.5 `docs/guidelines/privacy.md` reviewed by all three developers — open: needs sign-off from the developers; no review is recorded
- [x] 0.5 Guard G1 smoke-tested: a migration adding `ghost_name text` is blocked once (FR-PRIV-003)
- [x] 1.6 `LocalOnly<T>` brand and the deep "no LocalOnly" contract type (FR-PRIV-001)
- [x] 1.6 `lib/ghosts` IndexedDB stores (FR-PRIV-001)
- [x] 1.6 `lib/api.ts` chokepoint + payload scanner + blocked-request message (FR-PRIV-002)
- [x] 1.6 Event meta whitelist in contracts and route (FR-PRIV-005)
- [x] 1.6 P-PRIV-a…d green (fast tier)
- [x] Body-free logging helper and error log with request IDs (FR-PRIV-006, FR-OPS-006) (server: lib/server/handler.ts; client: lib/error-report.ts → `POST /api/client-error`, no free text: spec-decisions #50)
- [x] `/about#privacy` page copy (FR-PRIV-007)
- [ ] 1.11 E2E-04 canary green on the preview — open: needs a preview deployment
- [ ] Day 2 privacy review of `main` against `privacy.md` — open: human review; not done or recorded

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #4: the event type list and the public `POST /api/events` whitelist.
- The honest scope (§15.4): the app never transmits the ghost store; it can't stop a user typing a name into a different field after bonding.
