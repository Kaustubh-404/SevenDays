---
inclusion: fileMatch
fileMatchPattern: ["packages/games/**", "apps/web/src/features/arcade/**", "apps/web/src/app/api/rooms/**", "apps/web/src/app/arcade/**", "apps/web/src/app/g/**"]
---

# Games and the Arcade

- **Every game is a pure reducer** in `packages/games/src/<game>.ts` on the shared engine
  (`engine.ts`), used by both client and server. No React in `packages/games`; boards live in
  `apps/web/src/features/arcade/boards/` (spec decision #13).
- Engine modes: `sealed_rounds`, `alternating_turns`, `realtime`. Moves carry the room `version`; a stale
  version returns `409 version_conflict`.
- The viewer projection never shows the other seat's sealed content before reveal.
- Catch-up games are end-to-end encrypted (AES-GCM 256, key in `#k=`; AAD per spec decision #25). The
  server stores ciphertext (≤ 4 KB per move) and checks shape and phase order only.
- Decks are `packages/games/src/decks/*.json` with en, hinglish and hi text, linted by G2. Write our own
  prompts; nothing from any film.
- Kavya, the demo bot, always shows **DEMO GHOST · bot** and never counts toward stats.
- Every game must be keyboard playable.
- Engine properties P-ENGINE-a…g apply to every game.
- **New game:** use the `new-game` skill (`pnpm new:game "<Name>"`).

Full ADR: #[[file:docs/adr/ADR-008-game-engine-and-scaffold.md]]
