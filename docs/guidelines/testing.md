# Testing guideline

**Owner:** C · **Read before touching:** tests, module docs · **Summarises:** spec §18

## Tools and file naming

| Kind | File | Vitest project | Command |
|---|---|---|---|
| Unit | `*.test.ts`, next to the code | `unit` | `pnpm test` |
| Property (fast-check) | `*.prop.test.ts`, next to the code | `props` | `pnpm test:props` |
| Integration (local Supabase) | `*.int.test.ts` in `supabase/tests/` or `apps/web/src/` | `integration` | `pnpm test:integration` |
| E2E (Playwright) | `e2e/*.spec.ts` | — | `pnpm e2e`, `pnpm e2e:demo` |

The projects are defined in `vitest.config.ts`. Integration tests need `pnpm db:start && pnpm db:reset` and read `apps/web/.env.local`.

## The `// Validates:` header

Every test file starts with a header naming what it validates. Guard G7 (`scripts/guards/trace.mjs`) reads it and fails on unknown IDs.

```ts
// Validates: FR-CURSE-009, FR-CURSE-010, P-CORE-c
```

- IDs: `FR-…` from spec §5, `P-…` from §18.2, `E2E-…` from §18.3. The canonical list is `docs/requirements.json`.
- A requirement with no property or test is not done.

## Property tiers

`vitest.fc-setup.ts` configures fast-check globally:

| Tier | `numRuns` | Where | Budget |
|---|---|---|---|
| **fast** (default) | 200 | pre-commit (G3), CI (G4) | whole suite < 30 s |
| **deep** (`FC_TIER=deep`) | 20,000 | nightly `deep-props.yml` (03:00 IST) | per test ≤ 10 min |

These follow spec §18.1; the 100 / 10,000 in §11.2 is superseded.

- Every failure prints the `seed` and `path`. Replay exactly with `FC_SEED=<seed> FC_PATH=<path> pnpm test:props <file>`.
- Model-based tests use `fc.commands` for the state machines: curse lifecycle, bond lifecycle, game engine, summons.

## Where things live

- **Arbitraries:** next to the reducer they feed, in `packages/<pkg>/src/arbitraries.ts` (or `test/arbitraries.ts`). Reuse them; don't re-invent generators per test.
- **Fixtures (spec §18.4):** `packages/privacy/fixtures` and `packages/*/test/fixtures`.
  - Names: "Riya", "आरव", "கார்த்திக்", "Meera 🌸", "سارا", a 64-character name; phone-like "98765 43210", "+1 (415) 555-0134"; email-like strings.
  - **All fictional.** Never real people's names or numbers.
  - Chains of depth 0, 1, 5, 40; wide trees; demo trees. Clocks: monotonic, skewed ±10 min, +7-day jumps, DST, IST.
  - Images with EXIF GPS, oversize, PNG alpha, corrupted; crawler user agents; AI outputs (valid, malformed, refusal, timeout); scripted games; social graphs.
- **Engine properties** (P-ENGINE-a…g) are written once and reused by every game through `pnpm new:game`.

## The guards that run tests

| Guard | Runs | Command |
|---|---|---|
| G3 per-module properties | pre-commit on changed packages | `node scripts/guards/props-gate.mjs` (`--all` for everything) |
| G4 property gate | CI fast tier; nightly deep tier | `pnpm test:props`, `pnpm test:props:deep` |
| G7 traceability | CI; locally | `pnpm trace` (regenerates `docs/TRACE.md`), `pnpm trace:check` |

G4 fails the PR if any P-CORE, P-PRIV, P-CANDLE, P-ENGINE or P-GAME property fails; the shrunk case is in the log. G7 fails on unknown IDs and warns on P0 requirements with no test.

## The counterexample procedure

When a property finds a real counterexample (locally, in CI or in the nightly deep run):

1. **Record it** in `docs/pbt/<date>-<P-ID>.md` with the seed, path, shrunk counterexample, the FR it maps to and the root cause (template in `docs/pbt/README.md`).
2. **Add a regression example** (an `fc.assert(..., { examples: [...] })` entry or a plain unit test) that fails before the fix.
3. **Fix the code**, then link the fix commit in the record.

Never invent counterexamples for the record. Only real ones go into `docs/pbt/`.

## Never weaken a property to make it pass

If a property fails, the code is wrong or the spec is ambiguous. Fix the code, or raise the spec question (`docs/spec-decisions.md`) and get the owner's agreement. Don't narrow a generator, lower `numRuns`, add a `pre`/filter or skip a case just to go green.

## Playwright

- Projects: Pixel 7 (Chromium), iPhone 14 (WebKit), Desktop Chrome; against `PLAYWRIGHT_BASE_URL` (the Vercel preview in `e2e.yml`).
- **Demo path budgets (E2E-02/03):** whole path ≤ 60 s; first frame ≤ 1.5 s; rule ≤ 4 s; ghost ≤ 6 s; drafts ≤ 6 s; send and lift ≤ 5 s; game ≤ 15 s; Spread ≤ 10 s; Haunt ≤ 5 s (spec §17.3). Timings append to `docs/demo-path.jsonl`; screenshots go to `docs/shots/latest/` (G5).
- The **privacy canary** (E2E-04) records every request URL, body, header and Realtime frame; it runs on every preview.
- axe-core on key routes: zero serious or critical (E2E-22).
- `DRAFT_MODE=mock` for all E2E runs unless a test says otherwise.

## Targets

Unit ≥ 90% line coverage in `packages/*`, < 10 s. Integration < 2 min. E2E < 8 min.
