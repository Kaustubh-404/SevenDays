# Design Document: `ai-opener-drafting`

## Overview

The draft is a total function: whatever happens to the model, the player gets three valid openers. The device
builds the request from chips and a memory redacted to `{friend}`, shows it under "What leaves your phone", and
sends it through `lib/api.ts`. The route re-checks for personal data, applies the limits, then either calls
Claude (`live`), returns fixtures (`mock`) or goes straight to templates (`off`). Every model opener passes a
deterministic validator; any that fail are swapped for templates. The name goes back in on the device when the
player picks an opener.

Steering that applies: #[[file:.kiro/steering/ai-drafting.md]] (model, prompt, validator, fallbacks),
#[[file:.kiro/steering/privacy.md]] (redaction, What leaves your phone),
#[[file:.kiro/steering/voice-and-copy.md]] (banned terms, tone).

## Architecture

```mermaid
flowchart TD
  A["DraftStep on the device<br/>buildDraftPayload: name → {friend}"] --> P["PayloadPreview<br/>exact JSON"]
  A --> C["lib/api.ts → POST /api/draft"]
  C --> Z["strict Zod + containsPii<br/>(422 pii_detected)"]
  Z --> L["per player: 8/h, 20/day"]
  L --> D{"DRAFT_MODE"}
  D -->|mock| M["mockOpeners<br/>deterministic"]
  D -->|off| S["assembleOpeners<br/>templates"]
  D -->|live| G["global DRAFT_DAILY_CAP"]
  G --> K["callOpenerModel<br/>claude-opus-5-5, effort low, 6 s"]
  K --> S
  M --> R["DraftResponse<br/>mode + 3 openers"]
  S --> R
  R --> X["DraftCard → restoreOpener<br/>name back in on the device"]
```

