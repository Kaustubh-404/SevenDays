# Runbook: AI drafting down

**Owner:** C · **Spec:** §14.8, §16.8, FR-AI-006

## Symptoms

- `/api/draft` returns `mode: "template"` for everyone; drafts are labelled "offline draft".
- Logs show Anthropic errors (`RateLimitError`, `APIConnectionError`, 5xx) or `stop_reason: refusal`.

The product keeps working on templates. This is a degradation, not an outage.

## Checks

1. The Anthropic status page.
2. Console → the API key's **monthly spend limit**: reached? (Target cap: $20 at MVP scale.)
3. The global daily cap: has `DRAFT_DAILY_CAP` (default 2,000) been hit today? Check the `draft_ok` / `draft_template` events:

   ```sql
   select type, count(*) from events
   where type in ('draft_ok','draft_template') and at > date_trunc('day', now())
   group by type;
   ```

4. Vercel env: `DRAFT_MODE` is `live` in production and `ANTHROPIC_API_KEY` is set (Sensitive).

## Steps

1. If the provider has an incident or errors persist for more than ~15 minutes, set **`DRAFT_MODE=off`** (templates only) on the Vercel production environment and redeploy. The product continues.
2. If the spend cap was hit legitimately, decide whether to raise it (log the decision) or stay on templates until the month resets.
3. If the key was revoked or leaked, follow [`secret-leak.md`](./secret-leak.md).
4. When the provider recovers, set `DRAFT_MODE=live` again and redeploy.

**Never** put the key in client code, a preview URL or a chat to "test" it.

## Verify

- A draft on production returns `mode: "live"` with 3 openers (or `template` by design while `off`).
- E2E-26 (AI off → templates labelled) still passes on the preview.

## Log it

Add a row to [`ops-log.md`](./ops-log.md) for every `DRAFT_MODE` change and spend-cap change.
