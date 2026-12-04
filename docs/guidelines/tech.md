# Tech guideline

**Owner:** A · **Read before touching:** anything · **Summarises:** spec §10–§11

## Stack and versions (pinned in the package.json files; every dependency has a line in `docs/DEPENDENCIES.md`)

| Layer | Choice |
|---|---|
| Runtime | Node.js ≥ 24 (`engines.node`), pnpm 10.18.2 workspaces, Turborepo 2.11.13 |
| Framework | Next.js 16.4.6 App Router, React 19.3.1, TypeScript 5.9.3 (strict) |
| Styling / motion | Tailwind CSS 4.3.5 (tokens in `apps/web/src/styles/tokens.css`), `motion` 14.14.0 |
| Validation | zod 4.6.7, one schema package: `packages/contracts` |
| Backend | Supabase (Mumbai): Postgres, anonymous auth, Realtime (private channels), Storage, `pg_cron`, `pg_net`; `@supabase/supabase-js` 2.120.0 |
| Local data | IndexedDB via `idb` 8.0.4 (only in `apps/web/src/lib/ghosts`) |
| Crypto | WebCrypto AES-GCM 256 for catch-up games (no library) |
| AI | `@anthropic-ai/sdk` 1.16.0, model `claude-opus-5-5`, effort `low` (see `ai-prompt-policy.md`) |
| The Spread | `d3-hierarchy` 3.1.3 + `d3-zoom` 3.0.1 on Canvas 2D; the optional CRT pass is a raw WebGL2 shader (`lib/fx/crt-gl.ts`, high tier only; spec decision #67) |
| Tests | Vitest 5.1.2, fast-check 4.11.0, Playwright 1.65.2, `@axe-core/playwright` 4.14.1 |
| Lint / format | ESLint 10.16.0 + typescript-eslint 8.74.0 (flat config), Prettier (100-character lines) |
| Hosting | Vercel Hobby (production + previews); Supabase Free × 2 (`sd-dev`, `sd-prod`) |

## Monorepo map (spec §11.1)

```
apps/web/            Next.js app: routes, components, features, lib (api.ts chokepoint, ghosts/, server/, share/, crypto/, image/)
packages/contracts/  zod schemas for every request, response and Realtime message; ErrorCode; reserved handles
packages/chain-core/ curse reducers: nodeReducer, inviteRules, statsProjection
packages/haunt-core/ bondReducer, candle, summonReducer, wallRules
packages/games/      engine, one module per game, bot, decks/ (pure: no React)
packages/privacy/    LocalOnly<T>, redact, payloadScanner, fixtures (fictional names only)
packages/copy/       strings (en, hinglish, hi), banned.ts, templates.ts, prompts/
packages/chain-sim/  growth simulator + CLI (imports chain-core)
supabase/            migrations/ (Dev A only), seed.sql
e2e/                 Playwright specs E2E-01…
scripts/guards/      repository guards G1–G8 (Node ESM, no dependencies)
railway/keepalive/   cron service that pings /api/health
docs/                guidelines, ADRs, runbooks, modules, TRACE.md, pbt/, launch/, ops/
```

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Next.js on http://localhost:3000 (`DRAFT_MODE=mock` locally) |
| `pnpm db:start` / `pnpm db:reset` | Local Supabase (Docker), then apply migrations + `seed.sql` |
| `pnpm test` | Unit tests (Vitest project `unit`) |
| `pnpm test:props` | Fast-check properties, fast tier (200 runs) |
| `pnpm test:props:deep` | Deep tier (20,000 runs; nightly) |
| `pnpm test:integration` | RLS, triggers, claim RPC against local Supabase |
| `pnpm e2e` / `pnpm e2e:demo` | Playwright (all / the demo path ≤ 60 s) |
| `pnpm typecheck && pnpm lint` | Types and ESLint (`--max-warnings=0`) |
| `pnpm trace` / `pnpm trace:check` | Regenerate `docs/TRACE.md` / fail on unknown IDs |
| `pnpm guards` | Run every repository guard locally |
| `pnpm stats:snapshot` | Write `evidence/numbers/<timestamp>.json` |
| `pnpm sim run …` | chain-sim (also `plan`, `fit`, `check`) |
| `pnpm new:game <name>` | Scaffold a new game (§19.1) |

## Rules

1. **All domain logic is a pure reducer** in `packages/*-core` or `packages/games`:
   `reduce(state, event, { now, actor, seed }) → { ok, state, effects } | { ok: false, code }`.
   - No clock reads; `now` is injected.
   - No `Math.random`; a seed is injected.
   - No network, no database. Effects are descriptions that the route performs after the write.
2. **Wire types only from `packages/contracts`.** A request or response type declared anywhere else fails lint.
3. **Only Dev A edits `supabase/migrations`** and the shared contracts. Others open a PR against them.
4. **Every write goes through `/api/*`** with a strict Zod schema (unknown keys rejected). Clients have no insert/update/delete RLS policies.
5. **GET never mutates.** Link pages and OG images are side-effect free; every claim, verification and join is a POST after a human tap (ADR-005).
6. **Imports are fenced** by ESLint (`eslint.config.mjs`):
   - `lib/api.ts` ↔ `lib/ghosts` never import each other;
   - only `lib/ghosts` imports `idb`;
   - only `lib/server` holds the service-role client;
   - `packages/*-core` and `packages/games` never import `next`, `react`, `@supabase/*` or `node:*`;
   - no `dangerouslySetInnerHTML`; `fetch(` only in `lib/api.ts` on the client.
7. **Times are stored in UTC** and shown in the viewer's timezone.
8. **One module, one owner, one branch** (`mod/<name>`), reviewed by the CODEOWNER (see `CONTRIBUTING.md`).
9. Commits are Conventional Commits with requirement IDs: `feat(curse): claim invite atomically [FR-CURSE-004]`.

## Never

- Keys in the client or in the repository. The service-role key lives only in `lib/server`; guard G8 and the CI bundle grep catch leaks.
- Imagery, names, footage, music or quotes from any cursed-tape film. The "seven days" idea is a general trope only.
- Copyrighted audio. Sounds are synthesised with Web Audio; the tape's audio is our own.
- A new dependency without a line in `docs/DEPENDENCIES.md` (name, pinned version, why).
- Editing another owner's module without their review.
- Tool or framework upgrades during the sprint unless something is broken.