A double tap with identical input is served from a 10-minute in-memory dedupe before the quota is charged;
"Try other words" sends a `regen` counter that varies the key and the template choice and is never sent to the
model (spec decision #46).

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `buildDraftPayload`, `redactMemory`, `draftPayloadPreview`, `firstNameOf`, `restoreOpener` | `packages/privacy/src/redact.ts` | Redaction to `{friend}` (also local labels and runs of ≥ 5 digits from the ghost's number: spec decision #37) and re-insertion |
| `DraftRequest`, `DraftResponse`, `Opener`, `OpenersSchema` | `packages/contracts/src/draft.ts` | Strict request with no field for a name or number; exactly 3 openers |
| `DRAFT_TONES`, `OPENER_MIN`, `OPENER_MAX`, `OPENER_MAX_WITH_LINK` | `packages/contracts/src/draft.ts` | `warm`, `funny`, `nostalgic`; 40, 280, 230 (spec decision #2) |
| `DraftStep`, `PayloadPreview`, `DraftCard` | `apps/web/src/features/curse/DraftStep.tsx` | Chips, the exact payload before sending, three cards, pick → edit |
| Draft route | `apps/web/src/app/api/draft/route.ts` | `maxDuration` 30 s; PII re-check; node must be `summoned` or `rewound` (or demo); limits; modes; dedupe |
| `callOpenerModel` | `apps/web/src/lib/server/ai.ts` | `@anthropic-ai/sdk` `beta.messages.parse` with a Zod output format, `claude-opus-5-5`, `effort: "low"`, cached system prompt, no tools; maps `stop_reason` and errors to a result kind |
| `OPENER_SYSTEM_PROMPT_V1`, `buildOpenerUserTurn` | `packages/copy/src/prompt.ts` | Frozen prompt, byte-identical to `packages/copy/src/prompts/opener.v1.md` |
| `validateOpener`, `assembleOpeners`, `mockOpeners` | `packages/copy/src/opener-validator.ts` | Deterministic validator (§14.6), assembly with template swaps, mock fixtures |
| `BANNED_OPENER`, `findBanned` | `packages/copy/src/banned.ts` | Banned opener terms per language |
| `TEMPLATES`, `templatesFor` | `packages/copy/src/templates.ts` | The fallback deck (§14.7), 6 per language, chosen by language and tone |
| `DRAFT_LIMITS` | `packages/copy/src/draft-limiter.ts` | Pure model of the limits (8/h, 20/day, 2,000/day) that P-AI-c checks |
| `enforceLimits`, `per` | `apps/web/src/lib/server/rate-limit.ts` | The real, Postgres-backed limits |
| Environment | `apps/web/src/lib/server/env.ts` | `ANTHROPIC_API_KEY` (server only), `DRAFT_MODE` (`live`/`mock`/`off`, default `mock`), `DRAFT_DAILY_CAP` (2,000), `DRAFT_USER_HOURLY` (8), `DRAFT_USER_DAILY` (20) |
| Prompt eval | `scripts/eval-prompt.ts` (`pnpm eval:prompt`) | Checks the frozen prompt against fixed fixtures before a version bump |

## Data Models

No table of its own. The request carries `nodeId`, `lang`, `vibe`, `howWeKnew`, `gap`, an optional redacted
`memory` (≤ 160 characters), `includeCandleLink` and an optional `regen`; **no name or number field**. The model
sees the chips and the redacted memory only, never `nodeId` or `regen`. The response is `mode`, exactly 3
`openers` and `remainingThisHour`; each opener has `id`, `text`, `tone`, `language` and `source` (`ai`,
`template`, `mock`, `cached`).

Server state: `rate_limits` rows keyed `draft:p:<player>`, `draft:pd:<player>` and `draft:global`; `events`
rows `draft_ok` / `draft_template` with `meta.lang` only. Bodies are never logged; the route logs request ID,
outcome, latency and token usage.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is checked by fast-check
tests that run 200 cases on every commit (G3) and 20,000 nightly (G4 deep tier).*

### Property P-AI-a: Drafting is total
*For any* model output, including malformed JSON, a refusal and a 6 s timeout, the draft function returns 3
schema-valid openers or 3 template openers, never an error to the UI.
**Validates: FR-AI-004, FR-AI-006** · `packages/copy/test/opener-assemble.prop.test.ts`

### Property P-AI-b: Every shown opener passes the validator
*For any* model output, every shown opener contains `{friend}`, is 40–300 characters, carries a tone in
{`light`, `warm`, `funny`}, and passes the validator (no URL, phone number, guilt, threat, death or religious
term). Spec decision #2 overrides this wording and the tests apply the decided rules: tones `warm`, `funny`,
`nostalgic`; `{friend}` at most once; 40–280 characters, 230 with a candle link.
**Validates: FR-AI-004, FR-AI-005** · `packages/copy/test/templates.prop.test.ts`,
`packages/copy/test/opener-validator.test.ts`

### Property P-AI-c: Drafting limits hold
*For any* sequence of calls, drafting stays within ≤ 10 requests per player per hour and ≤ 2,000 per day
globally. The test checks the stricter decided limits: 8 per rolling hour and 20 per rolling day per player
(spec decision #3).
**Validates: FR-AI-007** · `packages/copy/test/draft-limiter.prop.test.ts`

### Property P-PRIV-b: Redaction round-trips
*For any* name and memory chips, the payload contains `{friend}` and never the name, and re-insertion restores
the name exactly. Shared with `privacy-guard`.
**Validates: FR-AI-002, FR-AI-008** · `packages/privacy/test/redact.prop.test.ts`

## Error Handling

| Code / outcome | HTTP | When | User sees |
|---|---|---|---|
| `pii_detected` | 422 | The memory holds a long digit run, an email or a URL | "That looks like a number, email or link. We stripped it to protect you." |
| `illegal_transition` | 422 | The node is not `summoned` or `rewound` (and not a demo node) | "That step isn't available right now." |
| `rate_limited` | 429 | Over 8 per hour or 20 per day for this player | "Too much static. Try again in a bit." |
| `mode: "template"` | 200 | `DRAFT_MODE=off`, no key, refusal, `max_tokens`, unparsed output, 6 s timeout, API error, global cap spent, or an abusive memory (the model is skipped) | 3 templates, each badged "offline draft" (CP-AI-04), under "The drafting helper is resting. Here are some starters." |

Model openers that fail the validator are replaced one by one with templates; if none survive, the response
mode is `template`. The runbook for an outage is `docs/runbooks/ai-down.md` (switch to `DRAFT_MODE=off`).

## Testing Strategy

- **Properties**: P-AI-a, P-AI-b, P-AI-c (`packages/copy/test/`), P-PRIV-b (`packages/privacy/test/`).
- **Unit**: `packages/copy/test/opener-validator.test.ts`, `packages/copy/test/templates.test.ts`,
  `packages/copy/test/prompt.test.ts` (the TS prompt equals `opener.v1.md`; FR-AI-003),
  `packages/copy/test/banned.test.ts`, `packages/privacy/test/redact.test.ts`.
- **Integration**: `supabase/tests/draft-cap.int.test.ts` (FR-OPS-004, FR-AI-007).
- **Prompt eval**: `pnpm eval:prompt` before each prompt version bump (needs the paid API key).
- **E2E**: E2E-26 AI off (`e2e/ai-off.spec.ts`): with `DRAFT_MODE=mock` the openers are the fixed mock set,
  badged "test draft"; with `DRAFT_MODE=live` and no key they are templates labelled "offline draft". E2E-04
  privacy canary includes drafting (`e2e/privacy-canary.spec.ts`).
- Policy: `docs/guidelines/ai-prompt-policy.md`.
- Every test file starts with `// Validates: FR-…, P-…`; `pnpm trace:check` (G7) fails on unknown IDs.
