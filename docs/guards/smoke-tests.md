# Guard smoke tests

Each guard was run once against a deliberately bad change, to prove that it blocks it (spec §20 step 0.5: "a deliberately bad change is blocked once"), and once against the real tree. Everything below is real terminal output from 2026-12-02. Only two edits were made:
- the session's temporary directory is shown as `$SCRATCH`;
- long fast-check stack traces are cut where marked.

No bad file was left in the repository. The bad migration, the fake key and the fake bundle lived only in `$SCRATCH`. The temporary G7 test file was deleted right after the run, and so was the G6 baseline written by the fake server.

Re-run them with the commands shown. Bad fixtures must stay outside `supabase/migrations`, `packages/` and `apps/`, or under a path that no guard scans.

| Guard | Bad change | Result | Real tree (2026-12-02) |
|---|---|---|---|
| G1 schema (`migration-pii-check.mjs`) | a migration adding `ghost_name text` and `ghost_phone bigint` | **blocked**, exit 1 | exit 0 (10 migrations) |
| G1 code (`privacy-scan.mjs`) | `lib/api.ts` importing `lib/ghosts`, a component calling `fetch(` and `indexedDB`, contract fields `ghostName` and `friendPhone` | **blocked**, exit 1 | exit 0 |
| G2 (`copy-lint.mjs`) | banned phrases in copy, a deck and a prompt; a missing Hinglish key; a 41-character OSD line | **blocked**, exit 1 | exit 1: 7 real findings in game decks (see below) |
| G3 (`props-gate.mjs`) | a staged property that lets a candle exceed 100 | **blocked**, exit 1, with the shrunk counterexample and seed | red while chain-core and haunt-core were in progress (see below) |
| G6 (`og-snapshots.mjs`) | a card that is 1200×600, two missing cards, and a card that changed | **blocked**, exit 1 | exit 0: the 4 static cards are 1200×630 and 61–86 KB against a running dev server; skipped when no server runs |
| G7 (`trace.mjs --check`) | a test citing `FR-CURSE-999` and `P-NOPE-z` | **blocked**, exit 1 | exit 0 (warns about P0 requirements with no test) |
| G8 (`secrets-scan.mjs`) | a file holding a fake `sk-ant-` key; a fake client bundle with an `sb_secret_` key and a `service_role` JWT | **blocked**, exit 1 (matches redacted; an `anon` JWT is correctly ignored) | exit 0 |

## G1: migration PII check

A temporary copy of `supabase/migrations` plus `0099_smoke_ghost_names.sql`:

```sql
create table public.ghosts (
  id          uuid primary key default gen_random_uuid(),
  node_id     uuid not null references public.nodes(id),
  ghost_name  text not null
);
alter table public.nodes add column ghost_phone bigint;
```

```text
$ MIGRATIONS_DIR=$SCRATCH/badmig node scripts/guards/migration-pii-check.mjs
[G1 migration-pii-check] scanned 11 migrations, 239 column definitions in $SCRATCH/badmig
  info  $SCRATCH/badmig/0002_curse.sql:38  nodes.ghost_replied_at timestamptz: name matches "ghost" but the type cannot hold a name or number (ok)

[G1 migration-pii-check] FAILED: 3 violations
  FAIL  $SCRATCH/badmig/0099_smoke_ghost_names.sql:5  ghosts.ghost_name text: column name looks like personal data ("ghost") and is not on piiNameAllowlist
  FAIL  $SCRATCH/badmig/0099_smoke_ghost_names.sql:5  ghosts.ghost_name text: new text column is not on the textColumns allowlist (spec §15.3)
  FAIL  $SCRATCH/badmig/0099_smoke_ghost_names.sql:7  nodes.ghost_phone bigint: column name looks like personal data ("ghost") and is not on piiNameAllowlist

The server must have nowhere to put a ghost's name or number (§15.4 layer 1).
If the column is legitimate: add a row to spec §15.3 with a reason, then add it to
scripts/guards/column-allowlist.json in the same pull request (owner A reviews).
[exit 1]
```

The real tree:

