# Contributing to Seven Days

Read [`docs/guidelines/product.md`](docs/guidelines/product.md), [`tech.md`](docs/guidelines/tech.md) and [`privacy.md`](docs/guidelines/privacy.md) before your first change. The product spec is the source of truth. Where it is ambiguous, choose the more private and more conservative behaviour, and log the choice in [`docs/spec-decisions.md`](docs/spec-decisions.md).

## Module ownership (spec §19.1)

Each module has one owner, one design doc in `docs/modules/<name>.md`, and one branch while it is being built (`mod/<name>`). Owners: **A** = Curse & Chain (backend, data, deploys), **B** = Haunted UI (front end, design system), **C** = Games, AI & Tooling. `.github/CODEOWNERS` encodes the same table.

| # | Module | Owner | Priority | Key properties |
|---|---|---|---|---|
| 1 | [`curse-chain-core`](docs/modules/curse-chain-core.md) | A | P0 | P-CORE-a…j |
| 2 | [`privacy-guard`](docs/modules/privacy-guard.md) | A | P0 | P-PRIV-a…d (later e, f) |
| 3 | [`safety-consent`](docs/modules/safety-consent.md) | A | P0 | P-BOND-c |
| 4 | [`tape-and-countdown`](docs/modules/tape-and-countdown.md) | B | P0 | P-CORE-g, P-TAPE-a |
| 5 | [`invite-links-og`](docs/modules/invite-links-og.md) | C | P0 | P-LINK-a…d |
| 6 | [`ai-opener-drafting`](docs/modules/ai-opener-drafting.md) | C | P0 | P-AI-a…c, P-PRIV-b |
| 7 | [`impact-counters`](docs/modules/impact-counters.md) | A | P0 | P-STATS-a…c |
| 8 | [`demo-mode`](docs/modules/demo-mode.md) | B (UI) + A (data) | P0 / P1 | P-STATS-b |
| 9 | [`chain-map`](docs/modules/chain-map.md) | C (UI) + A (data) | P1 | P-STATS-b |
| 10 | [`haunt-profiles-bonds`](docs/modules/haunt-profiles-bonds.md) | A (data) + B (UI) | P1 | P-BOND-a…f |
| 11 | [`candles`](docs/modules/candles.md) | A | P1 | P-CANDLE-a…i |
| 12 | [`whispers-inbox`](docs/modules/whispers-inbox.md) | A | P1 | P-BOND-g |
| 13 | [`game-engine`](docs/modules/game-engine.md) | C | P1 | P-ENGINE-a…g, P-PRIV-e |
| 14 | [`game-since-we-last-spoke`](docs/modules/game-since-we-last-spoke.md) | C | P1 | P-GAME-swls-a…c |
| 15 | [`game-coffin-drop`](docs/modules/game-coffin-drop.md) | C | P1 | P-GAME-coffin-a…e |
| 16 | [`chain-sim`](docs/modules/chain-sim.md) | C | P1 | P-CORE-a…f via `pnpm sim check` |
| 17 | [`memory-wall`](docs/modules/memory-wall.md) | A (data) + B (UI) | P2 | P-BOND-e, P-BOND-h, P-PRIV-f |
| 18 | [`summons`](docs/modules/summons.md) | A (data) + B (UI) | P2 | P-SUMMON-a…f |
| 19 | [`game-remember-when`](docs/modules/game-remember-when.md) | C | P2 | P-GAME-rw-a…c |
| 20 | [`game-trick-or-treat`](docs/modules/game-trick-or-treat.md) | C | P2 | P-GAME-tot-a…c |
| 21 | [`game-tracking`](docs/modules/game-tracking.md) | C | S | P-GAME-track-a…b |
| — | `fix-<slug>` | whoever finds the bug | as needed | a new regression property or example |

**Shared files have one owner:**
- `packages/contracts`, `supabase/migrations`, the root `package.json` and the lockfile: **A**. Only A pushes migrations to hosted projects.
- `scripts/guards`, `lefthook.yml`, `.github/`, `railway/keepalive`, `eslint.config.mjs`: **C**.
- `packages/copy` and the design tokens: **B**.

**Rules:**
- Write the module doc's requirements and properties **before** the code. A requirement with no property or test is not done.
- Every real bug found in use gets a `fix-<slug>` note in the module doc: the symptom, the root cause, the regression property or example, and the fix commit. Never invent bugs for the record.
- A new game starts with `pnpm new:game "<Name>"` (module doc, reducer, bot, deck, properties and E2E stubs, plus the wiring checklist). Time each one.

## Branches and pull requests

