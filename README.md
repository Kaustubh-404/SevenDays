<div align="center">

# Seven Days

**A cursed tape that only lifts when you text a friend you've lost touch with.**<br/>
Then The Haunt keeps you close.

*Be kind. Rewind.*

[![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7B61FF)](#built-with-kiro)
[![Kiroween 2026](https://img.shields.io/badge/Kiroween-2026-FFB347)](#built-with-kiro)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

<img src="docs/shots/latest/e2e-02-1280x800-1-cold.png" alt="The /demo screener: a VHS tape reading 'Someone passed you a tape. Day 1 of 7' next to a chapter list" width="860" />

**▶ Live: [web-production-744d9598.up.railway.app](https://web-production-744d9598.up.railway.app)** · **[Watch the 60-second demo](https://web-production-744d9598.up.railway.app/demo)** · No sign-up needed

[What it is](#what-it-is) · [Screens](#screens) · [Privacy](#privacy-by-architecture) · [**Built with Kiro**](#built-with-kiro) · [Architecture](#architecture) · [Run it](#run-it-locally) · [Quality gates](#quality-gates)

</div>

---

## Try it

**Live app: https://web-production-744d9598.up.railway.app**

There's no account, password or install. Every visitor gets an anonymous account automatically. It works on a phone (Chrome or Safari) or a laptop at 1280×800 or larger.

1. **The 60-second walkthrough:** open **[/demo](https://web-production-744d9598.up.railway.app/demo)** and tap **INSERT TAPE**. Captions are on, and sound starts only after you tap. Then follow **NEXT** through eight chapters:
   1. the rules;
   2. name your ghost;
   3. three AI-drafted first lines, plus the *What left your browser* receipt;
   4. send it (the share sheet is pretend);
   5. the curse lifts;
   6. a game with Kavya;
   7. the Spread;
   8. a peek at the Haunt.

   Kavya is a clearly labelled demo bot (**DEMO GHOST · bot**), and demo tapes are never counted in the real numbers.
2. **The real thing (about 5 minutes, two browsers):**
   1. On the demo's end card, tap **Curse a real friend**, then **Start the tape**.
   2. When it asks you to pass the tape, use **Copy link**.
   3. Open that link in a private window to play the friend who receives it.
3. **Play a game against the bot:** [Coffin Drop](https://web-production-744d9598.up.railway.app/arcade/kavya/coffin_drop).
4. **Calm mode:** the Calm switch on the demo, the tape page and in Settings removes motion, static and flashing.

> This deployment serves AI openers from the built-in offline draft set (`DRAFT_MODE=mock`). Live drafting with Claude is in [`apps/web/src/app/api/draft`](apps/web/src/app/api/draft) and switches on with `ANTHROPIC_API_KEY` and `DRAFT_MODE=live`.

---

## What it is

Everyone has a friend they drifted from and never texted back. Seven Days turns a spooky chain letter into the
excuse to send that message, and then gives the friendship somewhere to live.

**1. Seven Days, the door.** A friend sends you a link: *"You've been cursed. 7 days."* A 15-second VHS tape
plays. The only cure is to reach out to someone you've lost touch with:

1. **Pass it** to one friend you already talk to.
2. **Name your ghost**, the person you drifted from. The name stays on your phone.
3. **Get the first line.** The AI drafts three openers; it only ever sees a blank where the name goes.
4. **Send it yourself** on WhatsApp or any app, tap **I sent it**, and the curse lifts.
5. **Pass it on** to two more friends. The chain grows across a live, anonymous map: **The Spread**.

Miss day 7 and you're *forgiven*, never doomed. One **Rewind** gives you 7 more days.

**2. The Haunt, the house.** Once you're back in touch, the friendship gets a home:

| | |
|---|---|
| **Candles** | Every friendship has a flame (0–100) that dims when you go quiet and relights when you play, post or plan. |
| **The Arcade** | Two-player games built for catching up: *Since We Last Spoke*, *Coffin Drop*, *Remember When*, *Trick or Treat*. |
| **Memory Wall** | Polaroids that only your bonds can see. |
| **Summons** | Plans that keep rising until they get a date. |
| **Whispers** | One quiet inbox. No push notifications, no feed, no chat. |

**Every spooky element does a job.** The curse is the excuse to text. The ghost is the friend you drifted from
(never someone who died). The candle is the friendship's health. Rewind is the second chance. If an effect didn't
drive a mechanic, it was cut.

> **Try it in 60 seconds:** open `/demo` on a laptop. There's no login: a labelled bot (Kavya, **DEMO GHOST · bot**)
> plays the other side, and demo activity is never counted. The measured run takes about **14 s** of the 60 s
> budget on both desktop and a Pixel 7 ([`docs/demo-path.jsonl`](docs/demo-path.jsonl)). The beat-by-beat script
> is in [DEMO.md](DEMO.md).

## Screens

<table>
  <tr>
    <td align="center"><img src="docs/shots/latest/e2e-03-390x844-1-cold.png" width="170" alt="The tape plays" /><br/><sub>The tape plays</sub></td>
    <td align="center"><img src="docs/shots/latest/e2e-03-390x844-4-drafts.png" width="170" alt="Three AI openers" /><br/><sub>Three openers, no name sent</sub></td>
    <td align="center"><img src="docs/shots/latest/e2e-03-390x844-5-lift.png" width="170" alt="The curse lifts" /><br/><sub>The curse lifts</sub></td>
    <td align="center"><img src="docs/shots/latest/e2e-03-390x844-7-spread.png" width="170" alt="The Spread" /><br/><sub>The Spread</sub></td>
    <td align="center"><img src="docs/shots/latest/e2e-03-390x844-8-haunt.png" width="170" alt="The Haunt" /><br/><sub>The Haunt's candles</sub></td>
  </tr>
</table>

Captured by the Playwright demo-path test (E2E-03, 390×844). Desktop versions are in [`docs/shots/latest/`](docs/shots/latest/).

## Privacy by architecture

The promise is simple: **your ghost's name never leaves your phone.** It's enforced by six independent layers, so
one mistake can't break it:

| # | Layer | How |
|---|---|---|
| 1 | **The schema has nowhere to put it** | No name, phone or free-note column exists. A guard fails any migration that adds one. |
| 2 | **One local module, one branded type** | Names are `LocalOnly<T>` and live only in IndexedDB (`lib/ghosts`). Passing one to the network is a type error. |
| 3 | **One network chokepoint** | Every client request goes through `lib/api.ts`, which scans the body and URL and blocks anything that matches a stored name or number. |
| 4 | **The AI sees a blank** | Names become `{friend}` on the device. The screen shows exactly what leaves the phone, and the server re-checks it. |
| 5 | **Fragments, not servers** | The sender's name and game keys travel only in URL fragments (`#f=`, `#k=`), which browsers never send. |
| 6 | **A canary test** | E2E-04 runs the whole loop with the ghost "Zq Canary Ghostname" and fails if that string appears in any request, header or Realtime frame. |

There are no public profiles, no contact upload, no stranger search, no live location and no third-party analytics
SDKs: only first-party counters and cookieless Umami.
Everything in The Haunt is bonds-only, enforced by Postgres row-level security.

---

## Built with Kiro

Seven Days was built for **Kiroween 2026** by a three-person team, spec first, with **Kiro CLI** and **Kiro Crew**.
The full setup lives in [`.kiro/`](.kiro/README.md).

### At a glance

| | |
|---|---|
| **Kiro apps** | Kiro CLI (day to day) and Kiro Crew (long unattended runs) |
| **Specs** | 21 module specs: **202** EARS requirements, **73** correctness properties, **26** E2E scenarios |
| **Steering** | 13 files: 4 always on, 7 file-matched, 1 auto, 1 manual |
| **Agent hooks** | 6: session brief, guards after every write, UI bans after every write, risky-shell block, contract privacy review, traceability on stop |
| **Custom agents** | 4: one per code owner, plus a read-only privacy reviewer |
| **Skills** | 3: new game, property counterexample, spec decision |
| **MCP** | Playwright |
| **Property-based testing** | **83** properties (73 product + 10 UI) in 47 files; 200 runs per commit, 20,000 nightly |
| **Traceability** | 126 test files, each citing the requirement IDs it validates; **0** P0 requirements without a test |
| **Decisions** | 83 spec ambiguities resolved and logged in [`docs/spec-decisions.md`](docs/spec-decisions.md) |

### Kiro CLI vs Kiro Crew

We used two Kiro apps, for two kinds of work.

- **Kiro CLI was the daily driver.** We ran `kiro-cli chat --agent <owner-agent>` in the repo and worked
  through a spec one task at a time: read the next unchecked task, write the property, write the code, watch the
  hooks run the guards, tick the box. It's a conversation: we steer every step.
- **Kiro Crew was for work that's too long to sit and watch.** Crew drives `kiro-cli` on our own machine and keeps
  going between conversations. The biggest run was the **UI overhaul**. We wrote a look brief
  ([`docs/design/ui-brief.md`](docs/design/ui-brief.md)) and an agent brief
  ([`docs/design/agent-brief.md`](docs/design/agent-brief.md)), then let it run through the phases while it kept a
  timestamped log ([`docs/design/progress.md`](docs/design/progress.md)). Sub-agents built the 24-object component
  kit in parallel, and the run left 238 review screenshots in [`docs/shots/dev-review/`](docs/shots/dev-review/).
- **How they differ in practice:** the CLI rewards good questions, and Crew rewards good briefs. With Crew you can't
  correct course mid-sentence, so everything it needs has to be written down first: the goal, the rules, the
  checks that count as done, and where to log progress. Because Crew runs `kiro-cli` underneath, both apps used the
  same `.kiro/` steering, hooks and agents.
- We didn't use Kiro IDE or Kiro Web for this project.

### Spec-driven development

**How the specs are structured.** There's one spec per module (`.kiro/specs/<module>/`), matching the module docs
and the team's ownership table. Each spec has three files, and the IDs carry through all of them:

**`requirements.md`**: user stories with EARS acceptance criteria, keyed by the product spec's own IDs.

```markdown
### Requirement 1: Accept a tape
**User Story:** As someone a friend just passed a tape to, I want to accept it in one tap without an account,
so that my 7 days start straight away.
3. `FR-CURSE-003` THE SYSTEM SHALL claim a pass invite atomically, so that two concurrent claims of the same
   token produce exactly one node; the loser receives `409 already_claimed`.
```

**`design.md`**: architecture, interfaces, data models and, most importantly, **correctness properties named
before any code exists**:

```markdown
### Property P-CORE-j: One winner per invite
*For any* set of parallel claims on one invite, exactly one wins; the others get `409 already_claimed`; …
**Validates: FR-CURSE-003, FR-CURSE-004, FR-CURSE-005, FR-CURSE-006** · `supabase/tests/curse-loop.int.test.ts`
```

**`tasks.md`**: small checkbox tasks, each linked to the requirements it satisfies and the property it proves.
The agent does one unchecked task at a time.

**Why we kept the product's IDs instead of Kiro's default `1.1` numbering:** every test file starts with
`// Validates: FR-CURSE-003, P-CORE-j`. `pnpm trace` reads those headers and generates
[`docs/TRACE.md`](docs/TRACE.md) (requirement → property → test → last result), and a guard fails the build if a
test cites an ID that doesn't exist. Spec, tests and traceability report share one ID space.

**How it improved the process**

- **Decisions happened before code.** When the spec contradicted itself (and a 200-requirement spec does), the
  rule was: choose the more private, more conservative option and log it. 83 decisions are written down, so nobody
  "fixes" behaviour that was deliberate.
- **Three people worked in parallel without stepping on each other.** Contracts were agreed first in
  `packages/contracts`. Each spec named its owner, its files and its dependencies.
- **"Done" had a definition.** A requirement with no property or test isn't done, and the trace report shows
  which ones those are.

**Spec-driven vs vibe coding.** We used both, on purpose:

| | Spec-driven | Vibe coding |
|---|---|---|
| **Used for** | Everything with an invariant: the curse lifecycle, invite claims, privacy, candles, bonds, summons, games, stats | UI polish and copy: spacing, motion feel, wording |
| **Why** | These rules have to hold for every input (at most 3 passes, one winner per invite, no name on the wire). You can't eyeball that. | These changes are subjective, quick to see and cheap to undo. A spec would be slower than looking at the screen. |
| **Safety net** | Properties, integration tests, E2E | The same hooks and guards still ran on every write: copy lint, UI bans, privacy scan |

The rule we arrived at: **if a bug would break a promise, spec it. If it would only look a bit off, vibe it.**

### Steering docs

**Strategy: short steering that points to the source of truth.** Each steering file is a tight list of rules the
agent must follow, then a `#[[file:docs/guidelines/….md]]` reference to the full guideline. The rules exist in one
place, and the agent reads the details only when it needs them.

| Mode | Files | Why |
|---|---|---|
| `always` | `product`, `tech`, `structure`, `privacy` | What every change needs: what we're building, the engineering rules, where code goes, and the privacy promise |
| `fileMatch` | `testing`, `voice-and-copy`, `ui-and-accessibility`, `ai-drafting`, `database`, `api-and-contracts`, `games` | Loaded only when the agent touches matching files, so context stays small and relevant |
| `auto` | `spec-workflow` | Loads when a request is about writing or updating a spec |
| `manual` | `spec-decisions` | `#spec-decisions` pulls in the 83-row decisions log on demand |

**What made the biggest difference: putting privacy in always-on steering, as a checklist the agent runs before
it finishes.** The privacy promise touches every module, from migrations and contracts to screens, prompts and
logs, so it can't live in a file that loads only sometimes. It's phrased as five concrete checks rather than a
principle: nothing from the ghost store on the wire, new fields allowlisted, bonds-only reads, no GET writes, no
bodies in logs. An agent can verify each one, and the privacy guards back them up on the whole tree.

Two other rules from steering did a lot of work: **"never weaken a property to make it pass"** and **"when the
spec is unclear, pick the more private option and log it"**.

### Agent hooks

The repository already had guards in git hooks and CI. Kiro hooks moved the cheap ones **into the agent's own
loop**, so problems came back in the same turn instead of at commit time.

| Hook | Trigger | What it automated |
|---|---|---|
| [`session-brief`](.kiro/hooks/session-brief.json) | `SessionStart` | Tells the agent its branch, the module spec to work from, and what's uncommitted. No more "which task was I on?" |
| [`guards-after-write`](.kiro/hooks/guards-after-write.json) | `PostToolUse` (write) | Runs only the guards that cover the file just written: the migration PII check, privacy scan, copy lint or traceability. Failures go straight back to the agent. |
| [`ui-bans-after-write`](.kiro/hooks/ui-bans-after-write.json) | `PostToolUse` (write) | Guard G9 for the UI overhaul: flags retired fonts, bordered "cards" and emoji-as-icons in what the agent just wrote. It ratchets, so old hits are reported and new ones block. |
| [`block-risky-shell`](.kiro/hooks/block-risky-shell.json) | `PreToolUse` (shell) | Exit 2 on `supabase db push`, `--no-verify`, force pushes and reading `.env` files |
| [`contract-privacy-review`](.kiro/hooks/contract-privacy-review.json) | `PostFileSave` (contracts) | An **agent** action: reviews any change to the wire contracts against the privacy rules |
| [`trace-on-stop`](.kiro/hooks/trace-on-stop.json) | `Stop` | Runs the traceability check at the end of every turn |

**What we learned building them:** make guards *hookable*. The after-write hooks read the hook event on stdin, pick
out the paths that were written, and check only those. That keeps them to seconds, so they never get switched off.
lefthook and CI still run the full set.

### Custom agents

We made **one custom agent per code owner**, mirroring `.github/CODEOWNERS`, and used them in **Kiro CLI** (and so
in Crew, which drives it).

| Agent | Owns | Guard rails |
|---|---|---|
| [`curse-and-chain`](.kiro/agents/curse-and-chain.json) | Reducers, contracts, migrations, `/api`, `lib/server` | `supabase db push` denied |
| [`haunted-ui`](.kiro/agents/haunted-ui.json) | Screens, components, design tokens, copy, E2E | Can't write to `/api`; Playwright MCP for real-browser checks |
| [`games-ai-tooling`](.kiro/agents/games-ai-tooling.json) | Game engine and games, AI drafting, OG cards, guards, CI | — |
| [`privacy-reviewer`](.kiro/agents/privacy-reviewer.json) | Nothing: read-only | All file writes denied. Runs the guards on a diff and reports `file:line → rule → fix` |

**Impact:** each agent carries its owner's prompt, resources and **write permissions scoped to its owner's paths**,
so a UI session can't quietly edit a migration and the backend agent can't push to a hosted database. The
reviewer gives a change a privacy pass before a human looks at it. Each agent lists
`file://.kiro/steering/**/*.md` and the skills in its `resources`, because custom agents don't load them by default.

### MCP

**Playwright MCP let the agent see what it built.** Unit tests can say a component renders. Only a browser can
say it looks right at 390 px, that Calm mode really removes the static, or that the demo path fits its 60-second
budget. With Playwright MCP the agent opened the real app at 390×844 and 1280×800, clicked through flows, and
screenshotted each step. The UI overhaul alone produced 238 review screenshots
([`docs/shots/dev-review/`](docs/shots/dev-review/)).

Without it, every visual check would have waited for a human to open a browser, and a long Crew run would have
been blind. A read-only Supabase MCP server is configured in [`.kiro/settings/mcp.json`](.kiro/settings/mcp.json)
but stayed off: database work went through numbered migrations and integration tests against a local stack.

### Property-based testing

**Where we enabled PBT:** everywhere a rule must hold for every input.

| Area | Properties | Examples |
|---|---|---|
| Curse lifecycle and the chain | P-CORE ×10 | One parent per node; no cycles; at most 3 passes; one winner per invite; illegal transitions are no-ops |
| Privacy | P-PRIV ×6 | Redaction never leaks a name token; fragments never reach the server |
| Candles | P-CANDLE ×9 | Flame stays within 0–100; a relight never lowers it; replaying events reproduces the stored value |
| Bonds, summons, stats | P-BOND ×8, P-SUMMON ×6, P-STATS ×3 | Bonds-only visibility; summons auto-confirm correctly; demo activity is never counted |
| Game engine and games | P-ENGINE ×7, P-GAME ×16 | Sealed moves stay hidden until reveal; every game terminates |
| Links, AI, tape | P-LINK ×4, P-AI ×3, P-TAPE ×1 | Openers pass the validator; the flash limiter holds |
| UI overhaul | UIP ×10 | Text contrast holds at **every** point of the cold → warm transition |

Properties run against pure reducers (`reduce(state, event, { now, seed })`), so they take milliseconds: 200
cases on every commit and 20,000 in the nightly deep run. State machines use `fc.commands` model-based tests.

**What PBT caught that unit tests missed**

- **A real privacy leak** ([`docs/pbt/2026-12-04-UIP-08.md`](docs/pbt/2026-12-04-UIP-08.md)). UIP-08 says no line
  of the "What left your phone" receipt contains the ghost's name. fast-check shrank a failure to a name with a
  digit stuck on it: `"Riya2"`. The name tokenizer dropped the digit and searched for "Riya", but the redaction
  regex treated digits as word characters, so "Riya" didn't match inside "Riya2" and the memory note went out
  unredacted. Every unit-test fixture used letters-only names, and so did the older P-PRIV-b generators. The fix is
  a letters-only word boundary in `redact.ts`, with `"Riya2"` added as a permanent regression example.
- **A floating-point edge in candle decay.** P-CANDLE-c ("after the grace period, −5 per day, continuous") failed on
  `[5e-10, 1e-10]` while the module was in progress, an input nobody would write by hand.
- **The gate works on purpose-broken code:** a staged property letting a flame reach 101 was blocked at commit,
  with the shrunk counterexample and seed ([`docs/guards/smoke-tests.md`](docs/guards/smoke-tests.md)).

House rules: **a counterexample is a bug, never a flaky test.** Never narrow a generator or lower `numRuns` to go
green. Record it in `docs/pbt/`, add a regression example, then fix. The `pbt-counterexample` skill walks the agent
through exactly that.

### Kiro powers

**We didn't use powers.** Our "best practices" were mostly project-specific: the six privacy layers, the voice
rules (it teases, never threatens), pure reducers with injected clocks, three-language copy. So we encoded them
ourselves, as steering, nine guards and three skills. The one third-party integration we added was the
**Playwright MCP server**, which we wouldn't have had otherwise.

### What we'd tell the next team

1. **Name the properties before the code.** It's the cheapest moment to find out the spec is ambiguous.
2. **Keep steering short and link the source of truth.** Duplicated rules drift.
3. **Make guards hookable.** If a check reads the hook event and runs on only the touched files, it can run on every write.
4. **Brief Crew like a teammate.** Goal, rules, definition of done, and a log to write to.

---

## Architecture

```mermaid
flowchart LR
  subgraph Phone["On the phone"]
    UI["Screens"] --> API["lib/api.ts<br/>the only fetch + taint scan"]
    GH["lib/ghosts<br/>IndexedDB: names, notes"] -. "never" .-> API
  end
  API -- "strict Zod" --> R["/api/* route"]
  R --> RED["Pure reducer<br/>packages/*-core, games"]
  R --> DB[("Supabase Postgres<br/>RLS: bonds-only")]
  R --> AI["Opener drafting<br/>sees {friend} only"]
  DB -- "Realtime" --> UI
```

Every write follows one path: **strict Zod → pure reducer → write → effects.** Reducers never read the clock or
call `Math.random`; `now` and a seed are injected, which is what makes them property-testable and lets the same
code run in the browser, on the server and in the growth simulator. GET requests never write: link pages and
OG images have no side effects.

<details>
<summary><b>Monorepo map</b></summary>

```
apps/web/              Next.js app: routes, screens, lib/api.ts (chokepoint), lib/ghosts (local-only), lib/server
packages/contracts/    zod schemas for every request, response and Realtime message
packages/chain-core/   curse reducers: node lifecycle, invite rules, stats projection
packages/haunt-core/   bonds, candles, summons, wall, whispers, handles, search
packages/games/        game engine, one module per game, bot, decks (pure: no React)
packages/privacy/      LocalOnly<T>, redaction, payload scanner, fictional fixtures
packages/copy/         strings (en, Hinglish, Hindi), banned words, templates, versioned prompts
packages/chain-sim/    growth simulator (imports chain-core, so it can't drift)
supabase/              11 migrations, RLS, triggers, pg_cron sweep, integration tests
e2e/                   Playwright scenarios E2E-01…26
scripts/guards/        repository guards G1–G9 (Node, no dependencies)
docs/                  guidelines, module docs, ADRs, runbooks, requirements.json, TRACE.md
.kiro/                 steering, specs, hooks, agents, skills, MCP settings
```
</details>

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript 5.9 strict, Tailwind CSS 4, Motion |
| Data | Supabase (Mumbai): Postgres, anonymous auth, Realtime private channels, Storage, `pg_cron` |
| Validation | zod 4, one contracts package for every wire type |
| On-device | IndexedDB (`idb`) for local-only data; WebCrypto AES-GCM for end-to-end encrypted catch-up games |
| AI | Claude via the Anthropic SDK, server-side, with deterministic validation and templates as the fallback |
| The Spread | d3-hierarchy + d3-zoom on Canvas 2D |
| Tests | Vitest, fast-check, Playwright, axe-core |
| Hosting | Vercel + Supabase, with keep-alive from Vercel cron, GitHub Actions and Railway |

## Run it locally

Requires Node ≥ 24, pnpm 10 and Docker (for local Supabase).

```bash
pnpm install
pnpm db:start && pnpm db:reset          # local Supabase: migrations + seed
cp .env.example apps/web/.env.local     # fill in the Supabase values printed by db:start; DRAFT_MODE=mock
pnpm seed:demo --env dev                # creates the demo invite; put its token in DEMO_INVITE_TOKEN
pnpm dev                                # http://localhost:3000, and /demo for the walkthrough
```

`DRAFT_MODE=mock` gives deterministic AI drafts with no API key. Set `ANTHROPIC_API_KEY` and `DRAFT_MODE=live` to
use the real model.

## Quality gates

```bash
pnpm typecheck && pnpm lint      # strict types, ESLint import fences
pnpm test                        # unit
pnpm test:props                  # fast-check, 200 runs (FC_TIER=deep for 20,000)
pnpm test:integration            # RLS, triggers, atomic claims against local Supabase
pnpm e2e                         # Playwright: Pixel 7, iPhone 14, Desktop Chrome
pnpm trace:check                 # every test cites real requirement IDs
pnpm guards                      # every repository guard
```

<details>
<summary><b>Repository guards (pre-commit, pre-push, CI, and Kiro hooks)</b></summary>

| Guard | Fails when |
|---|---|
| **G1** schema + code | A column or contract field could hold personal data; `fetch` or IndexedDB is used outside its module |
| **G2** copy | Banned words (death, threats, superstition), missing en/Hinglish/Hindi keys, over-long OSD lines |
| **G3/G4** properties | Any property is false (per touched package on commit; all of them in CI; deep tier nightly) |
| **G5** demo path | The `/demo` walkthrough takes more than 60 s |
| **G6** OG cards | A link preview isn't 1200×630, is over 300 KB, or drifts from its baseline |
| **G7** traceability | A test cites an unknown requirement ID |
| **G8** secrets | A key appears in the repo or the client bundle |
| **G9** UI bans | Retired fonts, bordered cards or emoji-as-icons in new UI code |

Each guard was run once against a deliberately bad change to prove that it blocks it:
[`docs/guards/smoke-tests.md`](docs/guards/smoke-tests.md).
</details>

## Documentation

| | |
|---|---|
| [`.kiro/README.md`](.kiro/README.md) | The Kiro setup, explained, as a guide for building a product with Kiro |
| [`docs/requirements.json`](docs/requirements.json) | All 202 requirements, 73 properties and 26 E2E scenarios (canonical text) |
| [`docs/TRACE.md`](docs/TRACE.md) | Requirement → property → test → last result, generated |
| [`docs/modules/`](docs/modules/) | One design doc per module |
| [`docs/adr/`](docs/adr/) | Architecture decisions (pure reducers, privacy architecture, GET never mutates, …) |
| [`docs/guidelines/`](docs/guidelines/) | Product, tech, privacy, testing, voice, accessibility, AI prompt policy |
| [`docs/runbooks/`](docs/runbooks/) | What to do when AI, Realtime or the database is down, or a photo is reported |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Ownership, branches, commit format, guards |

## Credits and license

MIT, see [LICENSE](LICENSE). Fonts, sounds and images, and where they came from, are listed in
[`docs/CREDITS.md`](docs/CREDITS.md). Nothing comes from any cursed-tape film: no imagery, names, footage, music or
quotes.

Built with [Kiro](https://kiro.dev).
