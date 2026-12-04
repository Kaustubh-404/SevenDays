# Seven Days

[![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7B61FF)](.kiro/README.md)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

**A cursed tape that only lifts when you text a friend you've lost touch with. Then The Haunt keeps you close.**
*Be kind. Rewind.*

<p align="center">
  <img src="docs/shots/latest/e2e-02-1280x800-1-cold.png" width="49%" alt="The cold open: a cursed tape on an old TV, with the screener chapter list on the right">
  <img src="docs/shots/latest/e2e-02-1280x800-5-lift.png" width="49%" alt="The curse lifts: a real candle over the tape label, crossed out and stamped REWOUND">
</p>

Seven Days turns a spooky chain-letter trope into a reason to message someone you miss. The curse is the excuse;
the ghost is a friend you drifted from (never someone who died); the candle is how warm a friendship is. Every
spooky element does a job, and nothing bad happens. Promise.

**Try it in 60 seconds:** open `/demo`. No login, works on a laptop. The beat-by-beat guide is in [DEMO.md](DEMO.md).

---

## Contents

- [What it does](#what-it-does)
- [The look: Tape & Lantern](#the-look-tape--lantern)
- [Privacy: your ghost's name never leaves your phone](#privacy-your-ghosts-name-never-leaves-your-phone)
- [How we built it with Kiro](#how-we-built-it-with-kiro)
- [Running it locally](#running-it-locally)
- [Repository map](#repository-map)
- [Tests and guards](#tests-and-guards)
- [Credits and licence](#credits-and-licence)

---

## What it does

**1. Seven Days, the door.** A friend passes you a tape. It plays on an old TV and a 7-day countdown starts.

1. Pass it to one friend you already talk to.
2. Name your ghost, someone you've drifted from. The name stays on your device.
3. Get help with the first line: the AI writes three openers and only ever sees a blank where the name goes.
4. Send it yourself, on WhatsApp or any app, and tap **I sent it**.
5. The TV dies to a dot, a match strikes, a candle catches, and the curse lifts.
6. Pass the tape to two more friends.

Day 7 without a lift is "forgiven", never doomed. One Rewind gives you 7 more days.

**2. The Haunt, the house.** Once you're back in touch, you stay close:

- **Candles.** One per friendship. It burns down when you go quiet and relights when you play, post or plan together.
- **The Arcade.** Two-player games: Coffin Drop, Trick or Treat, Since We Last Spoke, Remember When, Tracking.
- **The Wall.** Polaroids hung on a string, visible only to your bonds.
- **Summons.** Plans as "NOW SHOWING" posters that keep rising until they get a date.
- **The Spread.** A live, anonymous map of every curse, wound on a tape reel. Rewind it and watch it grow back.

<p align="center">
  <img src="docs/shots/latest/e2e-02-1280x800-4-drafts.png" width="49%" alt="Three AI openers on index cards, and a receipt showing exactly what left the browser">
  <img src="docs/shots/latest/e2e-02-1280x800-8-haunt.png" width="49%" alt="The Haunt: friends as tape spines, each with its own candle">
</p>

## The look: Tape & Lantern

The interface is one costume with two worlds on a single dial, `--temp`:

| | The curse world (`--temp: 0`) | The kindness world (`--temp: 1`) |
|---|---|---|
| Mood | A rented tape on an old TV: cathode blue, static, a VCR counting down | A power-cut night: candles, paper, shadow puppets on the wall |
| Where | `/t`, the cold open | `/r`, The Haunt, the Wall, the Arcade, Summons |
| Bridge | The curse flow warms through twilight (0.15 → 0.5) as you write the message | At the lift the TV powers off and the room comes up in candlelight |

- **Containers are objects, not cards.** Content sits on rental slips, cassette labels, receipts, index cards,
  J-cards, game boxes and posters: real DOM text on scanned paper textures. There are no bordered rounded cards anywhere.
- **The candle is real footage.** A filmed flame is cut out frame by frame and played as a 24-frame sprite. Its height is
  the friendship's health, and the accessible name keeps the number ("Candle with Meera: flickering, 62 of 100").
- **Seven timed hero moments** (insert the tape, the lights go out, someone remembered you, a candle relights, a
  Polaroid develops, a Coffin Drop win, the Spread rewinds). Each is a pure timeline table with a Calm version.
- **Calm and accessibility are first-class.** Reduced motion is respected everywhere, a flash limiter caps bursts
  at 3 per second, every sound has a caption, and text keeps at least 4.5:1 contrast at every temperature (tested as a property).
- **Device tiers.** A frame-time probe picks `high / mid / low / calm` effects, so a ₹10k Android gets the same story
  with lighter effects.

The full direction is in [docs/design/ui-brief.md](docs/design/ui-brief.md).

## Privacy: your ghost's name never leaves your phone

This is the product's promise, and it is enforced in six layers:

1. **The schema has nowhere to put it.** No column can hold a ghost's name, number or a free-text note; a guard fails
   any migration that tries.
2. **One local module.** Ghost names live only in `apps/web/src/lib/ghosts` (IndexedDB) as a branded `LocalOnly<T>`
   type that can't be passed to a request type without a compile error.
3. **One network chokepoint.** Every client request goes through `lib/api.ts`, which scans the body and URL at
   runtime and blocks anything that contains a stored name or number.
4. **Redaction before the AI.** The model gets `{friend}` and a few chips, never free text. The screen shows a
   receipt of exactly what left the device, and the server re-checks for personal data.
5. **Fragments only.** A passer's display name travels in the URL fragment (`#f=`), which browsers never send to servers.
6. **A canary.** An end-to-end test runs the whole loop with the ghost "Zq Canary Ghostname" and records every
   request, header and Realtime frame to prove it never leaves.

Catch-up games are end-to-end encrypted (AES-GCM, key in `#k=`). There are no third-party analytics SDKs and no
contact upload.

---

## How we built it with Kiro

Seven Days was built end to end with Kiro: 21 product modules plus one cross-cutting UI overhaul spec, 202
requirements, 73 named correctness properties, 47 property-test files and 17 Playwright scenarios. The complete
setup is committed in [`.kiro/`](.kiro/README.md) so judges can read exactly what the agent was given.

### Kiro apps

- **Kiro CLI** was the main workhorse: long autonomous runs, shell-heavy work (builds, Playwright, Lighthouse,
  ffmpeg asset processing) and orchestrating sub-agents in parallel.
- Hooks with the `PostFileSave` trigger (the contract privacy review) are written for editor sessions, where a save
  is the natural checkpoint; the CLI runs used the `PreToolUse`, `PostToolUse`, `SessionStart` and `Stop` hooks.

### Spec-driven development

Every module started as a Kiro spec in `.kiro/specs/<module>/`, written before any code:

- **`requirements.md`**: user stories with EARS acceptance criteria (`WHEN … THE SYSTEM SHALL …`). We kept the
  product spec's own IDs (`FR-CURSE-003`) instead of Kiro's `1.1` numbering, so requirements, test headers and the
  traceability report share one ID space. The IDs are extracted once into `docs/requirements.json`.
- **`design.md`**: architecture, interfaces, data, error handling, and **correctness properties named before code**
  (`P-CORE-a`: "every non-root node has exactly one parent"). Each property becomes a fast-check test.
- **`tasks.md`**: small checkbox tasks, each naming its requirements, the files it touches and the check that proves it.

The loop that made it work:

1. Every test file starts with `// Validates: FR-…, P-…`.
2. `pnpm trace` generates [docs/TRACE.md](docs/TRACE.md) (requirement → property → test → last result).
3. The `Stop` hook fails the turn if a test cites an ID that doesn't exist.

The spec can't silently drift from the code. When the spec was ambiguous, the agent picked the more private,
more conservative option and logged it with the `spec-decision` skill: 83 decisions in
[docs/spec-decisions.md](docs/spec-decisions.md).

**The UI overhaul** (`.kiro/specs/ui-overhaul/`) was a different, design-first spec: the look lived in a brief
(`docs/design/ui-brief.md`), requirements got their own `UI-…` IDs with the product requirements they keep or change
named next to them, and ten properties (UIP-01…10) were named before any screen was touched.

**Compared with vibe coding.** Vibe coding got us a first screen fast. The spec got us a privacy model that held
across 21 modules, behaviour that didn't regress when the whole UI was replaced overnight, and a test suite that
already knew what "correct" meant. When the overhaul re-skinned every screen, the existing E2E suite and properties
caught behaviour changes immediately, because they encoded requirements rather than markup.

### Steering

Steering lives in `.kiro/steering/`, using every inclusion mode:

| File | Inclusion | Why |
|---|---|---|
| `product.md`, `tech.md`, `structure.md`, `privacy.md` | `always` | The non-negotiables: what the product refuses to be, pure reducers, import fences, the privacy rules |
| `ui-world.md`, `ui-and-accessibility.md` | `fileMatch` on `apps/web/src/**`, `packages/copy/**`, `e2e/**` | The look and the UI bans, only when UI files are in play |
| `database.md`, `api-and-contracts.md`, `games.md`, `ai-drafting.md`, `voice-and-copy.md`, `testing.md` | `fileMatch` | Area rules, loaded only near matching files |
| `spec-workflow.md` | `auto` | Loads when a request is about writing a spec |
| `spec-decisions.md` | `manual` (`#spec-decisions`) | Pulls in the decisions log on demand |

**The strategy that mattered most:** keep each steering file short and make it point at one source of truth with
`#[[file:…]]` (a guideline, an ADR, the design brief) instead of restating it. The always-on context stays small,
the rules exist in one place, and the agent reads the long document only when it is relevant. The second biggest
win was writing steering as **checklists the agent can verify** ("Haunt reads are bonds-only; no `using (true)` RLS
except on `stats`") rather than as prose.

### Custom agents

`.kiro/agents/` holds one agent per code owner, plus a reviewer:

| Agent | Scope | Tools and extras |
|---|---|---|
| `curse-and-chain` | Reducers, contracts, migrations, RLS, API routes | Supabase MCP (read-only, dev project); `db push` denied |
| `haunted-ui` | Screens, components, the design system, copy, accessibility, E2E | Playwright MCP |
| `games-ai-tooling` | Game engine and games, AI drafting, OG images, guards, CI | — |
| `privacy-reviewer` | Read-only review of a diff against privacy, voice and accessibility rules | `write` denied |

Each agent loads the steering and skills it needs through `resources`, so it starts every session knowing its rules.

**How they changed the build.** The UI overhaul was run as an orchestration: the lead session built the foundations
(tokens, fonts, the object kit, the timeline player), wrote a shared brief (`docs/design/agent-brief.md`), then
dispatched `haunted-ui` and `games-ai-tooling` sub-agents **in parallel** on disjoint file sets:

- tape and curse flow;
- the Haunt;
- the Arcade;
- Wall, Summons and OG images;
- `/demo`;
- the Spread.

Each sub-agent ran on its own dev server and build directory (`NEXT_DIST_DIR`) so they couldn't collide. Six phases
that would have run one after another ran at the same time, and each agent reported back the tests it changed and why.

### Agent hooks

| Hook | Trigger | What it automates |
|---|---|---|
| `session-brief` | `SessionStart` | Tells the agent its branch, its module spec and what is uncommitted, and warns if it's on `main` |
| `guards-after-write` | `PostToolUse` (write) | Runs only the guards that cover the file just written: privacy scan for web code and contracts, migration PII check, copy lint for strings, traceability for tests. A failure goes straight back to the agent |
| `ui-bans-after-write` | `PostToolUse` (write) | Flags the design brief's bans in UI files: bordered cards, retired fonts, emoji used as icons, DEMO badges, text under 12 px |
| `block-risky-shell` | `PreToolUse` (shell) | Blocks pushes to hosted Supabase, `--no-verify`, force pushes and reading `.env` files |
| `contract-privacy-review` | `PostFileSave` on `packages/contracts/src/*.ts` | An **agent** hook: reviews any contract change against the privacy rules and reminds the owner to sign off |
| `trace-on-stop` | `Stop` | Fails the turn if a test cites a requirement ID that doesn't exist |

**The biggest improvement:** mistakes are caught in the same turn that makes them. The UI bans guard started as a
ratchet over **522 existing violations** and ended at **zero**. Because the hook rejected any new hit as the
agents wrote, the count only ever went down, even with six agents writing at once. The same scripts run in
pre-commit (lefthook) and CI, so the hooks are fast local versions of checks that can't be skipped.

### MCP

`.kiro/settings/mcp.json` configures two servers:

- **Playwright MCP** (`@playwright/mcp`): gives the UI agent a real browser for navigating, snapshots,
  screenshots and resizing, so it can look at the screen it just changed at 360, 390 and 1280 px instead of
  guessing from code. This is what made "look at every screenshot and fix what's off" a workflow the agent could
  run on its own. Where the MCP browser wasn't available on a machine, the agents fell back to the repo's own
  `@playwright/test` scripts (`scripts/ui/shots.mjs`) with the same result.
- **Supabase MCP** (`@supabase/mcp-server-supabase`, `--read-only`, dev project only): lets the data agent inspect
  the schema, RLS policies and rows while writing migrations and RLS tests, without ever being able to write to a
  hosted database. It's off by default and enabled per machine with a token.

### Property-based testing

Domain logic is pure reducers (`reduce(state, event, { now, actor, seed })`), so almost every rule is a fast-check
property: **47 property files**, a fast tier on every commit (200 runs) and a nightly deep tier (20,000 runs) that
opens an issue on failure. We used PBT for:

- **State machines:** the curse lifecycle, bonds, summons and the game engine, driven with `fc.commands`.
- **Invariants:** one parent per node, at most 3 passes, candle bands and flame math matching the SQL twin within 1e-9, no
  sealed move visible before reveal.
- **Privacy:** redaction never lets a name token through, and the chokepoint blocks every stored name and number.
- **Safety and the UI:** the flash limiter never allows more than 3 flashes per second; every hero timeline matches the
  brief and its Calm variant has no movement; text keeps at least 4.5:1 contrast at every `--temp`; device tiers never promote.

**A real bug PBT caught that unit tests missed.** UIP-08 says the "What left your phone" receipt can never show the
ghost's name. Its generator produced a name with a digit glued to it (`"Riya2"`). Memory redaction split the name
into the token "Riya", but its word boundary treated digits as letters, so "Riya" didn't match inside "Riya2", and
**the full name reached the AI request.** Every unit test used names like "Riya". The fix, the seed, the replay
command and a regression example are recorded in [docs/pbt/2026-12-04-UIP-08.md](docs/pbt/2026-12-04-UIP-08.md),
following the `pbt-counterexample` skill: never weaken the property, fix the code.

### Skills and powers

Kiro skills give the agent repeatable procedures with bundled expertise. Ours, in `.kiro/skills/`:

- **`new-game`**: scaffolds a game on the shared engine with `pnpm new:game` (doc, reducer, bot, deck, properties,
  E2E stub), then walks the seven hand-wiring steps.
- **`pbt-counterexample`**: what to do when a property fails: capture, replay, record, regression, fix.
- **`spec-decision`**: log an ambiguity in the decisions log and update every document that depends on it.

Third-party tooling the agent drove that we wouldn't otherwise have used this deeply:

- the **Impeccable** design-quality detector (`npx impeccable detect`, config in `.impeccable/`);
- **Lighthouse** for mobile performance (from 72 to 87–88 on `/demo`);
- **ffmpeg, fontTools and potrace**, used for subsetting fonts, trimming foley, cutting the candle footage into an alpha sprite and tracing silhouettes;
- **axe-core** for accessibility.

<!-- TEAM: list the Kiro powers you activated here (name → what it gave you), e.g.
| Power | What it gave us |
|---|---|
| … | … |
-->

---

## Running it locally

Requirements: Node ≥ 24, pnpm 10.18.2, Docker (for local Supabase).

```bash
pnpm install
pnpm db:start && pnpm db:reset          # local Supabase: migrations + seed
cp .env.example apps/web/.env.local     # fill the Supabase values printed by db:start; DRAFT_MODE=mock
pnpm dev                                # http://localhost:3000, then open /demo
```

A production build for recording or Lighthouse:

```bash
bash scripts/ui/prod-up.sh              # pnpm build, then next start on :3000
node scripts/ui/shots.mjs demo /demo    # production screenshots into docs/shots/latest/
```

## Repository map

| Path | What |
|---|---|
| `apps/web` | Next.js 16 app: routes, screens, the `lib/api.ts` privacy chokepoint, `lib/ghosts` (the only IndexedDB code) |
| `apps/web/src/components/objects` | The object kit: TV, Cassette, Candle, RentalSlip, Receipt, Polaroid, Poster … |
| `packages/contracts` | Zod schemas for every request, response and Realtime message |
| `packages/chain-core`, `haunt-core`, `games` | Pure reducers: the curse, bonds and candles, the game engine |
| `packages/privacy` | `LocalOnly<T>`, redaction, the payload scanner, fictional fixtures |
| `packages/copy` | Strings in English, Hinglish and Hindi; banned words; AI prompt versions |
| `supabase/` | Migrations, RLS, triggers, integration tests |
| `e2e/` | Playwright scenarios E2E-01…26 (Pixel 7, iPhone 14, Desktop Chrome) |
| `scripts/guards` | Repository guards G1–G9 (Node, no dependencies) |
| `scripts/assets` | Asset processing: fonts, textures, sound, icons, captures |
| `docs/` | Guidelines, ADRs, module docs, the design brief, `requirements.json`, `TRACE.md`, spec decisions |
| `.kiro/` | Steering, specs, hooks, custom agents, skills, MCP settings |

## Tests and guards

```bash
pnpm typecheck && pnpm lint             # TypeScript strict, ESLint with import fences
pnpm test                               # unit tests (Vitest)
pnpm test:props                         # fast-check properties (pnpm test:props:deep for 20,000 runs)
pnpm test:integration                   # RLS, triggers and the claim RPC against local Supabase
pnpm e2e                                # Playwright on Pixel 7, iPhone 14 and Desktop Chrome
pnpm e2e:demo                           # the 60-second demo path with per-beat budgets
pnpm guards                             # G1 privacy … G9 UI bans
pnpm trace:check                        # every test cites a real requirement ID
```

The guards are G1 privacy (code scan and migration PII check), G2 copy lint, G3/G4 per-module properties, G6 OG
snapshots, G7 traceability, G8 secrets and G9 UI bans. They run in hooks, pre-commit and CI. Contribution rules
are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and licence

MIT for the code. Fonts (OFL), icons (MIT), CC0 sounds and textures, and the candle footage are credited in
[docs/CREDITS.md](docs/CREDITS.md), with one row per shipped file in [ASSETS.md](ASSETS.md).

Candle footage: "027 Lighting And Blowing Of A Candle (Slow Motion)" by **Giles Laurent**,
[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:027_Lighting_And_Blowing_Of_A_Candle_(Slow_Motion)_Video_By_Giles_Laurent.webm),
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). It was trimmed, cropped and cut out; the derived
sprites and stills are shared under the same licence.

Nothing in Seven Days comes from any cursed-tape film. All personas and fixtures are fictional.
