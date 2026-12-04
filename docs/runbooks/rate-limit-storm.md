# Runbook: rate-limit storm

**Owner:** A · **Spec:** §15.6, §16.8

## Symptoms

- Many `429` responses in Vercel logs; users see "Too much static. Try again in a bit."
- Anonymous sign-ins failing, often on one campus, hostel or office network (shared IPs; Indian mobile carrier NAT).

## Checks

1. Supabase → Authentication → Rate limits: anonymous sign-ins should be **300/h per IP** (raised from the default 30 on Day 1).
2. Which keys are hot?

   ```sql
   select key, window_start, count
   from rate_limits
   where window_start > now() - interval '1 hour'
   order by count desc
   limit 20;
   ```

   Keys look like `claim:ip:<hash>` or `draft:user:<uuid>`. IPs are salted hashes; they can't be reversed and shouldn't be.
3. Is it one route (e.g. `/api/curse/claim`) or everything? Is it a real event (a class sharing tapes) or a script (one key, constant rate)?

## Steps

1. **A real event:** temporarily raise the Supabase Auth anonymous limit for the event window, and note when to lower it back.
2. **Abuse:** enable Cloudflare Turnstile CAPTCHA on anonymous sign-in (Supabase → Auth → Bot and abuse protection) and, if needed, a Vercel firewall rule for the offending pattern.
3. Don't raise per-endpoint limits in code during an incident without a PR; the limits in §15.6 are part of the safety design.

## Verify

- `429` rate in Vercel logs back to normal; sign-ins succeed from the affected network.
- `rate_limits` hot keys cool down within the window.

## Log it

Add a row to [`ops-log.md`](./ops-log.md) for every limit change or CAPTCHA toggle, with when it should be reverted.
