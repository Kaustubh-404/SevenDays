# Module: `game-remember-when`

| Field | Value |
|---|---|
| Owner | C |
| Priority | P2 |
| Depends on | 13 (`game-engine`) |
| Branch | `mod/game-remember-when` |
| Code | `packages/games/src/rememberWhen.ts`, `packages/games/src/decks/remember-when.json`, `apps/web/src/features/arcade/boards/RememberWhenBoard.tsx`, `apps/web/src/components/share/MemoryFightCard.tsx`, `e2e/remember-when.spec.ts` |
| Spec | §5.14 (FR-G-RW), §9.5 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-G-RW-001 | `sealed_rounds` with phases `answer → reveal → mark` over 3 prompts per round | M | P2 |
| FR-G-RW-002 | Prompts chosen deterministically from the room seed, identical for both seats | M | P2 |
| FR-G-RW-003 | Tender prompts only after both seats sealed "Go deeper? Yes" | M | P2 |
| FR-G-RW-004 | A pair marked Never happened by either seat offers a **Memory Fight** share card | M | P2 |

## 2. Design summary

- Catch-up game, end-to-end encrypted: answers (1–140 chars), marks and the deeper choice travel as ciphertext envelopes; prompt IDs are plaintext (our content).
- `RWState = { round, phase: answer | reveal | mark | deeper | done, promptIds, sealed, envelopes, finished }` per §9.5.
- Prompt selection: `seed = hash(roomId + round)` over the deck filtered by locale and tier; rounds 1–2 Warm-up and Specific, round 3 Chaos; Tender only on Yes + Yes.
- Combine per pair (symmetric): both Same → in sync; any Never → Memory Fight; otherwise close enough.
- Memory Fight card rendered client-side (`MemoryFightCard`, 1080×1350 / 1080×1920) with only the prompt and the two answers (CP-GAME-08).
- Deck in `remember-when.json` with tiers as `group`, Tender items `optIn: true`; our own wording only; G2 lints it.
- Built with `pnpm new:game remember-when`; record the elapsed time below.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-GAME-rw-a | Both seats always see identical prompt IDs for a round | `packages/games/src/rememberWhen.prop.test.ts` |
| P-GAME-rw-b | Tender prompts never selected unless both sealed "Go deeper? Yes" | `packages/games/src/rememberWhen.prop.test.ts` |
| P-GAME-rw-c | Mark starts only after reveal; the combination rule is symmetric | `packages/games/src/rememberWhen.prop.test.ts` |
| P-ENGINE-a…g | Engine properties re-run with the Remember When module | `packages/games/src/engine.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| (none) | `e2e/remember-when.spec.ts`: two bonds play three rounds, a Memory Fight and the Tender round after Yes + Yes; no numbered §18.3 scenario yet |

## 5. Tasks

- [ ] 4.5 Run `pnpm new:game remember-when` and time it — open: no scaffold time recorded (Notes still say "record here when built")
- [x] 4.5 Reducer + seeded prompt selection; P-GAME-rw-a…c green (FR-G-RW-001…003)
- [x] 4.5 Deck in 3 locales with tiers; G2 green
- [x] 4.5 Kavya bot script
- [x] `RememberWhenBoard` with keyboard play; Memory Fight card (FR-G-RW-004)
- [x] Arcade registry entry and keyboard map
- [x] E2E stub filled in

## 6. Notes, decisions and `fix-<slug>` entries

- Spec decision #12: catch-up rematch creates a fresh room and link (a new key must travel in a new link).
- Cut order (§20.4): Remember When is item 7; share cards are item 5.
- Scaffold time: _record here when built_.
