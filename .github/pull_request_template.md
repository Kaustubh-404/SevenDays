<!-- Title: Conventional Commit with requirement IDs, e.g. `feat(curse): claim invite atomically [FR-CURSE-004]` -->

## What and why

<!-- One or two sentences. Link the module doc: docs/modules/<module>.md -->

**Module:** `<module>` · **Branch:** `mod/<module>` · **Owner review needed from:** <!-- A / B / C -->

## Requirement and property IDs

| Kind | IDs |
|---|---|
| Requirements | FR-… |
| Properties | P-… |
| E2E scenarios | E2E-… |

- [ ] Every new or changed test file starts with `// Validates: FR-…, P-…` and `pnpm trace:check` passes
- [ ] The module doc's task boxes are ticked only for work that is merged with green tests

## Screenshots or recordings

<!-- UI changes: a phone (390×844) and a laptop (1280×800) screenshot, before and after.
     Use fictional data only (docs/guidelines/privacy.md rule 9). Delete this section for non-UI changes. -->

| Phone | Laptop |
|---|---|
| | |

## Privacy checklist (docs/guidelines/privacy.md)

- [ ] No ghost name, ghost number, memory hint, friend label or room key leaves the device: nothing from `lib/ghosts` reaches `lib/api.ts`, and no new `fetch(` outside the chokepoint
- [ ] No new server column or contract field can hold someone else's name, number or contact; any new text/jsonb column has a §15.3 row and an entry in `scripts/guards/column-allowlist.json`
- [ ] Names travel only in URL fragments (`#f=`, `#k=`); nothing personal in query strings, logs, analytics or `events.meta`
- [ ] Haunt reads are bonds-only (RLS and the route both check); blocked pairs behave exactly like strangers
- [ ] No GET handler writes; every state change is a POST after a human tap
- [ ] No request bodies are logged
- [ ] New keys in `packages/contracts`, a GET route that writes, or an RLS policy with `using (true)` have an explicit comment from A

## Tone, safety and accessibility

- [ ] Copy passes `node scripts/guards/copy-lint.mjs`; a teammate read the tone (ghost = drifted, never dead; it teases, never threatens; candles never shame)
- [ ] Keyboard path works, focus is visible, reduced motion is respected, tap targets ≥ 44 px
- [ ] Safety paths still work: 18+ gate, block, report, "Break the chain"

## Database changes (only if `supabase/migrations` changed)

- [ ] Written from the §12 design contract; RLS on, no client write policies
- [ ] Production: a manual `pg_dump` is taken before applying (§16.7)
- [ ] Rollback step: <!-- the SQL or the steps to undo this migration -->

## Guards

- [ ] CI is green: typecheck, lint, unit, fast properties, trace check, build, bundle secret check, OG snapshots, secrets scan
- [ ] E2E is green on the Vercel preview (`e2e.yml`)
- [ ] If the demo path or its UI changed, the 60-second budget still holds (E2E-02/03)
