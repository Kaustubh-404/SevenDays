# ADR-007: The candle model

- **Status:** Accepted, 2026-12-02
- **Owner:** A
- **Spec:** §4.5 D7, §5.9, §8.6, §12.7

## Context

After a reconnection, friendships drift again because nothing notices the silence. We want a visible, shared signal of a friendship's health that nudges without guilt, can't be gamed by spamming, and is cheap to compute on a free database.

## Decision

- Each active bond has one **flame from 0 to 100**, shared by both members (P-CANDLE-f).
- **100 at formation.** A **2-day grace** after the last qualifying event, then **−5 per day**, continuous (not floored).
- **Relights** from real shared activity, capped per bond per UTC day across both members and idempotent on the event's source ID:

| Event | Delta | Cap |
|---|---|---|
| `game_move` | +10 | 1 a day |
| `game_finished` | +25 | none |
| `polaroid_tag` | +15 | none |
| `reaction` | +5 | 3 a day |
| `summon_vote` | +10 | none |
| `summon_confirmed` | +40 | none |
| `relight` (button) | +15 | 1 a day |

- Bands: **Lit** 70–100, **Flickering** 40–69, **Embers** 10–39, **Ghosting** 0–9.
- **Lazy decay on read:** store `stored_flame` and `last_event_at`; compute `flame_now` when read (`candle_flame()` in SQL equals `flameNow` in `packages/haunt-core`). Capped or repeated events are logged but don't reset decay.
- One `candle_flickering` whisper per member per Lit → Flickering entry, with "Play a 2-minute game" and "Summon a call".
- Copy is never shaming: "life's been busy", never "neglected", "dying" or "dead".

## Consequences

- No per-bond cron work: reads compute the flame; the sweep only sends band-entry whispers.
- Properties P-CANDLE-a…i pin bounds, monotone decay, grace, idempotency, caps, symmetry and replay.
- A quiet friendship reaches Ghosting about 20 days after the last activity, which matches the "turning back into a ghost" story.
- The numbers are a product choice, not science; they can change in V1 with a new ADR.
