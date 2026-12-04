---
inclusion: fileMatch
fileMatchPattern: ["apps/web/src/app/api/draft/**", "apps/web/src/lib/server/ai.ts", "packages/copy/src/prompts/**", "packages/copy/src/prompt.ts", "packages/copy/src/templates.ts", "packages/copy/src/opener-validator.ts", "scripts/eval-prompt.ts"]
---

# AI opener drafting

The AI writes three first lines to a ghost; the user always edits and sends them personally. The AI is an
assistant, never a dependency: the product works fully on templates.

- **In force** (spec decisions #2, #3): tones `warm` / `funny` / `nostalgic`; `{friend}` at most once;
  40–280 characters (≤ 230 with a candle link); 8 drafts per player per hour and 20 per day; 2,000 a day globally.
- **Server-side only.** The key never reaches the client. Always check `stop_reason`; on refusal, max tokens
  or a null parse, fill the missing slots from templates. Never surface model errors to the user.
- **Prompts are versioned** as `packages/copy/src/prompts/opener.v<N>.md`. A new version is a new file; never
  edit a shipped one. Run `pnpm eval:prompt` against the 12 fixtures before shipping.
- **The deterministic validator** runs after the model and replaces any opener that is too long, has digits,
  URLs or handles, guilt, threats, death or superstition language, mentions the app (unless the chip is on),
  is in the wrong script, or is a near-duplicate.
- `DRAFT_MODE`: `live` (production), `mock` (tests, previews, offline demo), `off` (templates only).
- **Never log bodies:** latency, token counts, `stop_reason`, validator pass count and mode only.

Full guideline: #[[file:docs/guidelines/ai-prompt-policy.md]]
