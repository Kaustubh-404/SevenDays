# Module: `ai-opener-drafting`

| Field | Value |
|---|---|
| Owner | C |
| Priority | P0 |
| Depends on | 2 (`privacy-guard`) |
| Branch | `mod/ai-opener-drafting` |
| Code | `apps/web/src/app/api/draft/route.ts`, `apps/web/src/lib/server/ai/` (client, validator, modes), `packages/privacy/src/redact.ts`, `packages/copy/src/prompts/opener.v1.md`, `packages/copy/src/templates.ts`, `packages/contracts/src/draft.ts`, `apps/web/src/components/ai/` (`DraftCard`, `PayloadPreview`) |
| Spec | §5.5, §10.5.2, §14, §16.9 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-AI-001 | With a ghost named and chips picked, request 3 openers via `POST /api/draft` | M | P0 |
| FR-AI-002 | Replace the ghost's name and name-like tokens with `{friend}` on the device; show the exact payload | M | P0 |
| FR-AI-003 | Claude API server-side only (`claude-opus-5-5`, effort low, structured output); key never on the client | M | P0 |
| FR-AI-004 | Exactly 3 openers, length-bounded, each with a tone, in the requested language | M | P0 |
| FR-AI-005 | Validator: no URLs, phone numbers, guilt, threats, death, religious or black-magic terms; failures → templates | M | P0 |
| FR-AI-006 | On failure, 6 s timeout, refusal or spent budget: 3 labelled templates within 200 ms | M | P0 |
| FR-AI-007 | Rate limits per player and a global daily cap | M | P0 |
| FR-AI-008 | Re-insert the name locally on pick; the player edits freely before sending | M | P0 |
| FR-AI-009 | `DRAFT_MODE=mock` returns deterministic fixtures | M | P0 |
| FR-OPS-004 | Monthly spend cap on the API key and a global daily draft cap | M | P0 |

FR-AI-010 (the "cached example" label on `/demo`) lives in `demo-mode`.

## 2. Design summary

- Client: `packages/privacy/src/redact.ts` turns the ghost name and typed names into `{friend}`; the request carries only the placeholder plus chips (relationship, time apart, one memory hint ≤ 160 chars, language, tone). `PayloadPreview` shows the exact JSON (FR-PRIV-008).
- Route: `apps/web/src/app/api/draft/route.ts`, `maxDuration` 30 s, strict Zod request schema from `packages/contracts/src/draft.ts`; server-side PII re-check returns `422 pii_detected`.
- Model call: `@anthropic-ai/sdk`, `messages.parse` with a Zod output schema, `output_config.effort: "low"`, `stop_reason` checked; no tools; frozen system prompt versioned in `packages/copy/src/prompts/opener.v<N>.md`.
- Validator: `apps/web/src/lib/server/ai/validate.ts` (deterministic, §14.6); failing openers are swapped for templates.
- Fallback deck: `packages/copy/src/templates.ts`, 5 per language; returned with `mode: "template"` (badge "offline draft").
- Modes: `DRAFT_MODE=live|mock|off`; mock returns fixtures for tests and previews; off = templates only (runbook `ai-down.md`).
- Limits: per player 8/h and 20/day, global `DRAFT_DAILY_CAP` 2,000 (spec decision #3), via the shared rate limiter.
- Never log bodies; the key lives only in `ANTHROPIC_API_KEY` on the server.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-AI-a | The draft function is total: 3 valid openers or 3 templates, never an error, incl. refusal and 6 s timeout | `packages/copy/test/opener-assemble.prop.test.ts` |
| P-AI-b | Every shown opener passes the validator (length, tone, no URL / phone / guilt / threat / death / religious term) | `packages/copy/test/templates.prop.test.ts`, `packages/copy/test/opener-validator.test.ts` |
| P-AI-c | Drafting limits hold per player and globally | `packages/copy/test/draft-limiter.prop.test.ts` |
| P-PRIV-b | Redaction round-trips: payload has `{friend}`, never the name; re-insertion restores it exactly | `packages/privacy/test/redact.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-26 | AI off: with `DRAFT_MODE=mock` and with no key, openers are templates labelled "offline draft" |
| E2E-04 | Privacy canary includes AI drafting (with `privacy-guard`) |

## 5. Tasks

- [x] 1.9 Write this module doc (P-AI-a…c, P-PRIV-b named)
- [x] 1.9 Draft request/response contracts and redaction (FR-AI-001, FR-AI-002, FR-AI-008)
- [x] 1.9 `/api/draft` with the SDK call, structured output, `stop_reason` handling (FR-AI-003, FR-AI-004)
- [x] 1.9 Prompt v1 + versioned file; deterministic validator (FR-AI-005)
- [x] 1.9 Template deck, 6 s timeout, refusal path, mock and off modes (FR-AI-006, FR-AI-009)
- [ ] 1.9 Rate limits + global daily cap; Console spend limit set and screenshotted (FR-AI-007, FR-OPS-004) — open: per-player limits and the global cap are in /api/draft; the Console spend limit and its screenshot need the real API account
- [ ] 1.9 P-AI-a…c and P-PRIV-b green; p50 draft ≤ 6 s — open: P-AI-a…c and P-PRIV-b are green; p50 ≤ 6 s has not been measured against the live API
- [ ] `pnpm eval:prompt` run on the fixture outputs before each prompt version bump — open: scripts/eval-prompt.ts exists, but no run is recorded (it needs the paid API key)
- [ ] E2E-26 green on a preview without the key (§18.5 item 5) — open: needs a preview deployment

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #2: tones `warm`, `funny`, `nostalgic`; `{friend}` at most once; length 40–280 chars (230 with a candle link). This overrides the FR-AI-004 and P-AI-b wording.
- Spec decision #3: 8/h and 20/day per player (stricter than FR-AI-007's 10/h), global 2,000/day.
- Policy: `docs/guidelines/ai-prompt-policy.md`.
