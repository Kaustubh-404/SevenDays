# Runbook: WhatsApp preview missing

**Owner:** C · **Spec:** §13.7, §16.8, FR-LINK-003/004/011

## Symptoms

A pass link (`/t/<token>`) or ghost link (`/r/<token>`) pasted into WhatsApp shows no image or no title.

## Checks

1. **Metadata.** Fetch the page as WhatsApp does:

   ```bash
   curl -sS -A "WhatsApp/2.23.20 A" https://<prod>/t/<token> | grep -Eo '<meta (property|name)="(og|twitter):[^>]+>'
   ```

   Expect `og:title`, `og:description`, `og:image`, `og:url`, `og:type` and `twitter:card=summary_large_image`. `og:image` must be an **absolute https** URL (it is built from `NEXT_PUBLIC_SITE_URL`; check that variable on the environment).
2. **The image.**

   ```bash
   curl -sS -o /tmp/og.png -w '%{http_code} %{size_download} %{content_type}\n' -A "WhatsApp/2.23.20 A" '<og:image URL>'
   ```

   Expect `200`, size **< 300 KB**, `image/png` or `image/jpeg`, 1200×630.
3. **Nothing blocks crawlers.** No auth, Vercel password protection, bot protection or firewall rule on `/t/*`, `/r/*` or the OG routes. The token-page rate limit is 60 GETs a minute per IP; a test storm can trip it.
4. **Cache.** WhatsApp caches previews per URL. Always test with a **new** token; an old token keeps its old (possibly broken) preview.
5. **Snapshots.** Run guard G6 against a running build to compare with the baselines:

   ```bash
   OG_BASE_URL=https://<preview or prod> node scripts/guards/og-snapshots.mjs
   ```

## Steps

1. Fix the cause found above (env var, size, a protection rule) and redeploy.
2. **If it's still broken, switch to static cards:** set `OG_STATIC=1` on the Vercel environment and redeploy. `generateMetadata` then points `og:image` at `/og/og-default.png` (≤ 300 KB, same size). This is the first item in the Day 2 10:00 cut order ("custom OG → static OG").
3. Remove `OG_STATIC` once the dynamic cards pass G6 again.

## Verify

- A **fresh** token pasted into WhatsApp on Android and iPhone shows the image and title.
- `curl` checks above pass; G6 is green.

## Log it

Add a row to [`ops-log.md`](./ops-log.md) if `OG_STATIC` was switched on or off (date, who, why).
