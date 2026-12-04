---
inclusion: always
---

# Privacy (mandatory on every change)

The promise: **your ghost's name never leaves your phone.**

## The rules

1. Ghost names, memory notes and pass-recipient labels are `LocalOnly<T>` (`packages/privacy`). Only
   `apps/web/src/lib/ghosts/` reads or writes them, and they never cross `apps/web/src/lib/api.ts`.
2. Every request is a strict Zod schema that rejects unknown keys. No request type has a name or phone field.
3. The AI gets the `{friend}` placeholder plus chips, never free text. Redaction happens on the device; the
   server re-checks and returns `422 pii_detected`.
4. No contacts or phone numbers on the server. Sharing is `wa.me`, Web Share, copy or `sms:`, built on the device.
5. Server data is limited to the spec §15.3 inventory. A new personal field needs a §15.3 row **before** the
   migration, then an entry in `scripts/guards/column-allowlist.json`.
6. Everything in The Haunt is bonds-only (RLS). No public reads except aggregates (`stats`, `/api/chain`).
7. Catch-up game content is end-to-end encrypted; the key travels only in the `#k=` URL fragment.
8. No third-party analytics SDKs. First-party counters only; `events.meta` is a closed whitelist.
9. Never paste real people's names or numbers into code, fixtures, prompts, logs or commits. Use the
   fictional fixtures ("Riya", "Meera 🌸", "98765 43210", the canary "Zq Canary Ghostname").

Never log request bodies: route, status, latency and a request ID only.

## Before you finish any change, check

- [ ] Nothing from the ghost store reaches a body, URL, header or Realtime frame.
- [ ] New server fields are in §15.3 and the column allowlist, with a reason.
- [ ] Haunt reads are bonds-only; no `using (true)` RLS except on `stats`.
- [ ] No GET route writes.
- [ ] No request bodies in logs; no real people's data in fixtures.

Guards that will catch you: G1 (`privacy-scan.mjs`, `migration-pii-check.mjs`) and the canary E2E (E2E-04).

Full guideline: #[[file:docs/guidelines/privacy.md]]
