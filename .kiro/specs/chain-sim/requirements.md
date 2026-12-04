# Requirements Document: `chain-sim`

## Introduction

`chain-sim` is an internal planning and checking tool, not a product feature, so it has no `FR-` rows in §5. It
imports the real rules from `packages/chain-core` (specified in #[[file:.kiro/specs/curse-chain-core/requirements.md]])
to simulate how many seeds the launch needs, to fit rates from the public counters, and to replay anonymous event
exports and report any breach of the curse-chain-core properties P-CORE-a…f. Its requirements come from §19.4: each
criterion below is keyed by its command and copied word for word from the module doc, and the checked properties are
copied word for word from `requirements.json`.

| | |
|---|---|
| Owner | C |
| Priority | P1 (built on the first night) |
| Product spec | §19.4, §21.1, §21.3 |
| Module doc | #[[file:docs/modules/chain-sim.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (P-CORE-a…f statements below are copied from it word for word) |

## Glossary

- **Seed**: a root tape a developer sends one to one on seeding day.
- **R (mean offspring)**: the average number of claimed children per claimed node; below 1, every chain ends.
- **Extinction probability**: the chance that every chain has stopped growing.
- **Prior**: an assumed rate (open, pass, lift, reply, bond) used before any real data exists.
- **Fitted rate**: a rate estimated from the public `/api/stats`, with an 80% interval.
- **Anonymous export**: JSON lines of curse events whose ids are opaque aliases, never real ids or names.

## Requirements

### Requirement 1: Simulate the spread

**User Story:** As the team planning launch day, I want to simulate how a set of seeds spreads under given rates, so
that we know the likely range of outcomes before we send anything.

#### Acceptance Criteria

1. `pnpm sim run` Simulate N seeds with open / pass / lift / reply / bond rates and delays over a horizon; report percentiles, extinction probability, mean offspring R, a time series and 3 ASCII tree shapes

### Requirement 2: Plan the seed count

**User Story:** As the team planning launch day, I want the number of seeds needed to reach a target by a given time
with a stated confidence, so that the seed count is a decision, not a guess.

#### Acceptance Criteria

1. `pnpm sim plan` Seeds needed for a target (cursed, reach-outs) by a time with a confidence level; uses fitted rates with `--observed`

### Requirement 3: Fit rates from the public counters

**User Story:** As the team on launch day, I want to replace the priors with rates fitted from the live public counters,
so that reseed decisions rest on what is actually happening.

#### Acceptance Criteria

1. `pnpm sim fit` Rates with 80% intervals and R from the public `/api/stats` only

### Requirement 4: Check real histories against the rules

**User Story:** As the developer on call, I want to replay an anonymous event export through the real reducer and see
any broken invariant with the smallest slice that shows it, so that a bug in production is caught and easy to
reproduce.

#### Acceptance Criteria

1. `pnpm sim check` Replay an anonymous event export through `chain-core` and report P-CORE-a…f violations with minimal slices
2. `P-CORE-a` Every non-root node has exactly one parent, and `depth = parent.depth + 1`; roots have depth 0.
3. `P-CORE-b` The forest is acyclic: no node is its own ancestor; `path` is consistent with the parent chain.
4. `P-CORE-c` `0 ≤ passes_used ≤ 3`; pass 1 only before `summoned`; passes 2–3 only after `lifted`.
5. `P-CORE-d` A player has at most one node in an active state at any time.
6. `P-CORE-e` `lifted` is reachable only through `summoned` (or `rewound` with `warmed_at` and `summoned_at` set); no node is lifted twice.
7. `P-CORE-f` `rewinds_used ∈ {0,1}`; rewind succeeds only from `lapsed` with `rewinds_used = 0`.

### Requirement 5: Same rules, no personal data

**User Story:** As the product owner, I want the simulator to run the app's own rules and never see personal data, so
that its numbers can't drift from the product and using it never puts anyone at risk.

#### Acceptance Criteria

1. It imports `packages/chain-core`, so the simulation can never drift from the real rules.
2. It reads only public aggregates or anonymous exports; it never touches personal data.
