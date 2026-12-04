# Requirements Document: `chain-map`

## Introduction

The Spread is the global, anonymous live map of every curse. This spec covers `/spread`: the radial tree on a single
canvas, live growth, Rewind, Find my candle, the polling fallback, TV mode and the optional city bubbles. The data
(`GET /api/chain`, the counters and the demo reel separation) is owned by `impact-counters` (FR-SPREAD-001/004/007).

| | |
|---|---|
| Owner | C (UI) + A (data) |
| Priority | P1 (basic counters + list are P0, built by B in step 1.12) |
| Product spec | §5.6, §7.1–§7.7, §12.10 (`spread` channel) |
| Module doc | #[[file:docs/modules/chain-map.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **The Spread**: the global, anonymous live map of every curse (`/spread`).
- **Glyph**: how a node is drawn; it encodes the node's state (§7.3).
- **Tip**: the newest growing node of the tree, which TV mode follows.
- **Rewind**: a replay of the whole spread from the first seed to now, under a VCR timecode.
- **Find my candle**: flying the camera to the viewer's own node, whose id is stored only on the device.
- **City bubble**: an opt-in aggregate of players per city, never joined to a tree node.

## Requirements

### Requirement 1: A living tree

**User Story:** As a spreader, I want to see the chain as a tree that grows while I watch, so that I can see where my
tape went and how far it travelled.

#### Acceptance Criteria

1. `FR-SPREAD-002` THE SYSTEM SHALL render the forest as a radial tree on Canvas 2D with zoom and pan, where node glyphs encode state (§7.3).
2. `FR-SPREAD-003` WHEN a node is added or updated, THE SYSTEM SHALL animate it into place within 2 s of the server commit.

### Requirement 2: Rewind and Find my candle

**User Story:** As a player, I want to replay how the spread grew and to find my own candle in it, so that I can see my
part in the chain without the server ever knowing which node is mine.

#### Acceptance Criteria

1. `FR-SPREAD-005` WHEN the viewer taps Rewind, THE SYSTEM SHALL replay the spread from the first seed to now in ≤ 20 s with a VCR timecode.
2. `FR-SPREAD-006` WHEN the viewer has a node (id stored locally), THE SYSTEM SHALL offer Find my candle, flying the camera to it and highlighting its lineage.

### Requirement 3: Stay current when the live feed drops

**User Story:** As a viewer on a flaky connection, I want The Spread to keep refreshing and to tell me when it isn't
live, so that I never mistake a stale map for a live one.

#### Acceptance Criteria

1. `FR-SPREAD-008` IF the Realtime connection drops, THEN THE SYSTEM SHALL poll `GET /api/chain?since=` every 5 s and show "Live feed lost — refreshing every few seconds".

### Requirement 4: TV mode

**User Story:** As the team showing Seven Days on a big screen, I want a chrome-free view that follows the newest
growth, so that the map can run on its own.

#### Acceptance Criteria

1. `FR-SPREAD-009` THE SYSTEM SHALL offer a TV mode (`/spread?tv=1`) that hides chrome and follows the newest growing tip.

### Requirement 5: City bubbles (stretch)

**User Story:** As a player who opted in to a city, I want to see that my city is part of the spread without anyone
being placed on the tree, so that the map feels local but stays anonymous.

#### Acceptance Criteria

1. `FR-SPREAD-010` WHERE players opted in to a city, THE SYSTEM MAY show city bubbles only for cities with ≥ 3 such players, never joined to tree nodes.
