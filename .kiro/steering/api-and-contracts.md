---
inclusion: fileMatch
fileMatchPattern: ["packages/contracts/**", "apps/web/src/app/api/**", "apps/web/src/lib/api.ts", "apps/web/src/lib/server/**"]
---

# API routes and contracts

## Route shape (every `/api/*` write)

```
POST → strict Zod parse (packages/contracts) → auth (anonymous session) → rate limit
     → load state → pure reducer(state, event, { now, actor }) → write (service role, lib/server)
     → perform effects → respond with the contract type, or { code: ErrorCode }
```

- `clientEventId` makes curse POSTs idempotent; a duplicate replays the stored result.
- Errors are `ErrorCode` values from `packages/contracts/src/errors.ts`, returned unchanged.
- GET routes and OG images never write (ADR-005).
- Log route, status, latency and request ID. Never the body.

## Contracts

- Every request, response and Realtime message is a Zod schema in `packages/contracts/src/`.
- Changes are **additive** once other modules build on them; announce them to the team.
- A new key in `packages/contracts` needs an explicit review comment from owner A.
- A field named like personal data fails G1 unless it is on the allowlist (`displayName`, handle fields).
- Route inventory and samples: `packages/contracts/test/`; contract tests: `supabase/tests/routes.contract.test.ts`.

## Client side

- `apps/web/src/lib/api.ts` is the only client `fetch(`. It scans every outgoing body and URL for
  ghost-store tokens and blocks the request ("This would have sent a private name, so we stopped it.").
- Handles are public identifiers and are exempt from the scan only in their slots (spec decision #45).

Related ADRs: #[[file:docs/adr/ADR-004-privacy-architecture.md]] #[[file:docs/adr/ADR-005-get-never-mutates.md]]
