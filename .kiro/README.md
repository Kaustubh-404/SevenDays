# `.kiro/`: how Seven Days was built with Kiro

Seven Days was built with **[Kiro CLI](https://kiro.dev/docs/cli)**, spec first. Every module began as a
Kiro spec (requirements → design → tasks). Steering files kept the agent inside the team's rules, and hooks
ran the repository guards while the agent worked. This folder is that setup. It also works as a teaching
example of what a real product's `.kiro/` folder looks like.

## What's in here

```
.kiro/
├── steering/                 Rules the agent always follows (14 files)
│   ├── product.md            always     what Seven Days is and what it refuses to be
│   ├── tech.md               always     stack, pure reducers, import fences, "never" list
│   ├── structure.md          always     monorepo map and where new code goes
│   ├── privacy.md            always     "the ghost's name never leaves your phone" + PR checklist
│   ├── testing.md            fileMatch  test files, e2e/, vitest config
│   ├── voice-and-copy.md     fileMatch  packages/copy, strings.ts, game decks
│   ├── ui-and-accessibility.md fileMatch components, features, pages, styles
│   ├── ui-world.md           fileMatch  apps/web/src, packages/copy, e2e: the UI overhaul's look (docs/design/ui-brief.md)
│   ├── ai-drafting.md        fileMatch  /api/draft, prompts, templates, validator
│   ├── database.md           fileMatch  supabase/**
│   ├── api-and-contracts.md  fileMatch  packages/contracts, app/api, lib/api.ts, lib/server
│   ├── games.md              fileMatch  packages/games, arcade
│   ├── spec-workflow.md      auto       how specs are written here (loads when you touch a spec)
│   └── spec-decisions.md     manual     #spec-decisions pulls in the decisions log
├── specs/<module>/           One spec per module (21), plus ui-overhaul, mirroring docs/modules/<module>.md
│   ├── requirements.md       user stories + EARS acceptance criteria (IDs from docs/requirements.json)
│   ├── design.md             architecture, interfaces, data, correctness properties, errors, tests
│   └── tasks.md              checkbox plan with _Requirements:_ and **Property** links
├── hooks/                    Automation while the agent works (6 files)
├── agents/                   One custom agent per code owner, plus a read-only reviewer (4 files)
├── skills/                   Procedures the team repeats (3 skills)
├── settings/mcp.json         MCP servers: Playwright (on), Supabase dev read-only (off until configured)
└── scripts/                  The small Node scripts the hooks call (no dependencies)
```

## The build loop

This is the loop used for each of the 21 modules. Follow it on a real task to learn Kiro.

1. **Steering is always on.** `product.md`, `tech.md`, `structure.md` and `privacy.md` load in every
   session. The `fileMatch` files load only when the agent touches matching files, so the context stays small.
2. **Requirements.** In `specs/<module>/requirements.md`, each acceptance criterion is EARS text
   (`WHEN … THE SYSTEM SHALL …`) carrying the product spec's own ID, e.g. `FR-CURSE-003`.
3. **Design, with properties named before code.** `design.md` turns the requirements into correctness
   properties (`P-CORE-a`: "every non-root node has exactly one parent…"). Each property becomes a fast-check
   test.
4. **Tasks.** `tasks.md` breaks the design into small steps. Each step links the requirements it satisfies
   and the property it proves. The agent does one unchecked task at a time.
5. **Hooks keep it honest.** After every write, `guards-after-write` runs the matching repository guard
   (privacy G1, copy G2, traceability G7) and sends any failure back to the agent. `block-risky-shell`
   refuses pushes to hosted databases and skipped git hooks.
6. **Trace.** Every test file starts with `// Validates: FR-…, P-…`, so `pnpm trace` can generate
   `docs/TRACE.md` (requirement → property → test → last result) straight from the spec IDs.

**Start reading at `specs/curse-chain-core/`.** It is the core loop of the product and the most complete
example of all three files.

## Steering inclusion modes, with an example of each

| Mode | Front matter | Example here | Loads when |
|---|---|---|---|
| `always` | `inclusion: always` | `privacy.md` | Every interaction |
| `fileMatch` | `inclusion: fileMatch` + `fileMatchPattern: [...]` | `database.md` → `supabase/**` | A matching file is in play |
| `auto` | `inclusion: auto` + `name` + `description` | `spec-workflow.md` | The request matches the description |
| `manual` | `inclusion: manual` | `spec-decisions.md` | You type `#spec-decisions` |

Steering files stay short and point to the source of truth with `#[[file:docs/guidelines/privacy.md]]`, so the
rules exist in one place only.

## Hooks

| File | Trigger | Action |
|---|---|---|
| `session-brief.json` | `SessionStart` | Prints the branch, its module spec and uncommitted files into the agent's context |
| `guards-after-write.json` | `PostToolUse` (`write`) | Runs only the guards that cover the files just written; failures go back to the agent |
| `block-risky-shell.json` | `PreToolUse` (`shell`) | Exits 2 (blocks) on `supabase db push`, `--no-verify`, force pushes, `cat .env*` |
| `contract-privacy-review.json` | `PostFileSave` (`packages/contracts/src/*.ts`) | An **agent** action: reviews the contract change against the privacy rules |
| `trace-on-stop.json` | `Stop` | Runs `trace.mjs --check` (G7) at the end of each turn |
| `ui-bans-after-write.json` | `PostToolUse` (`write`) | Runs `ui-bans.mjs --hook` (G9) on written `apps/web/src` files: flags the UI brief's §8 bans; new hits go back to the agent |

These are fast, targeted versions of the lefthook and CI guards. CI still runs everything (`CONTRIBUTING.md`).

## The UI overhaul (a design-first spec run with parallel agents)

`specs/ui-overhaul/` is the one cross-cutting spec: a full visual re-skin ("Tape & Lantern: the night the lights went
out") for the Kiroween costume contest, with behaviour, data and privacy frozen. It shows a different Kiro loop
from the per-module specs:

1. **The look lives in a document, not in code.** `docs/design/ui-brief.md` is the source of truth;
   `steering/ui-world.md` (fileMatch on `apps/web/src/**`, `packages/copy/**`, `e2e/**`) summarises it and links it.
2. **Requirements carry their own IDs** (`UI-…`), with the product requirements they keep or change named next to
   them, and every change logged in `docs/spec-decisions.md` (#58–#82) before the code changed.
3. **A guard written before the work.** `scripts/guards/ui-bans.mjs` (G9) started as a ratchet over 522 existing
   hits and ended at an empty baseline; the `ui-bans-after-write` hook stopped new hits as agents wrote.
4. **Foundations first, then parallel agents.** The lead built tokens, fonts, tiers, the object kit conventions
   (`docs/design/object-kit-conventions.md`) and the shared timeline player; then `haunted-ui` and
   `games-ai-tooling` agents took P4–P9 in parallel on disjoint files, each with its own dev server and build dir
   (`NEXT_DIST_DIR`), briefed by `docs/design/agent-brief.md`.
5. **Hero moments as data.** H1–H7 are pure timeline tables (`apps/web/src/lib/fx/timelines/`) with Calm variants,
   checked by one property (UIP-05) and played by one hook.
6. **The log is a file.** `docs/design/progress.md` records each phase; `docs/design/feedback.md` (when the team
   writes one) is read at every phase boundary.

## Custom agents (one per code owner)

| Agent | Owner | Writes to | Extra |
|---|---|---|---|
| `curse-and-chain` | A | reducers, contracts, migrations, `/api`, `lib/server` | Supabase MCP (read-only, dev); `db push` denied |
| `haunted-ui` | B | components, features, pages, styles, copy, e2e | Playwright MCP for real-browser checks |
| `games-ai-tooling` | C | games, chain-sim, drafting, OG, guards, CI | — |
| `privacy-reviewer` | — | nothing (`fs_write` denied) | Runs the guards on a diff and reports findings |

Run one with `kiro-cli chat --agent curse-and-chain`. Custom agents don't load steering or skills unless
they list them, so each one names `file://.kiro/steering/**/*.md` in its `resources`.

## Skills

- `new-game`: scaffold with `pnpm new:game`, write the spec, then the seven hand-wiring steps.
- `pbt-counterexample`: what to do when a property fails (replay, record, regression example, fix).
- `spec-decision`: log an ambiguity in `docs/spec-decisions.md` and update every doc that depends on it.

## Setting it up on your machine

1. Install Kiro CLI ([setup guide](https://kiro.dev/docs/cli/setup/)) and open the repo root.
2. To use the Supabase MCP server, put the `sd-dev` project ref in `settings/mcp.json`, export
   `SUPABASE_ACCESS_TOKEN`, and set `"disabled": false`. Keep `--read-only`, and never point it at production.
3. Hooks need Node ≥ 24 (the same as the repo). They load automatically when a session starts.

## How `.kiro/` maps to `docs/`

| Kiro | Repo source of truth |
|---|---|
| `specs/<module>/requirements.md` | `docs/requirements.json` (extracted from the product spec) |
| `specs/<module>/design.md`, `tasks.md` | `docs/modules/<module>.md` |
| `steering/*.md` | `docs/guidelines/*.md`, `docs/adr/*.md` |
| Decisions that override the spec | `docs/spec-decisions.md` |
| Proof that each requirement is tested | `docs/TRACE.md` (`pnpm trace`) |
