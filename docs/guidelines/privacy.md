# Privacy guideline (mandatory)

**Owner:** A · **Read before touching:** anything · **Summarises:** spec §15

The promise: **your ghost's name never leaves your phone.** Scoped honestly: the app never transmits anything from the ghost store, and no server field is designed to hold it. It can't stop someone typing a name into a different field (a Polaroid caption) after they've bonded.

## The 9 rules

1. **Ghost names, memory notes and pass-recipient labels are `LocalOnly<T>`** (from `packages/privacy`) and never cross `apps/web/src/lib/api.ts`. Only `apps/web/src/lib/ghosts/` reads or writes them (IndexedDB via `idb`).
2. **All requests are validated with strict Zod schemas that reject unknown keys** (`packages/contracts`). No request type has a field for a name or a phone number.
3. **The AI gets a placeholder plus chips, never free text.** The ghost's name becomes `{friend}` on the device; the memory hint is redacted and capped at 160 characters; the server re-checks and returns `422 pii_detected`.
4. **No contacts or phone numbers on the server.** Sharing goes through `wa.me`, Web Share, copy or `sms:`; messages to the ghost are built on the device.
5. **Server data is limited to:** anonymous IDs, timestamps, flags, the opt-in coarse city (shown only when ≥ 3 players share it), handles, costumes, epitaphs, and the Polaroids users chose to share with their bonds. The full inventory is spec §15.3; a new personal field needs a row there, with a reason, **before** the migration.
6. **Everything in The Haunt is bonds-only (RLS).** There are no public read paths except aggregates (`stats`, `/api/chain`'s anonymised projection).
7. **Catch-up game content is end-to-end encrypted.** The key lives in the URL fragment `#k=` and in IndexedDB; the server stores ciphertext (≤ 4 KB per move) and validates shape and phase order only.
8. **No third-party analytics SDKs.** Only first-party counters (`events`, `stats`) and Umami (cookieless). `events.meta` accepts only `channel`, `lang`, `game_kind`, `step` (enums) and `found` (boolean).
9. **Never paste real people's names or numbers into issues, chats, prompts, logs or fixtures.** Use the fictional fixtures (spec §18.4): "Riya", "आरव", "Meera 🌸", "98765 43210", the canary "Zq Canary Ghostname".

Also: never log request bodies (route, status, latency and a request ID only), and the curser's display name rides only in the `#f=` fragment.

## The six layers (spec §15.4)

| # | Layer | Where | What would catch a regression |
|---|---|---|---|
| 1 | **The schema has nowhere to put it.** No ghost-name, ghost-phone or free "note" column; text and jsonb columns come from an allowlist | `supabase/migrations/` | Guard G1 migration check |
| 2 | **One local module, one branded type.** `LocalOnly<T>`; contracts are declared deeply not containing it, so passing one is a compile error | `apps/web/src/lib/ghosts/`, `packages/privacy` | `tsc`, ESLint import fences |
| 3 | **One network chokepoint with a runtime taint check.** `lib/api.ts` serialises the body and blocks any ghost-name token (3+ letters, Unicode-aware), any stored number (last 7+ digits) and any friend label; shows "This would have sent a private name, so we stopped it." | `apps/web/src/lib/api.ts` | `P-PRIV-a`, `P-PRIV-b` |
| 4 | **Redaction for the AI** with the "What leaves your phone" preview and a server-side PII re-check | `packages/privacy/redact`, `/api/draft` | `P-PRIV-b`, `P-AI-*` |
| 5 | **Names travel only in URL fragments and local storage** (`#f=`, `#k=`); browsers never send fragments to servers or preview crawlers | share builders, `/t`, `/r`, `/g` | `P-PRIV-c` |
| 6 | **Tests that would catch a regression:** the P-PRIV properties and the **canary E2E** (E2E-04), which records every request URL, body, header and Realtime frame while running the whole loop with the ghost "Zq Canary Ghostname", `+91 99999 12345` | `packages/privacy`, `e2e/` | runs on every preview deploy |

Browser calls to Supabase are limited to auth, Realtime subscriptions and the signed-upload PUT (image bytes only).

## What guard G1 checks

Run locally with `node scripts/guards/privacy-scan.mjs` and `node scripts/guards/migration-pii-check.mjs` (both also run in pre-commit and CI; CI keeps the report as an artifact).

- **Static privacy scan:**
  - any `LocalOnly` symbol or `lib/ghosts` import reaching `apps/web/src/lib/api.ts`;
  - any `fetch(` in `apps/web/src` outside the chokepoint, `lib/server`, route handlers and server-only modules;
  - any new contract field in `packages/contracts/src` named like `name`, `phone`, `contact`, `ghost`, `email` or `address` that isn't on the allowlist (`displayName` and handle fields).
- **Migration PII check:**
  - fails any column named like `ghost|phone|contact|email|address|real_name|tel|mobile|note` unless allowlisted (`profiles.display_name`, `profiles.epitaph`, `reports.note`, `polaroids.caption`, `polaroids.alt`, `summons.title`);
  - fails any text or jsonb column not in `scripts/guards/column-allowlist.json`, which is derived from spec §15.3 and the §12 DDL. Adding to it needs the §15.3 row first.

## Reviewer checklist (every PR)

- [ ] No name, number or label from the ghost store on the wire (body, URL, headers, Realtime).
- [ ] New server fields are in spec §15.3 and the column allowlist, with a reason.
- [ ] Haunt reads are bonds-only; no `using (true)` RLS except on `stats`.
- [ ] No GET route writes.
- [ ] No request bodies in logs; no real people's data in fixtures.
