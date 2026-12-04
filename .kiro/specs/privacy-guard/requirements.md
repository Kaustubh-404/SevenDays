# Requirements Document: `privacy-guard`

## Introduction

A ghost's name never leaves the phone. This spec covers the layers that keep that promise: local-only storage,
one network chokepoint that refuses private values, a schema the guard won't let hold a name or number, URL
fragments for names that must travel, an event-meta whitelist, body-free logs and a plain disclosure on
`/about#privacy`. FR-PRIV-009 (Delete my Haunt) is specified in `haunt-profiles-bonds`.

| | |
|---|---|
| Owner | A |
| Priority | P0 |
| Product spec | §5.16, §14.3, §15.3, §15.4, §19.3 (G1) |
| Module doc | #[[file:docs/modules/privacy-guard.md]] |
| Canonical IDs | #[[file:docs/requirements.json]] (acceptance criteria below are copied from it word for word) |

## Glossary

- **Ghost**: someone the player drifted from. Named only on the device.
- **`LocalOnly<T>`**: a branded type for values that must never leave the device; contract request types are
  declared free of it, so passing one is a compile error.
- **Chokepoint**: `apps/web/src/lib/api.ts`, the one client module that talks to the network.
- **Local-name registry**: the ghost name tokens, numbers, memories, pass labels and room keys loaded from the
  device stores, which the chokepoint scans every request against.
- **Fragment**: the part of a URL after `#`. Browsers never send it to a server. `#f=` carries the curser's
  display name, `#k=` a game key.
- **Guard G1**: the repository privacy guard, a schema half (`migration-pii-check.mjs`) and a code half
  (`privacy-scan.mjs`).

## Requirements

### Requirement 1: The ghost stays on the phone

**User Story:** As a player naming my ghost, I want their name and number kept on my phone only, so that the
person I drifted from is never recorded anywhere else.

#### Acceptance Criteria

1. `FR-PRIV-001` THE SYSTEM SHALL store ghost names, ghost phone numbers, pass recipients' labels and room keys only in IndexedDB on the device, typed as `LocalOnly<T>`.
2. `FR-PRIV-002` THE SYSTEM SHALL route every client network request through one module (`lib/api.ts`) that refuses to serialise any `LocalOnly` value or any string registered in the local-name registry.
3. `FR-PRIV-004` THE SYSTEM SHALL carry the curser's display name only in the URL fragment `#f=`, and the game key only in `#k=`.

### Requirement 2: A server that can't hold a name

**User Story:** As the product owner, I want the database unable to store a name, a phone number or free-text
analytics, so that no bug or later feature can quietly start keeping them.

#### Acceptance Criteria

1. `FR-PRIV-003` THE SYSTEM SHALL have no server table column that can hold a ghost name or a phone number; migrations adding PII-looking columns SHALL be blocked (repository guard G1).
2. `FR-PRIV-005` THE SYSTEM SHALL whitelist analytics `events.meta` keys (`channel`, `lang`, `game_kind`, `step`, `found`), where `found` is a boolean, and reject free text.

### Requirement 3: Logs without personal data

**User Story:** As the on-call developer, I want requests and errors logged with a request ID and nothing
personal, so that I can debug a failure without reading anyone's messages.

#### Acceptance Criteria

1. `FR-PRIV-006` THE SYSTEM SHALL never log request bodies (application logs carry route, status, latency and a request ID only).
2. `FR-OPS-006` THE SYSTEM SHALL report client errors and server 5xx to an error log with a request ID, without personal data.

### Requirement 4: Show what leaves the phone

**User Story:** As a careful player, I want to read what the app stores and see the exact request before it is
sent, so that I can check the promise instead of taking it on trust.

#### Acceptance Criteria

1. `FR-PRIV-007` THE SYSTEM SHALL publish `/about#privacy` with a plain list of what leaves the phone, what the server stores, and for how long.
2. `FR-PRIV-008` THE SYSTEM SHALL show "What leaves your phone" with the exact JSON of the draft request before it is sent.
