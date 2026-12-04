---
inclusion: always
---

# Tech stack and engineering rules

## Stack (versions are pinned; every dependency has a line in `docs/DEPENDENCIES.md`)

- Node ≥ 24, pnpm 10.18.2 workspaces, Turborepo
- Next.js 16 App Router, React 19, TypeScript 5.9 (strict), Tailwind CSS 4 (tokens only), `motion`
- zod 4: one schema package, `packages/contracts`
- Supabase (Mumbai): Postgres, anonymous auth, Realtime private channels, Storage, `pg_cron`, `pg_net`
- IndexedDB via `idb` (only in `apps/web/src/lib/ghosts`)
- Anthropic SDK for opener drafting (server-side only; templates are the fallback)
- Vitest + fast-check (properties), Playwright + axe-core (E2E), ESLint flat config, Prettier (100 cols)
- Vercel (app), Supabase Free × 2 (`sd-dev`, `sd-prod`)

## Non-negotiable rules

1. **Domain logic is a pure reducer** in `packages/*-core` or `packages/games`:
   `reduce(state, event, { now, actor, seed }) → { ok: true, state, effects } | { ok: false, code }`.
   No clock reads (inject `now`), no `Math.random` (inject a seed), no network, no database. Effects are
   descriptions that the route performs after the write.
2. **Wire types come only from `packages/contracts`.** Strict Zod; unknown keys are rejected.
3. **Every write goes through `/api/*`.** Clients have no insert/update/delete RLS policies.
4. **GET never mutates.** Link pages and OG images are side-effect free; claims and joins are POSTs after a tap.
5. **Import fences (ESLint):** `lib/api.ts` ↔ `lib/ghosts` never import each other; only `lib/ghosts` imports
   `idb`; only `lib/server` holds the service-role client; pure packages never import `next`, `react`,
   `@supabase/*` or `node:*`; no `dangerouslySetInnerHTML`; client `fetch(` only in `lib/api.ts`.
6. **Times are UTC** in storage and shown in the viewer's timezone.
7. **Commits:** Conventional Commits with requirement IDs, e.g. `feat(curse): claim invite atomically [FR-CURSE-004]`.

## Never

- Keys in the client or the repo (guard G8 + the client-bundle grep).
- Imagery, names, footage, music or quotes from any cursed-tape film. Copyrighted audio (sounds are synthesised).
- A new dependency without a `docs/DEPENDENCIES.md` line, or a framework upgrade mid-sprint.

## Commands you will use

`pnpm dev` · `pnpm typecheck && pnpm lint` · `pnpm test` · `pnpm test:props` · `pnpm test:integration`
(needs `pnpm db:start && pnpm db:reset`) · `pnpm e2e` · `pnpm trace:check` · `pnpm guards`

Full guideline: #[[file:docs/guidelines/tech.md]]
