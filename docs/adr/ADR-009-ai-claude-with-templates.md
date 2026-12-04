# ADR-009: AI drafting via the Claude API, with templates

- **Status:** Accepted, 2026-12-02
- **Owner:** C
- **Spec:** §4.5 D10, §5.5, §14, `docs/spec-decisions.md` #2–#3

## Context

The hardest moment in the product is the first line to someone you drifted from. Good AI openers help, but the AI must never see the ghost's name, never become a dependency, never threaten or guilt, and never cost more than about $20 a month at MVP scale.

## Decision

- Server-side only (`/api/draft`), model **`claude-opus-5-5`** with `effort: "low"` set explicitly, structured output via `messages.parse` and a Zod schema, a frozen cached system prompt, and server-side refusal fallbacks. Always check `stop_reason`.
- Input is **redacted on the device**: `{friend}` placeholder plus chips and a ≤ 160-character memory hint; a server PII re-check returns `422 pii_detected`.
- Exactly 3 openers (tones `warm` / `funny` / `nostalgic`, 40–280 characters), each checked by a deterministic validator; failing slots are filled from a **template deck** (at least 5 per language).
- `DRAFT_MODE` = `live` | `mock` | `off`; 6 s timeout → templates.
- Limits: 8 per player per hour and 20 per day, 2,000 per day globally, plus a Console monthly spend cap of $20.
- Never log request or response bodies.

## Consequences

- The product works fully without AI (templates), so outages and spend caps degrade gracefully (runbook `ai-down.md`).
- E2E and previews run in `mock` mode: deterministic and free.
- The README discloses: "Optional AI drafting uses the Anthropic API under its terms; the app works without it."
- Amazon Bedrock is a drop-in alternative (`AI_PROVIDER=bedrock`) if AWS billing is preferred.
