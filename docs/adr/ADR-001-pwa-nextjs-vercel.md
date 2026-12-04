# ADR-001: PWA on Next.js 16 + Vercel

- **Status:** Accepted, 2026-12-02
- **Owner:** A
- **Spec:** §4.5 D1, §10.3, §16.2

## Context

The product spreads through links sent one to one on WhatsApp and other messaging apps. A link preview (title and image) is what makes a stranger tap. Preview crawlers don't run JavaScript, so every link page needs server-rendered `<meta>` tags and an `og:image`. The team is three developers with three days to a public launch, so one repository and one deploy target matter more than native features. A native app would add store review and two codebases.

## Decision

- Build an installable **PWA** with **Next.js 16 (App Router), React 19 and TypeScript strict**, hosted on **Vercel** (Hobby for the MVP; Pro before any commercial use).
- Server-render metadata and `opengraph-image` routes for `/t/[token]` and `/r/[token]` (1200×630, ≤ 300 KB, immutable cache), with static fallback cards.
- Keep the API in the same repo as route handlers under `apps/web/src/app/api/`.
- One monorepo (pnpm workspaces + Turborepo) for the app and the pure packages.
- No app store, no native wrapper and no web push in the MVP.

## Consequences

- WhatsApp, iMessage, Slack and Telegram previews work without client JavaScript.
- Previews per pull request come for free (Vercel preview deploys), which `e2e.yml` tests against.
- Hobby limits apply: 1M invocations and 4 active-CPU hours a month, one daily cron. OG images are cached immutable to stay cheap; usage is watched at each merge window.
- iOS needs a home-screen install for push, so reminders use other channels (ADR-010).
- A native wrapper (Capacitor) stays a V2 option; the PWA keeps that path open.
