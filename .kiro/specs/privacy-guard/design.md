# Design Document: `privacy-guard`

## Overview

Privacy is enforced in layers, so that one mistake is never enough to leak a name. The schema can't hold one
(G1). One device module owns the private stores. One network module scans every request against those stores
and refuses a hit. Names that must travel ride in URL fragments, which browsers never send. The AI request is
redacted on the device and shown to the player before it goes. Server logs carry no bodies.

Steering that applies: #[[file:.kiro/steering/privacy.md]] (what may leave the device),
#[[file:.kiro/steering/api-and-contracts.md]] (all client calls go through `lib/api.ts`),
#[[file:.kiro/steering/database.md]] (no name or phone column).

## Architecture

```mermaid
flowchart LR
  subgraph Device
    S[("lib/ghosts<br/>IndexedDB stores")] -->|hydrateRegistry| R["registry<br/>name, phone, memory, label, key"]
    UI["features and components"] -->|"save / read"| S
    UI -->|"api.post(path, body)"| A["lib/api.ts<br/>scanPayload"]
    R --> A
    A -->|hit| B["privacy_block<br/>logged locally only"]
  end
  A -->|clean| H["/api/* route()<br/>strict Zod"]
  H --> D[("Postgres<br/>no name or phone column")]
  H --> L["log line: rid, route, status, ms"]
```

