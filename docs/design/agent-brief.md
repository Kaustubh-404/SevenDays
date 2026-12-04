# Brief for the parallel screen agents (P4–P9 of the UI overhaul)

You are one of several agents re-skinning Seven Days at the same time, in `/downloads/kiroween/seven-days` on branch
`mod/ui-overhaul`. Don't switch branches and don't commit. The video is recorded from `/demo` at 15:00 IST today;
quality over breadth, but finish your whole scope.

## Read first (in this order)

1. `docs/design/ui-brief.md`: the look. §0 non-negotiables, §1 worlds, §3 objects, §4 motion/sound/tiers, §5 your
   hero moment(s), §6 your screens' rows (the critique fixes there are requirements), §7 a11y/perf, §8 bans.
2. `docs/design/object-kit-conventions.md`: what exists and the rules for using it.
3. `.kiro/specs/ui-overhaul/requirements.md` (your UI-… IDs) and `tasks.md` (your phase's tasks and their checks).
4. `/downloads/kiroween/plans/ui-overhaul/KIRO_PROMPTS.md`, the code block under your "## Prompt N": the detailed
   instructions for your phase. Ignore its "show me … then stop" ending; report back to the lead instead.
5. The objects you'll compose: `apps/web/src/components/objects/*.tsx` (index in `objects/index.ts`), and
   `apps/web/src/app/dev/objects/ObjectGallery.tsx` for usage examples.

## Hard rules

- **Behaviour, data, API calls, privacy, routes, roles, accessible names and `data-testid`s don't change.** Re-skin
  the markup; keep every handler, state machine, request and test hook. If a role or name must change for the new
  object (e.g. a button becomes a StampBox), keep the same role and accessible name.
- **Privacy** (`.kiro/steering/privacy.md`): ghost names / pass labels only come from `lib/ghosts` via the existing
  components; never put them in a URL, title, `data-*`, CSS variable, OG image, log or fixture. Use the fictional
  fixtures only ("Riya", "Meera", "98765 43210", "Zq Canary Ghostname").
- **Copy**: change visible text only where the brief asks; put it in your feature's `strings.ts` (en, hinglish, hi —
  all three, every key) or `packages/copy` (all three). The voice rules are `.kiro/steering/voice-and-copy.md`.
  Run `node scripts/guards/copy-lint.mjs` after copy edits.
- **No §8 bans** in files you touch: remove `border-line` / `rounded-card` containers, `text-[10px]`/`[11px]`, emoji
  used as icons (also in your feature's strings when they act as icons), DEMO badges. The post-write hook runs
  `scripts/guards/ui-bans.mjs`; new hits fail. **Don't run `--update-baseline`** (the lead does it).
- **Hero moments**: write your timeline as a pure table in `apps/web/src/lib/fx/timelines/h<N>.ts` exporting a
  `HeroTimeline` (`{ full, calm }`, types in `lib/fx/timeline.ts`) matching the brief §5 table to the millisecond,
  plus `h<N>.prop.test.ts` asserting `validateTimeline(full)` and `validateTimeline(calm, { calm: true })` are empty
  and the totals match the brief (header `// Validates: FR-… | UIP-05`). Play it with `useTimeline` from
  `lib/fx/useTimeline.ts`. Every hero ships its Calm version.
- **Shared files** (other agents edit them concurrently): `packages/copy/src/*`, `apps/web/src/styles/*`,
  `components/objects/*`, `components/shared/*`, `lib/sound/*`. Only make small targeted `str_replace` edits there,
  never rewrite a whole file, and re-read right before editing. Prefer adding to your own feature folder. Don't edit
  files owned by another agent (scopes below); if you need a change there, report it instead.
- **Don't touch** `packages/contracts`, `supabase/`, `apps/web/src/app/api/**`, `lib/api.ts`, `lib/ghosts/**`,
  `.kiro/specs/ui-overhaul/tasks.md`, `docs/design/progress.md`, `scripts/guards/ui-bans-baseline.json`, `ASSETS.md`.
- **Servers**: never run `pnpm build`, never start anything on port 3000, never kill processes you didn't start.
  Run your own dev server with your own build dir and port:
  `cd apps/web && NEXT_DIST_DIR=.next-<letter> npx next dev -p <port>` (in the background, log to /tmp), and run
  E2E against it: `PLAYWRIGHT_BASE_URL=http://localhost:<port> npx playwright test e2e/<your spec> --project="Desktop Chrome" --project="Pixel 7"`.
  The local Supabase is shared and already running. Stop your dev server when you finish.
- **Tests**: update E2E assertions only where the brief deliberately changes what's on screen, keep the original
  intent, and say which ones in your report. Never weaken a property test.
- **Screenshots**: take them from your dev server with `SHOTS_BASE=http://localhost:<port> node scripts/ui/shots.mjs <phase-prefix> <paths…> --sizes 390x844,360x740,1280x800`
  (add `--calm` for the Calm set). Prefix with your phase (`p4-…`). **Look at every screenshot** (read the PNG) and fix
  what's off: spacing, overflow, wrapping, contrast, anything that looks unfinished or like a generic card UI.
- **Checks before you report**: `pnpm --filter web exec tsc --noEmit -p .`, `pnpm lint`, `pnpm test`,
  `pnpm test:props`, `node scripts/guards/ui-bans.mjs`, `node scripts/guards/copy-lint.mjs`,
  `node scripts/guards/privacy-scan.mjs`, and your E2E specs. A failure clearly caused by another agent's
  in-progress file: note it, don't fix it.

## Report back (keep it factual)

Files changed; the tasks.md task numbers you completed with the check that proved each; E2E results; tests you
changed on purpose and why; new grey-placeholder asset IDs used (for `ASSETS.md`); copy keys added; spec-decision
candidates; anything not done.