- **One branch per module:** `mod/<name>` (bugs: `fix/<slug>`). Keep it short-lived and rebase it on `main` before merging. For parallel work on one machine, use worktrees: `git worktree add ../sd-<module> mod/<module>`.
- **Review:** one teammate approves every PR. The owner of a touched module **must** approve changes from someone else. The reviewer checks:
  - the privacy rules: no names on the wire, and bonds-only reads;
  - tone ([`voice-and-culture.md`](docs/guidelines/voice-and-culture.md));
  - accessibility.
- **Needs an explicit comment from A:** any new key in `packages/contracts`, any GET route that writes, and any RLS policy with `using (true)` (except on `stats`).
- **Merging requires:** CI green (guards G1–G8), E2E green on the Vercel preview, and the approval above. After launch, production changes always go through a PR and a preview deploy, never a direct push.
- **Contracts:** changes are additive once other modules build against them. Announce every contract change to the team before merging it.
- **Production migrations:** take a manual `pg_dump` first, and write the rollback step in the PR.
- **Releases:** production deploys come from a tagged commit on `main` (`v0.1.0-p0`, `v0.2.0-p1`, …).

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/) with the requirement IDs the change serves, in square brackets:

```
feat(curse): claim invite atomically [FR-CURSE-004]
fix(candles): relight never lowers the flame [P-CANDLE-g]
test(games): coffin drop win detection [P-GAME-coffin-c, FR-G-COFFIN-002]
docs(runbooks): abusive photo SQL
```

Types: `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `perf`, `ci`, `build`, `style`, `revert`, `ops`. The `commit-msg` hook (`scripts/guards/commit-msg.mjs`) rejects other formats and warns when a `feat`, `fix` or `perf` commit names no ID. Use the same format for PR titles.

## Tests

- Unit tests are `*.test.ts`, property tests (fast-check) are `*.prop.test.ts`, and integration tests (local Supabase) are `*.int.test.ts`. They sit next to the code; E2E specs live in `e2e/`.
- **Every test file starts with a header** naming what it validates, e.g. `// Validates: FR-CURSE-002, P-CORE-a`. Ranges such as `P-CORE-a…j` work. Guard G7 fails on IDs that aren't in `docs/requirements.json`.
- **Never weaken a property to make it pass.** A counterexample is a bug: follow [`docs/pbt/README.md`](docs/pbt/README.md).
- Details: [`docs/guidelines/testing.md`](docs/guidelines/testing.md).

## Repository guards (spec §19.3)

Install the hooks once with `pnpm exec lefthook install`. Pre-commit runs in under 20 s. CI repeats every guard, so skipping a hook (`LEFTHOOK=0`) never gets a mistake onto `main`.

| Guard | When | Command | Fails when |
|---|---|---|---|
| G1 schema | pre-commit (migrations), CI | `node scripts/guards/migration-pii-check.mjs` | A column is named like personal data, or a text/jsonb column is not on `scripts/guards/column-allowlist.json` |
| G1 code | pre-commit (contracts, privacy, web), CI (report artifact) | `node scripts/guards/privacy-scan.mjs` | `lib/ghosts` reaches `lib/api.ts`, `fetch(` appears outside the chokepoint, IndexedDB is used outside `lib/ghosts`, or a contract field looks like personal data |
| G2 | pre-commit (copy, decks, prompts), CI | `node scripts/guards/copy-lint.mjs` | Banned words, missing en/hinglish/hi keys, `wa.me` text over 2,000 characters, OSD lines over 32 |
| G3 | pre-commit | `node scripts/guards/props-gate.mjs` | A property of a touched package (or a package that depends on it) is false |
| G4 | pre-push, CI, nightly deep run | `pnpm test:props`, `pnpm test:props:deep` | Any property is false; the nightly run opens an issue |
| G5 | CI when demo UI changes | `pnpm e2e:demo` | The demo path takes more than 60 s |
| G6 | CI | `node scripts/guards/og-snapshots.mjs` | An OG card is not 1200×630, is over 300 KB, or differs from its baseline by more than 2% of pixels |
| G7 | pre-push, CI | `pnpm trace:check` | A test cites an unknown ID (it only warns about P0 requirements with no test) |
| G8 | pre-commit, CI | `node scripts/guards/secrets-scan.mjs` + gitleaks | A key is found in the repository or the built client bundle |

`pnpm guards` runs them all. **Adding a column or a contract field that looks like personal data** needs a row in spec §15.3 (with a reason) first, then the allowlist entry in the same PR, reviewed by A.

## Data and privacy rules for contributors

- **Never paste real people's names, numbers or messages** into issues, PRs, commits, fixtures, prompts or logs. Use the fictional fixtures (`packages/privacy/fixtures`).
- No secrets in the repo: `.env.local` is git-ignored, and `.env.example` holds names only.
- A new dependency needs a line in [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md). Don't upgrade tools or frameworks during a release crunch unless something is broken.
- Nothing from *The Ring* or *Ringu*, no copyrighted audio, and our own wording for every game prompt.
