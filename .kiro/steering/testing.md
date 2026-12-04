---
inclusion: fileMatch
fileMatchPattern: ["**/*.test.ts", "**/*.test.tsx", "e2e/**", "vitest.config.ts", "vitest.*-setup.ts", "playwright.config.ts", "docs/pbt/**"]
---

# Testing

| Kind | File | Command |
|---|---|---|
| Unit | `*.test.ts` next to the code | `pnpm test` |
| Property (fast-check) | `*.prop.test.ts` next to the code | `pnpm test:props` (200 runs), `pnpm test:props:deep` (20,000) |
| Integration | `*.int.test.ts` in `supabase/tests/` | `pnpm db:start && pnpm db:reset && pnpm test:integration` |
| E2E | `e2e/*.spec.ts` | `pnpm e2e`, `pnpm e2e:demo` |

## Rules

- **Every test file starts with** `// Validates: FR-…, P-…, E2E-…`. Ranges like `P-CORE-a…j` work.
  `pnpm trace:check` (G7) fails on any ID not in `docs/requirements.json`.
- A requirement with no property or test is not done.
- Property tests run against the real pure reducer. Use `fc.commands` for state machines (curse, bond, game
  engine, summons). Reuse the arbitraries next to the reducer; don't invent new generators per test.
- **Never weaken a property to make it pass.** Don't narrow a generator, add a filter, lower `numRuns` or skip
  a case. A counterexample is a bug: use the `pbt-counterexample` skill.
- Replay a failure exactly: `FC_SEED=<seed> FC_PATH=<path> pnpm test:props <file>`.
- Fixtures are fictional only (`packages/privacy/src/fixtures`).
- E2E runs with `DRAFT_MODE=mock`. The demo path has per-beat budgets (whole path ≤ 60 s).

Full guideline: #[[file:docs/guidelines/testing.md]]
