---
inclusion: always
---

# Project structure

```
apps/web/                 Next.js app
  src/app/                routes; src/app/api/** = every write (route.ts per endpoint)
  src/features/<name>/    screens per feature + strings.ts (en, hinglish, hi)
  src/components/         shared UI (tape/, candle/, wall/, costumes/, shared/, shell/)
  src/lib/api.ts          THE client network chokepoint (runtime privacy taint check)
  src/lib/ghosts/         the only code that touches IndexedDB / LocalOnly data
  src/lib/server/         service-role client, auth, rate limits, AI, OG (server-only)
  src/styles/tokens.css   design tokens (Tailwind's default palette is removed)
packages/contracts/       zod schemas for every request, response and Realtime message; ErrorCode
packages/chain-core/      curse reducers: nodeReducer, invite rules, stats projection
packages/haunt-core/      bonds, candle, summons, wall, whispers, handles, search
packages/games/           engine + one module per game + bot + decks/*.json (pure: no React)
packages/privacy/         LocalOnly<T>, redact, payload scanner, fictional fixtures
packages/copy/            strings, banned words, templates, prompts/opener.v<N>.md
packages/chain-sim/       growth simulator (imports chain-core)
supabase/migrations/      numbered SQL migrations (owner A only); supabase/tests/*.int.test.ts
e2e/                      Playwright specs E2E-01…26
scripts/guards/           repository guards G1–G8 (Node ESM, no dependencies)
docs/                     guidelines/, modules/, adr/, runbooks/, requirements.json, TRACE.md, spec-decisions.md
.kiro/                    steering/, specs/<module>/, hooks/, agents/, skills/, settings/
```

## Where new code goes

- A rule or invariant → a pure function in the right `packages/*` + a `*.prop.test.ts` next to it.
- A request/response shape → `packages/contracts/src/<area>.ts` first (additive changes only).
- An endpoint → `apps/web/src/app/api/<area>/route.ts`: Zod → reducer → write → effects.
- UI copy → `packages/copy` or `apps/web/src/features/<name>/strings.ts`, in all three languages.
- A game → `pnpm new:game "<Name>"` (scaffolds doc, reducer, bot, deck, properties, E2E stub).
- A table or column → a new numbered migration + `scripts/guards/column-allowlist.json` (owner A).

## Naming

- Tests: `*.test.ts` (unit), `*.prop.test.ts` (fast-check), `*.int.test.ts` (local Supabase), `e2e/*.spec.ts`.
- Every test file starts with `// Validates: FR-…, P-…, E2E-…`.
- Branches: `mod/<module>` or `fix/<slug>`. One module, one owner (A, B or C), one branch.
- Specs: `.kiro/specs/<module>/` uses the same module names as `docs/modules/<module>.md`.
