# AI prompt policy

**Owner:** C · **Read before touching:** `/api/draft`, prompts, templates · **Summarises:** spec §14

The AI writes three first lines to a ghost. The user always edits and sends them personally. The AI is an assistant, never a dependency: the product works fully on templates.

## Rules in force

`docs/spec-decisions.md` #2 and #3 override the wording of FR-AI-004 and FR-AI-007 (the detailed design in §14 wins):

| Topic | In force | Spec wording it replaces |
|---|---|---|
| Tones | `warm`, `funny`, `nostalgic` | FR-AI-004: `light`, `warm`, `funny` |
| `{friend}` | **at most once** per opener; often not at all | P-AI-b: "every opener contains `{friend}`" |
| Length | 40–280 characters; ≤ 230 with a candle link | FR-AI-004: 40–300 |
| Per-player limit | 8 an hour and 20 a day (`DRAFT_USER_HOURLY`, `DRAFT_USER_DAILY`) | FR-AI-007: 10 an hour (8 satisfies "≤ 10") |
| Global limit | 2,000 a day (`DRAFT_DAILY_CAP`), then templates only | unchanged |

## Model and call shape

- Model **`claude-opus-5-5`** via `@anthropic-ai/sdk` (`client.messages.parse`), server-side only. The key never reaches the client.
- `output_config: { effort: "low", format: zodOutputFormat(OpenersSchema) }`. The default effort is `medium`, so set `low` **explicitly**.
- `max_tokens` ≈ 4,000; top-level `cache_control: { type: "ephemeral" }` so the frozen system prompt caches.
- Don't send `temperature`, `top_p` or `thinking: { type: "disabled" }` (they return 400 on this model).
- Server-side refusal fallback on the beta namespace (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). If `parse` isn't exposed there, call `create` and validate with the same Zod schema.
- **Always check `stop_reason`.** On `refusal`, `max_tokens` or `parsed_output === null`, fill the missing slots from templates.
- Catch typed SDK errors most-specific first (`RateLimitError`, `APIConnectionError`, `APIStatusError` ≥ 500 → templates). Never surface model errors to the user.
- Optional provider: Bedrock (`AI_PROVIDER=bedrock`, model `anthropic.claude-opus-5-5`, client-side refusal middleware). Everything else is identical.

## The prompt

- Versioned as `opener.v<N>.md`. Keep one copy in `packages/copy/src/prompts/` (guard G2 scans that folder); spec §14.4 names `apps/web/src/app/api/draft/prompts/`, so import from the package rather than duplicating.
- A new version is a new file (`opener.v2.md`); never edit a shipped version in place. `pnpm eval:prompt` checks a version against 12 fixtures before it ships.
- The system prompt is frozen and ≥ 512 tokens so it caches. The user turn is the validated request JSON minus `nodeId`. Nothing else.
- Where the prompt has to quote banned words to forbid them, wrap that block in `<!-- copy-lint:off -->` … `<!-- copy-lint:on -->` so G2 skips it.

## The placeholder contract

- The ghost's name and every typed name-like token become `{friend}` **on the device** (`packages/privacy/redact`) before the request. Phone-like runs, emails and URLs are stripped; the memory hint is ≤ 160 characters.
- "What leaves your phone" shows the exact outgoing JSON before it is sent (FR-PRIV-008).
- After the response, `{friend}` is replaced with the ghost's first name on the device (FR-AI-008).
- The server re-checks `memory` and returns `422 pii_detected` on a 7+ digit run, an email-like `@domain`, or a URL.

## Output rules (the deterministic validator, after the model)

Exactly 3 openers, each 40–280 characters, tones `warm` / `funny` / `nostalgic`, in the requested language (`en`, `hinglish`, `hi`). An opener is dropped and replaced by a template of the same language and tone if:

- it's too long, or has `{friend}` more than once;
- it has a URL, email, `@` handle, or digits that weren't in the memory hint (no phone numbers);
- it has guilt or blame ("why didn't you", "you never"), a threat or curse talk ("or else", "bad luck"), death language, or religious, superstition or black-magic terms (lists in `packages/copy/src/banned.ts`);
- it mentions the app, tapes, curses, ghosts or haunting. The only exception is when the chip "tell them about the tape" is on;
- it's in the wrong script (Devanagari ratio < 0.6 for `hi`; any Devanagari for `en`);
- it's a near-duplicate of another opener (normalised similarity > 0.8).

Good openers end with an easy, low-pressure question the friend can answer in one line. At most one emoji, no hashtags, no greeting-card phrases.

## Fallbacks and modes

- **Templates:** at least 5 per language (`packages/copy/src/templates.ts`), each tagged with tone and language, each passing the validator (P-AI-b). Labelled "offline draft" in the UI.
- **Timeout:** 6 s on the model call, then templates within 200 ms (FR-AI-006). The UI switches to templates at 15 s regardless.
- **`DRAFT_MODE`:** `live` (production), `mock` (deterministic fixtures, used by tests, previews and offline demos; FR-AI-009), `off` (templates only).
- `/demo` labels pre-generated drafts "cached example" (FR-AI-010).

## Limits and cost

- 8 per player per hour and 20 per day; 2,000 per day globally; a 10-minute in-memory de-duplication by input hash absorbs double taps.
- The Anthropic Console **monthly spend limit** ($20 at MVP scale) is the hard stop (FR-OPS-004). If it is hit, the app silently uses templates.
- An abuse filter on `memory` (slurs and threat words in en/hi/hinglish) means templates only, with no model call.

## Never log bodies

Log only latency, token counts (input, output, cache read), `stop_reason`, validator pass count and mode. **Never the request or response body**, never the memory hint, never an opener.
