# Module: `game-since-we-last-spoke`

| Field | Value |
|---|---|
| Owner | C |
| Priority | P1 |
| Depends on | 13 (`game-engine`) |
| Branch | `mod/game-since-we-last-spoke` |
| Code | `packages/games/src/sinceWeLastSpoke.ts`, `packages/games/src/decks/swls.json` (48 starters), `packages/games/src/decks/bot-kavya.json`, `apps/web/src/features/arcade/boards/SwlsBoard.tsx` |
| Spec | §5.14 (FR-G-SWLS), §9.3, §24.3 |

## 1. Requirements

| ID | Requirement (short) | Level | Rel. |
|---|---|---|---|
| FR-G-SWLS-001 | `sealed_rounds` with phases `write → guess → reveal` | M | P1 |
| FR-G-SWLS-002 | Exactly 3 statements of 3–120 chars and one fib index per seat, validated before encryption | M | P1 |
| FR-G-SWLS-003 | +1 for catching the fib, +1 when your fib fooled them; computed identically on both clients | M | P1 |
| FR-G-SWLS-004 | Reveal offers **Tell me more** on each truth → WhatsApp "WAIT. You {statement}?? Tell me everything." | M | P1 |
| FR-G-SWLS-005 | Prompt chips from the 48-starter deck, filtered by locale | M | P1 |

## 2. Design summary

- Catch-up game, end-to-end encrypted: statements, fib index and guesses travel as ciphertext envelopes; the server sees phase progress only (FR-ENGINE-007).
- Reducer `sinceWeLastSpoke.ts`: phases `write → guess → reveal`; one round per room by default; scoring function `scoreSwls(mine, theirs)` is pure and runs on both clients.
- Client validation (3 statements, 3–120 chars, one fib) happens before `encrypt()`.
- Reveal: "VHS rewind", the fib glitches out (reduced-motion: crossfade); 1–1 reads "The tape can't decide".
- **Tell me more** builds a `wa.me` prefill with CP-WA-05 locally in `apps/web/src/lib/share/`; the statement never reaches our server.
- Deck: 48 starters in `swls.json` per the §9.2 schema (`locale: in | us | both`), all wording our own; G2 lints bans and length ≤ 90.
- Kavya's scripted sets (12; 3 shown in §24.3) power the demo round.

## 3. Properties

| ID | Statement | Test file |
|---|---|---|
| P-GAME-swls-a | Exactly one fib per seat per round | `packages/games/src/sinceWeLastSpoke.prop.test.ts` |
| P-GAME-swls-b | Scores ∈ {0,1,2} per seat, identical on both clients | `packages/games/src/sinceWeLastSpoke.prop.test.ts` |
| P-GAME-swls-c | Phase order write → guess → reveal is never skipped | `packages/games/src/sinceWeLastSpoke.prop.test.ts` |
| P-ENGINE-a…g | Engine properties re-run with the SWLS module | `packages/games/src/engine.prop.test.ts` |

## 4. E2E scenarios

| ID | Scenario |
|---|---|
| E2E-11 | SWLS vs Kavya (DEMO GHOST · bot): no `/api/rooms*` requests |
| E2E-12 | Two humans: `#k=` link, ciphertext-only moves, reveal, "Tell me more" prefill |
| E2E-13 | No key on a new device → CP-GAME-07; returning device uses the stored key |

## 5. Tasks

- [ ] 3.6 Module doc reviewed; P-GAME-swls-a…c named — open: doc exists and names P-GAME-swls-a…c; owner review not recorded
- [x] 3.6 Reducer + scoring; P-GAME-swls-a…c green (FR-G-SWLS-001…003)
- [x] 3.6 48-starter deck in 3 locales; G2 green (FR-G-SWLS-005)
- [x] 3.6 Kavya bot script for the demo round
- [x] 3.8 `SwlsBoard` with keyboard play and reveal animation
- [x] **Tell me more** WhatsApp hand-off (FR-G-SWLS-004)
- [x] E2E-11, 12, 13 green (local full suite, Pixel 7 + Desktop Chrome, 76 passed / 0 failed)

## 6. Notes, decisions and `fix-<slug>` entries

- Never-cut list (§20.4): this is the one game that always ships.
- Spec decision #13: the board lives in `apps/web/src/features/arcade/boards/`.