```text
$ node scripts/guards/migration-pii-check.mjs
[G1 migration-pii-check] scanned 10 migrations, 235 column definitions in supabase/migrations
  info  supabase/migrations/0002_curse.sql:38  nodes.ghost_replied_at timestamptz: name matches "ghost" but the type cannot hold a name or number (ok)
[G1 migration-pii-check] OK: no PII-looking or unlisted text/jsonb columns.
[exit 0]
```

## G1: static privacy scan

A temporary checkout (`--root`):
- `apps/web/src/lib/api.ts` imports `./ghosts` and calls `fetch`;
- `components/Bad.tsx` calls `fetch("/api/stats")` and `indexedDB.open`;
- a route handler calls `fetch` (allowed);
- a contract declares `ghostName` and `friendPhone`.

```text
$ node scripts/guards/privacy-scan.mjs --root $SCRATCH/g1tree
[G1 privacy-scan]
  A chokepoint: apps/web/src/lib/api.ts checked
  B/C egress + IndexedDB: 4 files in apps/web/src
  D contract fields: 1 file in packages/contracts/src
[G1 privacy-scan] FAILED: 5 findings
  FAIL  [A] apps/web/src/lib/api.ts:1  imports ./ghosts: lib/ghosts must never reach lib/api.ts (§15.4 layer 2)
  FAIL  [B] apps/web/src/components/Bad.tsx:3  fetch( outside the chokepoint; call lib/api.ts instead (§15.4 layer 3)
  FAIL  [C] apps/web/src/components/Bad.tsx:3  IndexedDB outside lib/ghosts (the only local store, §15.4 layer 2)
  FAIL  [D] packages/contracts/src/curse.ts:2  contract field "ghostName" looks like personal data; not on scripts/guards/privacy-allowlist.json
  FAIL  [D] packages/contracts/src/curse.ts:2  contract field "friendPhone" looks like personal data; not on scripts/guards/privacy-allowlist.json
[exit 1]
```

```text
$ node scripts/guards/privacy-scan.mjs
[G1 privacy-scan]
  A chokepoint: apps/web/src/lib/api.ts checked
  B/C egress + IndexedDB: 118 files in apps/web/src
  D contract fields: 17 files in packages/contracts/src
[G1 privacy-scan] OK: no privacy leaks found.
[exit 0]
```

## G2: copy lint

A temporary checkout (`--root`) with a small `banned.ts`, English and Hinglish string files, a prompt and a game deck:

```text
$ node scripts/guards/copy-lint.mjs --root $SCRATCH/g2tree
[G2 copy-lint]
  note  banned list: 10 entries from packages/copy/src/banned.ts
  scanned 2 string files, 0 template files, 1 prompt, 1 deck, 0 locale JSONs
  warn  hi string file not found in packages/copy/src (expected strings.hi.ts) — Hindi is stretch; parity is checked once the file exists
[G2 copy-lint] FAILED: 5 problems
  FAIL  packages/copy/src/strings.en.ts:4  banned "before it's too late": "Do it before it's too late {x}"
  FAIL  packages/games/src/decks/coffin-drop.json:1  banned "grave of {person}" in en.1: "The grave of Riya is cold"
  FAIL  packages/copy/src/prompts/opener.v1.md:5  banned "dead": "Your friend is dead to you."
  FAIL  packages/copy/src/strings.hinglish.ts:1  2 keys missing in hinglish: CP-GAME-05, CP-WA-01
  FAIL  packages/copy/src/strings.en.ts:4  OSD line in "tape.osdLine" is 41 characters (max 32): "SOMEONE PASSED YOU A TAPE AND IT IS LONG."

Tone rules: docs/guidelines/voice-and-culture.md. Ghost means drifted, never dead; it teases, never threatens.
[exit 1]
```

The real tree:

```text
$ node scripts/guards/copy-lint.mjs
[G2 copy-lint]
  note  banned.ts has no exported string arrays; using the §17.11 fallback list
  note  banned list: 45 entries from packages/copy/src/banned.ts
  scanned 3 string files, 1 template file, 1 prompt, 7 decks, 0 locale JSONs
[G2 copy-lint] FAILED: 3 problems
  FAIL  packages/copy/src/strings.en.ts:25  banned "died": "ch with, not someone who died.…"
  FAIL  packages/copy/src/prompts/opener.v1.md:8  banned "death": "etters, tapes, bad luck, death, ghosts or haunting. This message is be…"
  FAIL  packages/copy/src/prompts/opener.v1.md:8  banned "bad luck": "s, chain letters, tapes, bad luck, death, ghosts or haunting. This mes…"

Tone rules: docs/guidelines/voice-and-culture.md. Ghost means drifted, never dead; it teases, never threatens.
[exit 1]
```

