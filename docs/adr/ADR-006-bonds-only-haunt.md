# ADR-006: The Haunt is bonds-only; exact-handle search

- **Status:** Accepted, 2026-12-02
- **Owner:** A (data), B (UI)
- **Spec:** §4.4, §4.5 D6, §8.4–§8.5, §15.2 T5–T6

## Context

The Haunt holds profiles, photos, games and plans between friends. Public profiles, feeds and stranger discovery would bring growth loops, but also harassment, stalking, scraping, and pressure to perform for an audience. The users include people reconnecting after a drift, who must never feel watched.

## Decision

- **Everything social is visible only to the owner's active bonds**, enforced by RLS and re-checked per request (bond ended or blocked → hidden immediately).
- A bond needs **both sides**: an explicit accept, or an origin whose consent model counts as both (a remembered link the sender created; a Haunt-me link the owner sent).
- **Search is an exact, normalised `@handle` match only**: no display-name search, no autocomplete, no listing; 5 a minute and 30 an hour per player; identical responses for "not found" and "blocked".
- Non-bonds see a minimal card only (handle, display name, costume avatar, **Request bond**).
- No follower counts, like counts or ranking; Wall reactions are visible only to the author.
- Blocking is immediate and silent and cascades (ends the bond, removes summons membership, abandons rooms, hides content both ways).

## Consequences

- Growth inside The Haunt depends on the curse loop and personal invite links, not discovery.
- Handle enumeration and stranger contact are hard by design (P-BOND-f, rate limits).
- Photos have no public surface, which limits the harm a bad upload can do (photo moderation: spec §15.8).
- No "people you may know" and no contact upload, ever in the MVP.
