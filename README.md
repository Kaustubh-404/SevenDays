# Seven Days

[![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro-7B61FF)](.kiro/README.md)

A cursed tape that only lifts when you text a friend you've lost touch with. Then The Haunt keeps you close.
**Be kind. Rewind.**

- **Seven Days (the door).** A friend passes you a tape: 7 days. Pass it to one friend, name your ghost
  (someone you've drifted from; the name never leaves your phone), get help with the first line, send it
  yourself, and the curse lifts.
- **The Haunt (the house).** Bonds-only profiles and Polaroids, a candle for every friendship that dims when
  you go quiet, two-player games, and Summons: plans that keep rising until they get a date.

Try the 60-second walkthrough at `/demo` ([DEMO.md](DEMO.md)).

## Built with Kiro

Seven Days was built spec first with **[Kiro CLI](https://kiro.dev/docs/cli)**. Each of its 21 modules
started as a Kiro spec: EARS requirements, a design with named correctness properties, then a task list.
Steering files kept the agent inside the product, privacy and engineering rules, and hooks ran the
repository guards while it worked. The whole setup is in [`.kiro/`](.kiro/README.md), which is also written to
be read as a guide to building a product with Kiro.

## Quick start

```bash
pnpm install
pnpm db:start && pnpm db:reset          # local Supabase (Docker): migrations + seed
cp .env.example apps/web/.env.local     # fill the Supabase values printed by db:start; DRAFT_MODE=mock
pnpm dev                                # http://localhost:3000
```

Checks: `pnpm typecheck && pnpm lint && pnpm test && pnpm test:props && pnpm trace:check`. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the guards, branches and commit format.

## Repository

| Path | What |
|---|---|
| `apps/web` | Next.js app (routes, screens, the `lib/api.ts` privacy chokepoint) |
| `packages/*` | Pure reducers (`chain-core`, `haunt-core`, `games`), `contracts`, `privacy`, `copy`, `chain-sim` |
| `supabase/` | Migrations, RLS, triggers, integration tests |
| `e2e/` | Playwright scenarios E2E-01…26 |
| `docs/` | Guidelines, module docs, ADRs, runbooks, `requirements.json`, `TRACE.md` |
| `.kiro/` | Kiro steering, specs, hooks, agents and skills |

## License

MIT. Fonts, sounds and images are credited in [docs/CREDITS.md](docs/CREDITS.md).
