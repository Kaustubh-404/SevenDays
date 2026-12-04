---
name: new-game
description: Add a new two-player game to the Arcade on the shared engine. Use when asked to create, scaffold or add a game.
---

# Add a game to the Arcade

1. **Scaffold** (time it; the time goes in the module doc):

   ```bash
   pnpm new:game "<Game Name>" [--short <id>] [--prefix <FR-PREFIX>] \
     [--mode sealed_rounds|alternating_turns] [--tag quick|catch-up] [--priority P2] [--owner C] [--dry-run]
   ```

   It writes, and never overwrites without `--force`:
   - `docs/modules/game-<kebab>.md`: the module doc, from `docs/modules/_template.md`
   - `packages/games/src/<camel>.ts`: a pure reducer stub implementing `GameModule`
   - `packages/games/src/<camel>.bot.ts`: a Kavya (DEMO GHOST · bot) script stub
   - `packages/games/src/decks/<short>.json`: a deck stub with en, hinglish and hi text
   - `packages/games/src/<camel>.prop.test.ts`: properties reusing P-ENGINE-c/d
   - `e2e/<kebab>.spec.ts`: an E2E stub (`test.fixme` until the board exists)

2. **Write the spec before the code.** Create `.kiro/specs/game-<kebab>/` (requirements, design with
   `P-GAME-<short>-*` properties, tasks), following the `spec-workflow` steering.

3. **Wire it by hand.** These files are shared, so each change goes through its owner's review:
   1. [A] `packages/contracts`: add the kind to `RoomKind`, `ROOM_MODE_OF` and `GAME_NAMES`, plus the move schema.
   2. [A] `supabase/migrations/<next>_<snake>.sql`: `alter type public.room_kind add value '<snake>';`
   3. [C] `packages/games/src/engine.ts`: add the module to `MODULES` and its state to `GameStateMap`, then
      export it from `packages/games/src/index.ts`.
   4. [C] Add an Arcade tile in `packages/games/src/registry.ts` (`ARCADE_TILES`), with a keyboard map for
      every action (FR-A11Y-002).
   5. [B] Board: `apps/web/src/features/arcade/boards/<Pascal>Board.tsx`, plus the demo registry entry.
   6. Add the IDs to the spec and `docs/requirements.json`, then run `pnpm trace`.
   7. Ship the tile with `shipped=false` ("Coming soon") until the properties and the E2E are green.

4. **Rules:** no React in `packages/games`; no `Math.random` (use the injected seed); deck text is our own
   wording and passes G2; Kavya is always labelled and never counted.
