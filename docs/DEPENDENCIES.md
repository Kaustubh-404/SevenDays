# Dependencies

Every dependency in every `package.json` of the workspace, pinned, with one line on why it is here.

**Rules** (from `docs/guidelines/tech.md` and §20.3):
- A new dependency needs a line in this file in the same pull request, reviewed by the module owner. No line, no merge.
- Exact versions only. A `*` range is allowed only for `@types/*`, Prettier and dotenv, where the resolved version from `pnpm-lock.yaml` is recorded below; the lockfile is the source of truth.
- No tool or framework upgrades after the scaffold is frozen (Day 1, 15:00 in the build plan) unless something is broken; the upgrade then needs a written reason in the PR.
- The root `package.json` and the lockfile belong to Dev A (CODEOWNERS).
- Workspace links (`workspace:*`) are listed once per package for completeness; they add no third-party code.

Runtime: Node.js 24 LTS (`engines.node >= 24`), pnpm 10.18.2 (`packageManager`).

## Root (`package.json`, dev only)

| Package | Version | Why |
|---|---|---|
| `@next/eslint-plugin-next` | 16.4.6 | Next.js lint rules in the flat ESLint config; matches `next` 16.4.6 |
| `@playwright/test` | 1.65.2 | E2E runner (`pnpm e2e`), shared with `e2e/` |
| `@supabase/supabase-js` | 2.120.0 | Integration tests and scripts (`seed-demo`, `capture-evidence`) talk to Supabase |
| `@types/node` | `*` (resolved 26.6.11) | Node types for scripts and Vitest configs |
| `dotenv` | `*` (resolved 18.0.10) | Loads `apps/web/.env.local` in `vitest.int-setup.ts` and scripts |
| `eslint` | 10.16.0 | Linter (`pnpm lint`), flat config in `eslint.config.mjs` |
| `eslint-plugin-react-hooks` | `*` (resolved 7.1.1) | Rules of Hooks for `apps/web` components |
| `fast-check` | 4.11.0 | Property-based tests (fast and deep tiers, §18.1) |
| `lefthook` | 2.2.4 | Git hooks for the pre-commit / pre-push guards (G1, G2, G3, G8) |
| `prettier` | `*` (resolved 3.10.1) | Formatting, 100-character lines (`.prettierrc`) |
| `supabase` | 3.5.0 | Supabase CLI: local stack, migrations, `db reset` |
| `tsx` | 4.23.15 | Runs TypeScript scripts (`seed:demo`, `stats:snapshot`, `sim`, `eval:prompt`) without a build |
| `turbo` | 2.11.13 | Task runner for `build` and `typecheck` across the workspace |
| `typescript` | 5.9.3 | Type checker, strict mode everywhere |
| `typescript-eslint` | 8.74.0 | TypeScript parser and rules for ESLint |
| `vitest` | 5.1.2 | Unit, property and integration test runner (projects in `vitest.config.ts`) |

## `apps/web`

### dependencies

| Package | Version | Why |
|---|---|---|
| `@anthropic-ai/sdk` | 1.16.0 | Server-only Claude API client for `/api/draft` (§14) |
| `@radix-ui/react-dialog` | 1.3.1 | Accessible Dialog / Drawer primitive (sheets, confirms) |
| `@radix-ui/react-tabs` | 1.2.1 | Accessible Tabs primitive (Haunt sections, language chips) |
| `@sd/chain-core` | workspace | Curse reducers shared by routes and the client |
| `@sd/chain-sim` | workspace | Powers `/lab` (stretch) |
| `@sd/contracts` | workspace | The only source of wire types (Zod) |
| `@sd/copy` | workspace | Strings (en, Hinglish, Hindi), prompts, templates |
| `@sd/games` | workspace | Game engine, games, bot and decks |
| `@sd/haunt-core` | workspace | Bonds, candles, summons and wall rules |
| `@sd/privacy` | workspace | `LocalOnly<T>`, redactor, payload scanner |
| `@supabase/supabase-js` | 2.120.0 | Browser client (auth, Realtime, signed upload) and server service-role client |
| `d3-hierarchy` | 3.1.3 | Radial tree layout for The Spread |
| `d3-selection` | 3.0.0 | Required by `d3-zoom` for canvas event binding |
| `d3-zoom` | 3.0.1 | Zoom and pan on The Spread canvas |
| `idb` | 8.0.4 | IndexedDB wrapper, used only inside `lib/ghosts` |
| `@phosphor-icons/core` | 2.1.1 (dev) | Source SVGs for the one icon sprite (`scripts/assets/icons.mjs`, MIT); nothing is imported at runtime. Replaced `lucide-react` (2026-12-04, UI brief §2.3) |
| `pixelarticons` | 2.4.2 (dev) | VCR transport glyphs for the sprite (MIT), on the Sixtyfour pixel grid |
| `motion` | 14.14.0 | Candle lighting, lift sequence, transitions, with reduced-motion variants |
| `next` | 16.4.6 | App Router, server-rendered OG metadata and images, route handlers |
| `react` | 19.3.1 | UI |
| `react-dom` | 19.3.1 | UI |
| `sonner` | 2.0.8 | Toasts ("Relit 🕯 +15", errors) |
| `zod` | 4.6.7 | Runtime validation of every request; matches `packages/contracts` |