The 7 findings on the real tree are genuine. `packages/copy/src/banned.ts` bans Hindi "भूत" ("bhoot means the spirit of someone who died: the product's 'ghost' is never that"), and it bans "bewakoof" as an insult. Several Hindi lines in the game decks use "भूत", and one Hinglish Kavya line uses "bewakoof". The deck owner needs to reword those lines, or the copy owner needs to add a reviewed allowance to `banned.ts`. The guard should not be weakened.

## G3: per-module properties

A temporary root with the guard scripts, the vitest config and a staged package `packages/zz-smoke`, whose property claims a flame stays within 0–100 but never caps it:

```text
$ node scripts/guards/props-gate.mjs   # staged: a deliberately broken property in packages/zz-smoke
[G3 props-gate] 2 changed files (staged); packages in scope: packages/zz-smoke, apps/web/src
[G3 props-gate] FC_TIER=fast pnpm exec vitest run --project props --passWithNoTests packages/zz-smoke
 RUN  v5.1.2 $SCRATCH/g3root
 ❯ |props| packages/zz-smoke/src/broken.prop.test.ts (1 test | 1 failed) 15ms
   × P-CANDLE-a: 0 <= flame <= 100 14ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |props| packages/zz-smoke/src/broken.prop.test.ts > P-CANDLE-a: 0 <= flame <= 100
Error: Property failed after 7 tests
{ seed: 251163485, path: "6:2:1:0:0:0", endOnFailure: true }
Counterexample: [64,37]
Shrunk 5 time(s)
Hint: Enable verbose mode in order to have the list of all failing values encountered during the run
   […fast-check stack frames omitted…]
 ❯ packages/zz-smoke/src/broken.prop.test.ts:9:6
      7|
      8| it("P-CANDLE-a: 0 <= flame <= 100", () => {
      9|   fc.assert(
       |      ^
     10|     fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0,…
     11|       const f = flameNow(stored, relight);
Caused by: AssertionError: expected 101 to be less than or equal to 100
 ❯ packages/zz-smoke/src/broken.prop.test.ts:13:17
   […fast-check stack frames omitted…]
 ❯ packages/zz-smoke/src/broken.prop.test.ts:9:6
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
 Test Files  1 failed (1)
      Tests  1 failed (1)
   Start at  15:35:00
   Duration  260ms (transform 41%, setup 29%, tests 18%, import 7%, worker 5%)
[G3 props-gate] FAILED after 1.2s. A property is false: read the shrunk counterexample above, record it in docs/pbt/<date>-<P-ID>.md, add a regression example, then fix the code. Never weaken the property.
[exit 1]
```

The real tree (`--all`, fast tier):

```text
$ node scripts/guards/props-gate.mjs --all
[G3 props-gate] --all; packages in scope: packages, apps/web/src
[G3 props-gate] FC_TIER=fast pnpm exec vitest run --project props --passWithNoTests packages apps/web/src
 FAIL  |props| packages/chain-core/src/node.prop.test.ts > illegal pairs (P-CORE-i) > every illegal (state, event) returns illegal_transition and leaves the node unchanged
 Test Files  1 failed | 15 passed (16)
      Tests  1 failed | 61 passed (62)
[G3 props-gate] FAILED after 8.2s. A property is false: read the shrunk counterexample above, record it in docs/pbt/<date>-<P-ID>.md, add a regression example, then fix the code. Never weaken the property.
[exit 1]
```

The one failure on the real tree is in work in progress in `packages/chain-core` (owner A). Its coverage assertion in the P-CORE-i test expects the random walks to reach every state, but in this run they never reached `lifted`.

Later runs of the same command gave different results while other engineers were committing. One `pnpm guards` run passed. Another failed on `packages/haunt-core/src/candle.prop.test.ts`, which was also work in progress:

