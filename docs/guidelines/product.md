# Product guideline

**Owner:** A · **Read before touching:** anything · **Summarises:** spec §1–§4

## The one-line pitch

A cursed tape that only lifts when you text a friend you've lost touch with. Then The Haunt keeps you close.

Tagline: **Be kind. Rewind.**

## The two halves

1. **Seven Days, the door.** A friend sends you a link: "You've been cursed. 7 days." A 15-second VHS tape plays. The only cure is to reach out to someone you've drifted from. You pass the tape to one current friend first, name your ghost (the name never leaves your phone), get help with the first line, send it yourself, and the curse lifts. Then you pass the tape to two more friends.
2. **The Haunt, the house.** Once you're back in touch, you bond in the app: friends-only profiles and Polaroids, exact @handle search, a candle for every friendship that dims when you go quiet, an Arcade of two-player games, and Summons (plans that keep rising until they get a date).

## The core loop in 7 steps

1. **Receive** a pass link from a friend and watch the tape (`/t/[token]`).
2. **Accept** the tape (18+ confirmation; anonymous sign-in on the first tap).
3. **Pass 1:** send the tape to one friend you already talk to ("I passed it").
4. **Name your ghost** on the device. Only the event `summon` reaches the server.
5. **Draft:** three AI openers (or templates), with "What leaves your phone" showing the exact payload.
6. **Send it yourself** on WhatsApp or any app, tap **I sent it**, and the curse **lifts**.
7. **Passes 2–3** to two more friends, an optional remembered link for the ghost, then "Make it last: open The Haunt".

Day 7 without a lift is "forgiven", never doomed. One Rewind gives 7 more days.

## Users

- **18+ only**, self-declared. India first (English, Hinglish; Hindi in Devanagari is stretch), and the US.
- **Primary:** someone who misses a friend and needs an excuse and a first line (Riya, 24, Bengaluru).
- **Spreader:** a student who loves passing playful things on (Arjun, 22, Jaipur).
- **The ghost:** the person who receives the message; must never feel tracked or pressured (Meera, 27, Mumbai).
- **The first-time visitor on a laptop:** 60 seconds, solo, no phone; uses `/demo` with a labelled bot (Sam, 29, Ohio).
- **Friends back in touch:** different cities and time zones; want something light to do weekly.

All personas are fictional.

## Glossary (short; full glossary in spec §24.1)

| Term | Meaning |
|---|---|
| Tape | One curse instance as a person experiences it: the link, the VHS video, the 7-day countdown |
| Node | The server record of one person's curse. The chain is a forest of nodes |
| Pass | Sending the tape to one current friend via a one-time link. Max 3 per node: 1 before the ghost, 2–3 after the lift |
| Ghost | Someone you've drifted from. **Never someone who died.** Named only on your device |
| Reach-out | The message you send your ghost, yourself |
| Lift | Ending your curse by confirming "I sent it" |
| Remembered link | Optional `/r/[token]` link added to a reach-out; the ghost lands on a warm candle page |
| The Spread | The global, anonymous live map of every curse |
| The Haunt | The friends space: bonds, profiles, wall, games, summons |
| Bond | A mutual friendship (both sides accepted) |
| Candle | The health of one bond, 0–100: Lit, Flickering, Embers, Ghosting |
| Polaroid | A photo post visible only to your bonds |
| Summon | A plan with time options that keeps rising until confirmed |
| Arcade / Room | The game hub / one game session between two players |
| Demo Ghost | Kavya, a client-side bot, always labelled **DEMO GHOST · bot** |

## Non-goals (spec §4.4)

- No public profiles, public feed, follower counts or like counts. Everything social is bonds-only.
- No in-app chat or DMs. Conversations happen on WhatsApp, Telegram or SMS via prefilled hand-offs.
- No contact-book upload, no phone-number matching, no "people you may know".
- No live location. City is optional, coarse and opt-in.
- No browsing or searching strangers. Only an **exact @handle** lookup.
- No native app, no app store, **no web push in the MVP**.
- No content from any film's cursed-tape franchise; no black-magic or real-death language.
- No minors.

## The spooky UI is the function, never decoration

Every spooky element carries a mechanic:

- the **curse** is the excuse to text someone;
- the **ghost** is the person you drifted from;
- the **candle** shows a friendship's health and dims with silence;
- **haunting** and **summoning** keep plans alive until they happen;
- **rewind** is the second chance.

If a spooky effect doesn't explain or drive something, cut it. Every spooky line gets a plain-language sub-line on first use.

## Success metrics

We count **reach-outs, replies, bonds and games**, not sign-ups or page views.

- Launch-week targets: ≥ 40 real cursed people, ≥ 15 reported reach-outs, ≥ 10 bonds, ≥ 10 games between real users.
- The 60-second demo path works on a laptop and a phone.
- Numbers are **generated, never typed**: quoted only from `evidence/numbers/<timestamp>.json` snapshots, self-reported vs verified labelled (spec §21.4–§21.5).
- Demo and bot activity never counts.