The ESLint rules and the G1 code scan keep this shape: `lib/api.ts` and `lib/ghosts` never import each other,
`idb` is imported only inside `lib/ghosts`, and client code calls `fetch` only from `lib/api.ts`. Both talk
to the registry in `packages/privacy`, never to each other.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `LocalOnly<T>`, `localOnly`, `revealLocal`, `NoLocalOnly<T>` | `packages/privacy/src/local-only.ts` | The brand and the deep "no LocalOnly" type that request types are declared with |
| `registerSecret`, `secretTokens` | `packages/privacy/src/registry.ts` | Local-name registry; name tokens of 3+ letters, phone runs of 7+ digits |
| `scanPayload`, `payloadVariants` | `packages/privacy/src/scanner.ts` | Scans a serialised path and body against every registered token, case-insensitive, Unicode |
| `guardRequest`, `serialiseBody` | `packages/privacy/src/chokepoint.ts` | Typed guard for one outgoing request |
| `buildShareUrl`, `parseFragment`, `serverVisible`, `stripFragment` | `packages/privacy/src/fragment.ts` | `#f=` / `#k=` builders and the part of a URL a server can see |
| `redactMemory`, `buildDraftPayload`, `draftPayloadPreview`, `restoreOpener` | `packages/privacy/src/redact.ts` | AI redaction (owned with `ai-opener-drafting`) |
| Fixtures (`NAME_FIXTURES`, `PHONE_FIXTURES`, `CANARY`, `MEMORY_FIXTURES`) | `packages/privacy/src/fixtures/index.ts` | Names, numbers and the canary for the properties and E2E-04 |
| `api`, `PrivacyBlockedError` | `apps/web/src/lib/api.ts` | The only client network path; returns `privacy_block` on a hit |
| Ghost stores (`saveGhost`, `saveLabel`, `saveRoomKey`, `hydrateRegistry`, …) | `apps/web/src/lib/ghosts/index.ts` | The only reader/writer of IndexedDB (via `idb`) |
| `withNameFragment`, `readFragment` | `apps/web/src/lib/share/index.ts` | Appends `#f=`; reads `#f` / `#k` from `location.hash` on the client |
| `route()` | `apps/web/src/lib/server/handler.ts` | Wraps every route; logs request ID, route, status and latency only |
| `reportClientError`, `installErrorReporter` | `apps/web/src/lib/error-report.ts` | Client errors to `POST /api/client-error` with no free text (spec decision #50) |
| Client error route | `apps/web/src/app/api/client-error/route.ts` | Logs the report with its own request ID; contract `ClientErrorReport` in `packages/contracts/src/ops.ts` |
| `EventMeta`, `EVENT_META_KEYS`, `ClientEventRequest` | `packages/contracts/src/events.ts` | Meta whitelist; public `POST /api/events` (`apps/web/src/app/api/events/route.ts`) accepts only `tape_opened`, `bot_game`, `demo_complete` (spec decision #4) |
| `PayloadPreview` | `apps/web/src/features/curse/DraftStep.tsx` | "What leaves your phone": the exact draft JSON, read-only, before sending |
| `/about#privacy` | `apps/web/src/app/about/page.tsx`, `apps/web/src/features/about/AboutPage.tsx` | The disclosure; copy from `packages/copy` |
| G1 schema | `scripts/guards/migration-pii-check.mjs`, `scripts/guards/column-allowlist.json` | Fails a migration that adds a PII-looking column or an unlisted text/json column |
| G1 code | `scripts/guards/privacy-scan.mjs`, `scripts/guards/privacy-allowlist.json` | Chokepoint import closure, network egress, IndexedDB location, contract field names |
| ESLint | `eslint.config.mjs` | Import bans between `lib/api.ts` and `lib/ghosts`; `idb` only in `lib/ghosts` |

## Data Models

- **Device**: IndexedDB database `seven-days` with stores `ghosts` (key `nodeId`), `labels` (`inviteId`),
  `localNodeIds` (`nodeId`), `roomKeys` (`roomId`), `pendingEvents` (`clientEventId`), plus the `spreadCache`
  and `hauntCache` read caches. Names, numbers and memories in `ghosts` and labels in `labels` are registered
  with the scanner on start (`hydrateRegistry`); a bond's display name saved via "Send them a tape" is stored
  `knownToServer` and not registered (spec decision #45).
- **Server**: **no name or phone column anywhere.** `players` has no name column; `ghost_links` stores no ghost
  identity (`supabase/migrations/0002_curse.sql`).
- `events.meta` is checked in the database as well as in Zod: only `channel`, `lang`, `game_kind`, `step` and
  `found`; `found` must be a JSON boolean; each string ≤ 32 characters (`0002_curse.sql`).
- Fragments: `#f=` holds a display name of at most 30 characters (`withNameFragment`); reads are capped at 64.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier).*

### Property P-PRIV-a: No LocalOnly value on the wire
*For any* sequence of UI actions against an instrumented `fetch`, with names in Unicode, Devanagari, emoji and
phone-like strings, no `LocalOnly` value appears in any serialised network payload (body, URL, headers).
**Validates: FR-PRIV-001, FR-PRIV-002** · `packages/privacy/test/privacy-a.prop.test.ts`

### Property P-PRIV-b: Redaction round-trips
*For any* name and memory chips, the AI payload contains `{friend}` and never the name, and re-insertion
restores the name exactly. Shared with `ai-opener-drafting`; spec decision #36 fixes the numbering.
**Validates: FR-AI-002, FR-AI-008** · `packages/privacy/test/redact.prop.test.ts`

### Property P-PRIV-c: Fragments never reach the server
*For any* generated route plus fragment, the `#f` and `#k` values never appear in any server-received path,
query or body.
**Validates: FR-PRIV-004** · `packages/privacy/test/fragment.prop.test.ts`

### Property P-PRIV-d: Whitelisted event meta
*For any* event payload, `events.meta` contains only the whitelisted keys (`channel`, `lang`, `game_kind`,
`step`, and the boolean `found`) with enum or boolean values; no free text.
**Validates: FR-PRIV-005** · `packages/privacy/test/events.prop.test.ts`

P-PRIV-e (ciphertext-only moves) belongs to `game-engine`; P-PRIV-f (EXIF-free images) to `memory-wall`.

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `privacy_block` | none (the request is never sent) | `scanPayload` finds a registered token in the path or body | "This would have sent a private name, so we stopped it." |

The block is logged with `console.warn` on the device only, never remotely. Known limits, recorded as decisions:

- Name tokens shorter than 3 letters are neither redacted nor scanned (spec decision #38).
- A ghost named like an API word can block that player's draft request; it fails closed (spec decision #39).
- Handle slots (`/api/profile/<handle>`, `?handle=`, `?author=`, body keys `handle`, `handles`, `tagHandles`,
  `inviteeHandles`) are skipped, because handles are server-issued public identifiers (spec decision #45).
- The app never transmits the ghost store; it can't stop a player typing a name into another field after
  bonding (§15.4).

## Testing Strategy

- **Properties** (P-PRIV-a…d): fast-check in `packages/privacy/test/`.
- **Unit**: `scanner.test.ts`, `local-only.test.ts`, `redact.test.ts` (`packages/privacy/test/`),
  `apps/web/src/lib/error-report.test.ts`, `packages/contracts/test/schemas.test.ts`.
- **Integration**: `supabase/tests/rls-sweep.int.test.ts` (FR-PRIV-003) against local Supabase.
- **Guards**: G1 schema and code run in `pnpm guards` and pre-commit; the smoke test is recorded in
  `docs/guards/smoke-tests.md`.
- **E2E**: E2E-04 privacy canary (`e2e/privacy-canary.spec.ts`): a unique ghost name and memory run through the
  whole loop, AI drafting included, and appear in no request body, URL or header.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
