# ADR-004: The privacy architecture (six layers)

- **Status:** Accepted, 2026-12-02
- **Owner:** A
- **Spec:** §4.5 D5, §15.3, §15.4

## Context

The product's central promise is "your ghost's name never leaves your phone". A single rule ("don't send it") would fail silently the first time someone adds a field, a log line or an analytics property. The promise has to be enforced by structure and tests, and stated honestly: the app never transmits anything from the ghost store, and no server field is designed to hold it.

## Decision

Six independent layers:

1. **The schema has nowhere to put it.** No ghost-name, phone or free "note" column; a text/jsonb column allowlist derived from §15.3; guard G1 blocks migrations that break it.
2. **One local module, one branded type.** `apps/web/src/lib/ghosts/` is the only code touching ghost data (IndexedDB); values are `LocalOnly<T>`; contracts are declared deeply not containing it.
3. **One network chokepoint** (`apps/web/src/lib/api.ts`) with a runtime taint check against every stored name token, number and friend label.
4. **Redaction for the AI** (`{friend}` placeholder, chips, a 160-character memory hint), the "What leaves your phone" preview and a server-side `422 pii_detected` re-check.
5. **Names travel only in URL fragments** (`#f=` for the curser's name, `#k=` for game keys) and local storage. Messages to the ghost are built on the device.
6. **Tests:** P-PRIV-a…f and the canary E2E (E2E-04) that records every request and Realtime frame across the whole loop.

Catch-up games are end-to-end encrypted (AES-GCM; key in `#k=` and IndexedDB).

## Consequences

- A regression has to get past the type system, ESLint, the runtime chokepoint, the guards and the canary.
- Anyone with a full `/g/` link (including `#k=`) can read that room; this is documented, rooms expire after 7 days and keys are per room.
- Clearing browser data loses ghost names, labels and room keys. This is accepted for the MVP.
- New personal fields need a §15.3 row and an allowlist entry first, which slows features that want more data. That friction is intended.
