# ADR-008: One game engine with two modes, plus the `pnpm new:game` scaffold

- **Status:** Accepted, 2026-12-02
- **Owner:** C
- **Spec:** §4.5 D8, §5.13–§5.14, §9, §19.1

## Context

The Arcade needs four two-player games (two catch-up, two quick) in two days, built by one developer, with fairness guarantees (no peeking at the other seat's answers), end-to-end encryption for personal answers, and a client-only Demo Ghost bot for `/demo`.

## Decision

- **One engine** in `packages/games/engine`, pure reducers (ADR-003), with modes:
  - `sealed_rounds` (the Sealed Envelope rule: nothing from a round is revealed until both seats seal): *Since We Last Spoke*, *Remember When*, *Trick or Treat*;
  - `alternating_turns`: *Coffin Drop*;
  - `realtime` (stretch, presence only, stores nothing): *Tracking*.
- Optimistic concurrency: every accepted move increments `version`; a stale version returns `409 version_conflict`.
- Catch-up games are end-to-end encrypted; the server validates shape and phase order, never content. Quick games are server-authoritative plaintext.
- The Kavya bot runs the same reducers on the client (bot parity, P-ENGINE-f).
- **`pnpm new:game <name>`** scaffolds every new game: module doc, reducer stub, bot script, deck in 3 locales, property tests reusing P-ENGINE-a…g, Arcade and demo registration notes, keyboard map, E2E stub. It prints the elapsed time; games 3 and 4 should be much faster than game 1.

## Consequences

- Engine properties (P-ENGINE-a…g, P-PRIV-e) are written once and cover every game.
- Real-time play is deferred to stretch; the MVP games tolerate latency.
- Adding a game is a predictable, timed task, which makes the §20.4 cut order (drop Trick or Treat, then Remember When) cheap to apply.