```text
 FAIL  |props| packages/haunt-core/src/candle.prop.test.ts > P-CANDLE-c: grace then 5 per day, continuous > after the grace window it falls by exactly 5 per day until it hits 0
Error: Property failed after 117 tests
Counterexample: [5e-10,1e-10]
Caused by: AssertionError: expected 5e-10 to be close to +0, received difference is 5e-10, but expected 5e-10
```

The fast tier draws new random inputs on every run, so a property that fails on only some runs is still a real bug. Follow `docs/pbt/README.md`.

## G6: OG snapshots

A throwaway local server stood in for the app. The tape cards were skipped because no fixture tokens were set.

```text
$ OG_BASE_URL=http://localhost:3999 node scripts/guards/og-snapshots.mjs   # fake server: og-default 1200×630, og-game 1200×600, others 404
  skip  tape-en-day1: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  skip  tape-en-day6: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  skip  tape-hinglish-day1: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  skip  tape-hinglish-day6: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  skip  tape-hi-day1: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  skip  tape-hi-day6: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  skip  ghost-card: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)
  ok    static-og-default  1200×630  10 KB  new baseline saved
  FAIL  static-og-game  1200×600  10 KB  
  FAIL  static-og-haunt  ?  0 KB  
  FAIL  static-og-summon  ?  0 KB  
[G6 og-snapshots] FAILED: 3 cards
  FAIL  static-og-game (/og/og-game.png): 1200×600, expected 1200×630
  FAIL  static-og-haunt (/og/og-haunt.png): HTTP 404; content-type missing; not a PNG or JPEG
  FAIL  static-og-summon (/og/og-summon.png): HTTP 404; content-type missing; not a PNG or JPEG

WhatsApp previews break silently. Runbook: docs/runbooks/whatsapp-preview.md (OG_STATIC=1 fallback).
[exit 1]
```

The same URL then served a different image (the baseline came from the run above):

```text
$ OG_BASE_URL=http://localhost:3999 node scripts/guards/og-snapshots.mjs --only static-og-default   # same URL now serves a different image
  FAIL  static-og-default  1200×630  10 KB  pixel diff 95.54%
[G6 og-snapshots] FAILED: 1 card
  FAIL  static-og-default (/og/og-default.png): pixel diff 95.54% > 2% (run with --update if intended)

WhatsApp previews break silently. Runbook: docs/runbooks/whatsapp-preview.md (OG_STATIC=1 fallback).
[exit 1]
```

The real tree, against a teammate's running `pnpm dev`. The 7 skipped tape and ghost cards are not shown; they need fixture tokens. The baselines this run wrote were then deleted, so the OG owner sets them on purpose with `--update` once the cards are final:

```text
$ node scripts/guards/og-snapshots.mjs   # a teammate's `pnpm dev` was running on :3000
  ok    static-og-default  1200×630  77 KB  new baseline saved
  ok    static-og-game  1200×630  61 KB  new baseline saved
  ok    static-og-haunt  1200×630  86 KB  new baseline saved
  ok    static-og-summon  1200×630  70 KB  new baseline saved
[G6 og-snapshots] OK: 4 cards checked against http://localhost:3000.
[exit 0]
```

The real tree, with no server running:

```text
$ node scripts/guards/og-snapshots.mjs   # no server running
[G6 og-snapshots] skipped: no server reachable at http://localhost:3000 (start one with `pnpm dev` or set OG_BASE_URL).
[exit 0]
```

## G7: traceability

A temporary test file `scripts/guards/zz-trace-smoke.test.ts` with this header:

```ts
// Validates: FR-CURSE-002, P-CORE-a…c, P-NOPE-z
// E2E: E2E-01...02, FR-CURSE-999
```

