# ADR-003: Pure reducers in packages/*-core and packages/games

- **Status:** Accepted, 2026-12-02
- **Owner:** A (chain-core, haunt-core), C (games)
- **Spec:** §10.4, §11.2, §19.4

## Context

The product's promises (one parent per node, at most 3 passes, flames between 0 and 100, sealed game rounds) are invariants. They must hold in the API, in optimistic client UI and in the `chain-sim` growth simulator. Logic scattered across route handlers and components can't be property-tested and drifts between client and server.

## Decision

- All domain rules live in pure reducers:
  - `packages/chain-core`: `nodeReducer`, `inviteRules`, `statsProjection`;
  - `packages/haunt-core`: `bondReducer`, `candle`, `summonReducer`, `wallRules`;
  - `packages/games`: `engine`, one module per game, `bot`, `decks`.
- Signature: `reduce(state, event, { now, actor, seed? }) → { ok: true, state, effects } | { ok: false, code }`.
- **No clock reads** (`now` is injected), **no `Math.random`** (a seed is injected), no network or database access. Effects are descriptions the route performs after the database write.
- Every error `code` is an `ErrorCode` from `packages/contracts`, returned by the API unchanged.
- ESLint forbids `next`, `react`, `@supabase/*` and `node:*` imports in these packages.

## Consequences

- fast-check properties (§18.2) run against the real rules in milliseconds; the deep tier runs 20,000 cases nightly.
- `chain-sim` imports `chain-core`, so simulations can never drift from the app's rules.
- Client and server share the same code for optimistic UI and validation.
- Some duplication with SQL (for example, `candle_flame` in SQL must equal `flameNow` in TypeScript within 1e-9); a property and an integration test pin them together.
- Game boards (React) live in `apps/web/src/features/arcade/boards/`, not in `packages/games` (`docs/spec-decisions.md` #13).
