# Runbook: secret leak

**Owner:** A (Supabase, CRON, link and demo secrets), C (Anthropic) · **Spec:** §15.5, §16.8, §19.3 G8

## Symptoms

- A key appears in a commit, a pull request, a log, a chat, a screenshot or a client bundle.
- Guard G8 (`node scripts/guards/secrets-scan.mjs`), gitleaks in `ci.yml`, or the CI bundle grep of `apps/web/.next/static` fails.

## Steps (rotate first, clean up second)

1. **Rotate immediately**, whatever the exposure:

| Secret | Rotate where | Then |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project settings → API keys: create a new secret key, revoke the leaked one | Update Vercel (Sensitive), redeploy; update local `.env.local` files |
| `ANTHROPIC_API_KEY` | Anthropic Console → API keys: disable the leaked key, create a new one; confirm the spend limit on the new key | Update Vercel, redeploy |
| `CRON_SECRET` | Generate 32+ random bytes (base64url) | Update Vercel **and** the Vault secret `cron_secret` (`select vault.update_secret(...)`) together; check the next `sweep` run succeeds |
| `LINK_TOKEN_SECRET` | Generate 32+ random bytes | Update Vercel, redeploy. Existing links keep working (their hashes are stored); replays of old `clientEventId`s can no longer recover their URL |
| `DEMO_INVITE_TOKEN` | Revoke the old demo invite (`update invites set status = 'revoked' where kind = 'demo' and status = 'open';`), then `pnpm seed:demo --env prod` | Set the new raw token in Vercel, redeploy; run `pnpm e2e:demo` |

2. **Update every environment** that held the secret (Vercel Production and Preview, local `.env.local`), then redeploy.
3. **History:**
   - If the repository is still **private**: purge the commit with `git filter-repo` (coordinate a force-push with the team; everyone re-clones).
   - If it's **public**: treat the secret as burned. Rotating it (step 1) is the fix; rewriting public history doesn't un-leak it.
4. **Find the path it took** (a `NEXT_PUBLIC_` prefix, a log line, a screenshot) and close it, with a regression check if possible.

## Verify

- `node scripts/guards/secrets-scan.mjs` and gitleaks are clean on the tree.
- `pnpm build` then `node scripts/guards/secrets-scan.mjs --dir apps/web/.next/static` finds nothing.
- The old key is rejected (Supabase/Anthropic return 401 for it); production works with the new one (`/api/health`, a draft, a sweep run).

## Log it

Add a row to [`ops-log.md`](./ops-log.md): which secret (name only, **never the value**), when it was rotated, and the cause.
