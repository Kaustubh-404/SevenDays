# Module: `ui-overhaul`

| Field | Value |
|---|---|
| Owner | B (UI), with C (guards, OG, asset pipeline); privacy fix in `packages/privacy` needs A's review |
| Priority | Kiroween 2026 costume contest; UI freeze Fri 4 Dec 15:00 IST |
| Depends on | every shipped module (behaviour frozen) |
| Branch | `mod/ui-overhaul` |
| Code | `apps/web/src/styles/` (tokens, fonts, globals), `apps/web/src/components/objects/`, `components/shell/World.tsx`, `lib/world.ts`, `lib/tier.ts`, `lib/fx/` (timelines, haptics, seed, CRT shader, canvas fonts), every screen under `features/` and `app/`, `public/{fx,paper,sound,icons,og,tape}`, `scripts/assets/`, `scripts/ui/`, `scripts/guards/ui-bans.mjs` |
| Spec | `docs/design/ui-brief.md` (look), spec decisions #58–#82 |

## 1. Requirements

`.kiro/specs/ui-overhaul/requirements.md` (`UI-CORE`, `UI-WORLD`, `UI-TOK`, `UI-OBJ`, `UI-MOT`, `UI-H1…H7`, `UI-SCR`,
`UI-PERF`, `UI-A11Y`, `UI-CULT`, `UI-BAN`, `UI-DOD`). Product requirements it changes on screen: FR-DEMO-001/003/006,
FR-TAPE-007/012, FR-LINK-004, FR-AI-010 (all logged).

## 2. Design summary

`.kiro/specs/ui-overhaul/design.md`. Two worlds on `--temp`; the object kit; hero timelines as data; device tiers;
recorded sound cues; one icon sprite. Properties UIP-01…10.

## 3. Status

See `.kiro/specs/ui-overhaul/tasks.md` and the run log `docs/design/progress.md`. Captures (SHOOT_LIST) are still
grey placeholders, listed in `ASSETS.md`.
