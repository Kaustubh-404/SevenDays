# Design Document: `game-remember-when`

## Overview

A catch-up game on the shared engine (#[[file:.kiro/specs/game-engine/design.md]]). Answers (1–140 chars), marks
and the "Go deeper?" choice travel as ciphertext envelopes; prompt ids are plaintext because they are our own
content. Prompt selection is a pure function of the room seed, so both seats derive the same prompts without
talking to each other. The server can't read the deeper choice, so the Tender round's prompts are computed on the
clients (spec decision #26).

Steering that applies: #[[file:.kiro/steering/games.md]], #[[file:.kiro/steering/privacy.md]] (ciphertext only; the
share card is drawn on the device), #[[file:.kiro/steering/voice-and-copy.md]] (deck wording, G2).

## Architecture

```mermaid
stateDiagram-v2
  [*] --> answer: round 1
  answer --> reveal: both seats sealed answers
  reveal --> mark: first seat sealed marks
  mark --> answer: both sealed marks, rounds 1–2 (next round)
  mark --> deeper: both sealed marks after round 3
  deeper --> answer: both sealed "Go deeper?" (round 4)
  deeper --> done: finish ("No thanks")
  mark --> done: both sealed marks in round 4
```

- Rounds 1–2 draw from Warm-up and Specific, round 3 from Chaos: `promptIdsFor(seed, round, deeperYes, deck)` with
  `seed = hash(roomId + round)` over the deck filtered by locale and tier.
- Round 4 prompt ids are derived on both clients with `promptIdsFor(seed, 4, deeperYes(a, b), deck)`; they are
  Tender ids only on Yes + Yes, otherwise null and the clients finish the game (spec decision #26). Either seat may
  `finish` during round 4.
- Combination per pair (symmetric): both Same → in sync; any Never → Memory Fight; otherwise close enough.
- A `result` move (scores only) is accepted in the deeper phase, once per seat per round (spec decision #27).
- Rematch creates a fresh room and link, because a new key must travel in a new link (spec decision #12).

## Components and Interfaces

| Component | File | Responsibility |
|---|---|---|
| `init`, `reduce`, `project`, `checkInvariants` | `packages/games/src/rememberWhen.ts` | Phases, sealing, round history, `finish`, `result`; `MAX_MOVES` |
| `AnswerPayload`, `MarkPayload`, `DeeperPayload` | `packages/games/src/rememberWhen.ts` | Client validation before encryption |
| `promptIdsFor`, `deeperYes`, `isTenderId` | `packages/games/src/rememberWhen.ts` | Seeded prompt selection; Tender only on Yes + Yes |
| `combineMarks`, `roundResult`, `RW_RESULT_LINES` | `packages/games/src/rememberWhen.ts` | Symmetric combination rule and the 0/3…3/3 result line |
| Deck | `packages/games/src/decks/rw.json` | 60 prompts: 15 each in `warm`, `spec`, `chaos`, `tender`; Tender items `optIn: true` |
| Kavya | `packages/games/src/bot.ts` (`kavyaRwAnswers`, `kavyaRwMarks`, `kavyaRwDeeper`) | Bot answers, weighted marks, always Yes to "Go deeper?" |
| Board | `apps/web/src/features/arcade/boards/RememberWhenBoard.tsx` | Keyboard play; side-by-side reveal; marks |
| Memory Fight card | `apps/web/src/features/arcade/MemoryFightCard.tsx`, `apps/web/src/features/arcade/ShareCard.tsx` | 1080×1350 / 1080×1920 PNG drawn in the browser with only the prompt and the two answers (CP-GAME-08) |
| Arcade tile | `packages/games/src/registry.ts` (`ARCADE_TILES`) | Registry entry and keyboard map |

CP-GAME-08: "You say {a}. I say {b}. Settle this." (`packages/copy/src/strings.en.ts`, with Hinglish and Hindi).

## Data Models

- `RwState`: `round`, `phase` (`answer | reveal | mark | deeper | done`), `seed`, `deck`, `promptIds` (null in the
  deeper phase and in round 4), `sealed` and `envelopes` for `answer`, `mark`, `deeper` (per seat), `history`
  (completed rounds: `round`, `promptIds`, answer and mark envelopes per seat), `reported`, `finished`.
- Plaintext payloads, which exist only on the devices: `AnswerPayload = { answers: [a, a, a] }` (1–140 chars each),
  `MarkPayload = { marks: [m, m, m] }` with `m ∈ same | close | never`, `DeeperPayload = { deeper: boolean }`.
- Seal move: `{ type: "seal", phase: "answer" | "mark" | "deeper", round, env }`, AAD `roomId|round|phase|seat`.

## Correctness Properties

*A property is a statement that must hold for every valid execution. Each one below is a fast-check test that
runs 200 cases on every commit (G3) and 20,000 in the deep tier (`FC_TIER=deep`).*

### Property P-GAME-rw-a: Same prompts for both seats
*For any* random room seed, both seats always see identical prompt ids for a round.
**Validates: FR-G-RW-002** · `packages/games/src/rememberWhen.prop.test.ts`

### Property P-GAME-rw-b: Tender only on Yes + Yes
*For any* random choices, Tender prompts are never selected unless both seats sealed "Go deeper? Yes".
**Validates: FR-G-RW-003** · `packages/games/src/rememberWhen.prop.test.ts`

### Property P-GAME-rw-c: Mark after reveal; symmetric combination
*For any* random answers and marks, the mark phase starts only after reveal, and the combination rule is symmetric.
**Validates: FR-G-RW-001, FR-G-RW-004** · `packages/games/src/rememberWhen.prop.test.ts`

### Property P-ENGINE-a…g: Engine properties with the Remember When module
*For any* engine property defined in `game-engine`, it holds when the engine runs the Remember When module.
**Validates: FR-ENGINE-001, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-007, FR-ENGINE-010, FR-ENGINE-011, FR-ENGINE-012** ·
`packages/games/src/engine.prop.test.ts` (P-ENGINE-e in `crypto.prop.test.ts`, P-ENGINE-f in `bot.prop.test.ts`)

## Error Handling

| Code | HTTP | When | User sees |
|---|---|---|---|
| `round_not_sealed` | 400 | Marks sealed before both answers are sealed | "Both envelopes need sealing first." |
| `illegal_move` | 422 | A wrong round or phase, sealing twice, a malformed envelope, `finish` before round 3 ends, a second `result`, or any move after `done` | "That move isn't allowed." |

A room opened on a new device without `#k=` shows CP-GAME-07 (engine).

## Testing Strategy

- **Properties**: P-GAME-rw-a…c in `rememberWhen.prop.test.ts`; the engine properties re-run with this module;
  P-PRIV-e (`privacy.prop.test.ts`) generates random RW moves.
- **Unit**: `rememberWhen.test.ts` (payload validation, combination rule, tiers per round, Tender only on Yes + Yes,
  the full 3-round flow, stopping rules); `decks.test.ts`; G2 (`scripts/guards/copy-lint.mjs`).
- **E2E**: no numbered §18.3 scenario yet. `e2e/remember-when.spec.ts`: two bonds play three rounds, a Memory Fight
  and the Tender round after Yes + Yes.
