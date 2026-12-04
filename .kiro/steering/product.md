---
inclusion: always
---

# Product: Seven Days

A cursed tape that only lifts when you text a friend you've lost touch with. Then The Haunt keeps you close.
Tagline: **Be kind. Rewind.**

## The two halves

1. **Seven Days (the door):** a friend passes you a tape → 7-day countdown → pass it to one current friend →
   name your ghost (on the device only) → AI helps with the first line → you send it yourself → the curse
   lifts → pass to two more friends.
2. **The Haunt (the house):** bonds-only profiles and Polaroids, exact @handle search, a candle per friendship
   that dims with silence, an Arcade of two-player games, and Summons (plans that rise until they get a date).

## Rules that shape every feature

- **The spooky UI is the function, never decoration.** Curse = the excuse to text. Ghost = the person you
  drifted from (**never someone who died**). Candle = friendship health. Rewind = the second chance. If an
  effect doesn't drive a mechanic, cut it.
- **It teases; it never threatens.** Day 7 is "forgiven", never doomed. "Nothing bad happens. Promise."
- **18+ only.** India first (English, Hinglish; Hindi stretch), then the US.
- **Non-goals:** no public profiles or feeds, no in-app chat, no contact upload, no live location, no stranger
  search, no web push, no native app, nothing from any cursed-tape film.
- **Count what matters:** reach-outs, replies, bonds and games. Demo and bot activity never counts.
  Numbers are generated from `evidence/numbers/*.json`, never typed.

## When the spec is unclear

The product spec (`Seven_Days_Spec.md` v1.1) is the source of truth; its requirements are extracted to
`docs/requirements.json`. Where it is ambiguous, pick the **more private and more conservative** behaviour and
log it in `docs/spec-decisions.md` (use `#spec-decisions` to load the log).

Full guideline: #[[file:docs/guidelines/product.md]]
