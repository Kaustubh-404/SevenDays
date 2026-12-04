# ADR-005: GET never mutates

- **Status:** Accepted, 2026-12-02
- **Owner:** C (links), A (routes)
- **Spec:** §5.3 FR-LINK-002, §15.2 T2, §13.1

## Context

Pass links are one-time. WhatsApp, iMessage, Slack, Telegram and other preview crawlers fetch a link (GET and HEAD) the moment it is pasted, before any human taps it. If a GET claimed an invite, verified a ghost link or joined a room, the crawler would consume it and the real recipient would see "already claimed".

## Decision

- **No GET handler changes any table.** Link pages (`/t`, `/r`, `/g`, `/h`, `/s`) and their OG images only read.
- Every claim, verification, join and vote is a **POST triggered by a human tap**, carrying a client-generated `clientEventId` for idempotency.
- Token pages are rate limited (60 GETs a minute per IP) and tokens are 128-bit, stored only as SHA-256 hashes.
- Reviewers flag any GET route that writes; it needs an explicit comment from A.

## Consequences

- Crawlers and link scanners are harmless; previews can be fetched any number of times.
- Every link page needs one extra tap ("INSERT TAPE", "Light the candle", "Join") before state changes, which doubles as the consent moment.
- Tested by P-LINK-a (an instrumented DB client over all GET routes × crawler user agents) and E2E-05 (crawler-safe GETs with WhatsApp, facebookexternalhit, Twitterbot, Slackbot and TelegramBot user agents, and HEAD).