```text
$ node scripts/guards/trace.mjs --check   # with a temporary scripts/guards/zz-trace-smoke.test.ts citing unknown IDs
[G7 trace] 27 test files found, 27 with a Validates header
  warn  58 P0 requirements with no test yet: FR-CURSE-001, FR-CURSE-022, FR-TAPE-001, FR-TAPE-002, FR-TAPE-003, FR-TAPE-004, FR-TAPE-005, FR-TAPE-007, FR-TAPE-010, FR-TAPE-011, FR-LINK-002, FR-LINK-003, FR-LINK-004, FR-LINK-005, FR-LINK-006, FR-LINK-007, FR-LINK-009, FR-LINK-010, FR-LINK-011, FR-GHOST-002, FR-GHOST-003, FR-GHOST-004, FR-GHOST-006, FR-GHOST-007, FR-GHOST-009, FR-AI-001, FR-AI-002, FR-AI-003, FR-AI-004, FR-AI-005, FR-AI-006, FR-AI-007, FR-AI-008, FR-AI-009, FR-DEMO-003, FR-DEMO-006, FR-PRIV-001, FR-PRIV-002, FR-PRIV-003, FR-PRIV-004, …
[G7 trace] FAILED: 2 unknown IDs cited by tests
  FAIL  scripts/guards/zz-trace-smoke.test.ts: FR-CURSE-999 is not in docs/requirements.json
  FAIL  scripts/guards/zz-trace-smoke.test.ts: P-NOPE-z is not in docs/requirements.json
[exit 1]
```

```text
$ node scripts/guards/trace.mjs --check
[G7 trace] 26 test files found, 26 with a Validates header
  warn  60 P0 requirements with no test yet: FR-CURSE-001, FR-CURSE-013, FR-CURSE-022, FR-TAPE-001, FR-TAPE-002, FR-TAPE-003, FR-TAPE-004, FR-TAPE-005, FR-TAPE-007, FR-TAPE-010, FR-TAPE-011, FR-LINK-002, FR-LINK-003, FR-LINK-004, FR-LINK-005, FR-LINK-006, FR-LINK-007, FR-LINK-009, FR-LINK-010, FR-LINK-011, FR-GHOST-002, FR-GHOST-003, FR-GHOST-004, FR-GHOST-006, FR-GHOST-007, FR-GHOST-009, FR-AI-001, FR-AI-002, FR-AI-003, FR-AI-004, FR-AI-005, FR-AI-006, FR-AI-007, FR-AI-008, FR-AI-009, FR-DEMO-001, FR-DEMO-003, FR-DEMO-006, FR-PRIV-001, FR-PRIV-002, …
[G7 trace] OK: every cited ID exists.
[exit 0]
```

## G8: secrets scan

A temporary file holding a fake Anthropic key. The key was generated at run time and never written to the repository; the output shows it redacted.

```text
$ node scripts/guards/secrets-scan.mjs $SCRATCH/g8/leak.ts
[G8 secrets-scan] scanned 1 file
[G8 secrets-scan] FAILED: 1 possible secret
  FAIL  $SCRATCH/g8/leak.ts:1  anthropic-api-key  sk-ant-api…(53 chars)

Remove the value, keep secrets in apps/web/.env.local (git-ignored) or the Vercel env (Sensitive).
If it was ever committed or deployed, rotate it now: docs/runbooks/secret-leak.md.
[exit 1]
```

A fake client bundle, as CI checks `apps/web/.next/static`. It holds a random `sb_secret_…` value, a JWT whose payload says `"role":"service_role"`, and an anon JWT, which is correctly not reported:

```text
$ node scripts/guards/secrets-scan.mjs --dir $SCRATCH/fakebundle --bundle   # fake client bundle: an sb_secret_ key, a service_role JWT, an anon JWT
[G8 secrets-scan] scanned 3 files in $SCRATCH/fakebundle
[G8 secrets-scan] FAILED: 3 possible secrets
  FAIL  $SCRATCH/fakebundle/chunks/app.js:1  supabase-secret-key  sb_secret_…(42 chars)
  FAIL  $SCRATCH/fakebundle/chunks/app.js:1  bundle-sb-secret-prefix  sb_s…
  FAIL  $SCRATCH/fakebundle/chunks/jwt.js:1  supabase-service-role-jwt  eyJhbGciOi…(203 chars)

Remove the value, keep secrets in apps/web/.env.local (git-ignored) or the Vercel env (Sensitive).
If it was ever committed or deployed, rotate it now: docs/runbooks/secret-leak.md.
[exit 1]
```

The real tree:

```text
$ node scripts/guards/secrets-scan.mjs
[G8 secrets-scan] scanned 356 files
[G8 secrets-scan] OK: no secrets found.
[exit 0]
```
