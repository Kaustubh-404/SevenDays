# Design Document: `game-since-we-last-spoke`

## Overview

A catch-up game on the shared engine (#[[file:.kiro/specs/game-engine/design.md]]). Statements, the fib index and
guesses are validated on the client, encrypted with the room key, and sealed as ciphertext envelopes; the server
sees phase progress only (FR-ENGINE-007). Scoring is a pure function that both clients run on decrypted data.
**Tell me more** builds a `wa.me` prefill on the device, so a statement never reaches our server.

Steering that applies: #[[file:.kiro/steering/games.md]], #[[file:.kiro/steering/privacy.md]] (ciphertext only),
#[[file:.kiro/steering/voice-and-copy.md]] (deck wording, G2), #[[file:.kiro/steering/ui-and-accessibility.md]]
(keyboard play, calm mode).

## Architecture

```mermaid
stateDiagram-v2
  [*] --> write
  write --> guess: both seats sealed write
  guess --> reveal: both seats sealed guess
  reveal --> write: next_round from both seats (round + 1, at most 10 rounds)
  reveal --> [*]: finish
```

- One round per room by default; another round is optional and the game is capped at 10 rounds so it always
  terminates (spec decision #28, P-ENGINE-d).
- A `result` move (scores only) is accepted in the reveal phase, once per seat per round (spec decision #27).
- Reveal is a "VHS rewind": the fib glitches out (calm mode: crossfade). A 1–1 score reads "The tape can't decide"
  (`CP-GAME-swls_tie`).
- Known limitation (spec decision #29): the fib travels inside the write payload, so a modified client could read it
  during the guess phase. Accepted for the MVP; the V1 option is to commit the fib at write time and reveal it with
  the guess.

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `init`, `reduce`, `project`, `checkInvariants` | `packages/games/src/sinceWeLastSpoke.ts` | Phases, sealing, `next_round`, `finish`, `result`; `MAX_MOVES` |
| `WritePayload`, `GuessPayload` | `packages/games/src/sinceWeLastSpoke.ts` | Client validation before `encrypt()`: 3 distinct statements of 3–120 chars, fib 0–2 |
| `scoreSwls`, `swlsOutcome` | `packages/games/src/sinceWeLastSpoke.ts` | Pure, symmetric scoring; the two scores always sum to 2 |
| `promptChipsFor`, `SWLS_THEMES` | `packages/games/src/sinceWeLastSpoke.ts` | Chips per (seed, round, seat): one per theme first, then extras |
| Deck | `packages/games/src/decks/swls.json` | 48 starters, 8 each for places, work, skills, people, pets, firsts; `locale: in \| us \| both` |
| Kavya | `packages/games/src/bot.ts` (`kavyaSwlsWrite`, `kavyaSwlsGuess`), `packages/games/src/decks/bot-kavya.json` (`set.01`…`set.12`) | Scripted sets and guesses for the demo round and practice |
| Board | `apps/web/src/features/arcade/boards/SwlsBoard.tsx` | Keyboard play (1–3 or F marks the fib; 1–3 then Enter seals a guess), reveal animation, Tell me more |
| WhatsApp hand-off | `apps/web/src/features/arcade/boards/fx.tsx` (`WhatsAppLink`), `apps/web/src/lib/share/index.ts` (`whatsappUrl`) | CP-WA-05 prefill built on the device |
| Demo round | `apps/web/src/features/demo/swls.ts`, `apps/web/src/features/demo/GameBeat.tsx` | One client-only round against Kavya (DEMO GHOST · bot) |

Copy: CP-GAME-01 (intro), CP-GAME-02 (SEAL THE ENVELOPE), CP-GAME-03 (waiting for the other seat), CP-GAME-04
(Tell me more), CP-WA-05 ("WAIT. You {statement}?? Tell me everything.") in `packages/copy/src/strings.en.ts`, with
Hinglish and Hindi equivalents.

## Data Models

- `SwlsState`: `round`, `phase` (`write | guess | reveal`), `sealed.write` / `sealed.guess` (per seat),
  `envelopes.write` / `envelopes.guess` (per seat, `CipherEnvelope | null`), `ready` (per seat, for `next_round`),
  `reported` (per seat, scores only), `finished`.
- Plaintext payloads, which exist only on the devices: `WritePayload = { statements: [s, s, s], fib: 0 | 1 | 2 }`,
  `GuessPayload = { guess: 0 | 1 | 2 }`.
- Seal move (`packages/contracts/src/rooms.ts`): `{ type: "seal", phase: "write" | "guess", round, env: { v: 1, iv, ct } }`,
  AAD `roomId|round|phase|seat`.
- Deck item (`DeckItemSchema` in `packages/games/src/decks.ts`): `{ id, game, group, locale, text: { en, hinglish?, hi? }, tags?, optIn? }`,
  each line ≤ 90 chars (`DECK_TEXT_MAX`).

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 in the deep tier (`FC_TIER=deep`).*

### Property P-GAME-swls-a: One fib per seat
*For any* random sealed entries, there is exactly one fib per seat per round.
**Validates: FR-G-SWLS-002** · `packages/games/src/sinceWeLastSpoke.prop.test.ts`

### Property P-GAME-swls-b: Scores agree
*For any* random guesses, scores are in {0, 1, 2} per seat and computed identically on both clients.
**Validates: FR-G-SWLS-003** · `packages/games/src/sinceWeLastSpoke.prop.test.ts`

### Property P-GAME-swls-c: No skipped phase
*For any* random event order, the phase order write → guess → reveal is never skipped.
**Validates: FR-G-SWLS-001** · `packages/games/src/sinceWeLastSpoke.prop.test.ts`

### Property P-ENGINE-a…g: Engine properties with the SWLS module
*For any* engine property defined in `game-engine`, it holds when the engine runs the Since We Last Spoke module.
**Validates: FR-ENGINE-001, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-007, FR-ENGINE-010, FR-ENGINE-011, FR-ENGINE-012** ·
`packages/games/src/engine.prop.test.ts` (P-ENGINE-e in `crypto.prop.test.ts`, P-ENGINE-f in `bot.prop.test.ts`)

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `round_not_sealed` | 400 | A guess before both writes are sealed; `next_round`, `finish` or `result` outside the reveal | "Both envelopes need sealing first." |
| `illegal_move` | 422 | Sealing twice, a wrong round, a malformed envelope, a second `result` in a round, or any move after `finish` | "That move isn't allowed." |

Invalid statements never become a move: `WritePayload` fails on the client before encryption. A room opened on a
new device without `#k=` shows CP-GAME-07 (engine).

## Testing Strategy

- **Properties**: P-GAME-swls-a…c in `sinceWeLastSpoke.prop.test.ts`; the engine properties re-run with this module;
  P-PRIV-e (`privacy.prop.test.ts`) generates random SWLS moves.
- **Unit**: `sinceWeLastSpoke.test.ts`; `decks.test.ts` checks the deck schema, counts and locales; G2
  (`scripts/guards/copy-lint.mjs`) lints bans and length ≤ 90.
- **Integration**: `supabase/tests/arcade-summons.int.test.ts` ("Since We Last Spoke stores only ciphertext").
- **E2E**: E2E-11 (vs Kavya, DEMO GHOST · bot: no `/api/rooms*` requests), E2E-12 (two humans: `#k=` link,
  ciphertext-only moves, reveal, Tell me more prefill), E2E-13 (no key on a new device → CP-GAME-07; a returning
  device uses the stored key), in `e2e/arcade.spec.ts`.