### devDependencies

| Package | Version | Why |
|---|---|---|
| `@tailwindcss/postcss` | 4.3.5 | Tailwind v4 PostCSS plugin |
| `@types/d3-hierarchy` | `*` (resolved 3.1.7) | Types for the Spread layout |
| `@types/d3-selection` | `*` (resolved 3.0.13) | Types for d3 selection |
| `@types/d3-zoom` | `*` (resolved 3.0.9) | Types for d3 zoom |
| `@types/node` | `*` (resolved 26.6.11) | Node types for route handlers |
| `@types/react` | `*` (resolved 19.3.3) | React types |
| `@types/react-dom` | `*` (resolved 19.3.0) | React DOM types |
| `tailwindcss` | 4.3.5 | Styling with tokens from `styles/tokens.css` |
| `typescript` | 5.9.3 | Per-package `typecheck` |

## `e2e`

| Package | Version | Why |
|---|---|---|
| `@axe-core/playwright` | 4.14.1 | Accessibility scans in E2E-22 (zero serious or critical) |
| `@playwright/test` | 1.65.2 | E2E scenarios (§18.3) on Pixel 7, iPhone 14 and Desktop Chrome |
| `@sd/contracts` | workspace | Typed API assertions in tests |

## `packages/*`

All seven packages share the same dev toolchain:

| Package | Version | Why |
|---|---|---|
| `@types/node` | `*` (resolved 26.6.11) | Node types in tests |
| `fast-check` | 4.11.0 | Property tests next to the code (`*.prop.test.ts`) |
| `typescript` | 5.9.3 | Per-package `typecheck` |
| `vitest` | 5.1.2 | Test runner |

Runtime dependencies per package:

| Workspace | Package | Version | Why |
|---|---|---|---|
| `packages/contracts` | `zod` | 4.6.7 | Schemas for every request, response and Realtime message |
| `packages/chain-core` | `@sd/contracts` | workspace | Error codes, enums and event types |
| `packages/chain-sim` | `@sd/chain-core` | workspace | Simulates with the real reducers, so it can't drift |
| `packages/chain-sim` | `@sd/contracts` | workspace | Shared enums |
| `packages/chain-sim` | `tsx` (dev) | 4.23.15 | Runs the CLI (`pnpm sim`) |
| `packages/haunt-core` | `@sd/contracts` | workspace | Enums, error codes, effect types |
| `packages/haunt-core` | `@sd/copy` | workspace | Whisper and candle copy keys |
| `packages/games` | `@sd/contracts` | workspace | Room contracts and error codes |
| `packages/games` | `@sd/copy` | workspace | Game UI strings |
| `packages/games` | `zod` | 4.6.7 | Deck validation at build time (§9.2) |
| `packages/privacy` | `@sd/contracts` | workspace | The deep "no `LocalOnly`" request type |
| `packages/copy` | `@sd/contracts` | workspace | Locale and copy-ID types |

`packages/*-core` and `packages/games` must not import `next`, `react`, `@supabase/*` or `node:*` (ESLint, §11.2).

## External services (not npm packages)

| Service | Plan | Why |
|---|---|---|
| Vercel | Hobby | Hosting, previews, daily health cron |
| Supabase | Free ×2 (`sd-dev`, `sd-prod`, Mumbai) | Postgres, anonymous auth, Realtime, Storage, pg_cron |
| Anthropic Claude API | Pay as you go, $20 monthly cap | Optional AI drafting; templates when off |
| Umami Cloud | Hobby | Cookieless analytics events |
| Railway | Existing subscription | Keep-alive cron (`railway/keepalive`) |
| GitHub Actions | Free | CI, E2E on previews, nightly deep properties, keep-alive |
| gitleaks (Action) | Free | Secrets scan in CI (G8) |
