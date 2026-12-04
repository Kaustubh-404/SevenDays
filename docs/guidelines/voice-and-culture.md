# Voice and culture guideline

**Owner:** B · **Read before touching:** copy, locales, game decks, AI prompts · **Summarises:** spec §17.11–§17.12

## Tone rules

- **Voice:** a mischievous VHS ghost who is secretly a romantic. Short UPPERCASE OSD lines for the tape (≤ 32 characters); warm lowercase for the cure and The Haunt.
- **It teases; it never threatens.** The rules card and day 7 always say: **"Nothing bad happens. Promise."** (required line).
- **"Ghost" means someone you drifted from, never someone who died.** Say so the first time the word appears (CP-TAPE-06).
- **Never shame drift.** Candles dim because "life happens", never "you neglected". No "dying", no "dead" candles.
- **One-to-one only.** "Pass it to one friend" never becomes "forward to everyone".
- **Clarity beats creepiness.** Every spooky line has a plain-language sub-line on first use.
- **India register:** Latin-script Hinglish ("bas ek message"); "yaar" is fine; no caste, regional or religious jokes; no superstition.
- **US register:** Halloween-native puns; the "ghosting" pun is fine.
- Never "blessing". Never a sender's free text delivered to a non-bond.

## The banned list (machine-checked by guard G2)

The source of truth is **`packages/copy/src/banned.ts`**. Guard G2 (`node scripts/guards/copy-lint.mjs`, pre-commit and CI) reads its arrays and scans the string files (en, hinglish, hi), `templates.ts`, `prompts/*.md` and the game decks. Matching is case-insensitive and word-bounded (Unicode-aware). The arrays below mirror spec §17.11; if they differ from `banned.ts`, `banned.ts` wins and this page gets updated.

```ts
// death and threat
["dead", "died", "death", "rip", "funeral", "grave of {person}", "dead friend",
 "you will die", "bad luck", "something terrible", "or else", "before it's too late", "you owe"]
// broadcast pressure (one-to-one only)
["forward to 10", "share with all your groups", "send to everyone"]
// superstition and black magic (India: anti-superstition laws in some states)
["karma", "jinx", "evil eye", "nazar", "shraap", "श्राप", "kala jadu", "tona-totka", "black magic", "tantric"]
// film references (original content only)
["samara", "sadako", "the well", "long-haired girl", "ringu"]
// guilt and pressure (also used by the AI draft validator)
["why did you stop talking to me", "i know you've been avoiding me", "please reply"]
// shaming drift (when about friendships)
["abandoned", "ignored", "neglected", "failed"]
```

Plus curse words aimed at the user (per-language lists in `banned.ts`), and the AI validator's own list (curse, chain letter, tape, ghost, haunt, die/dead/death, "forward this", "why didn't you", "you never", "hope this finds you", "bhoot", "marr", "kyun nahi kiya"): see `ai-prompt-policy.md`.

**Game decks** (`packages/games/src/decks/*.json`) may use playful **grave / coffin / rise** flavour ("FOUR IN A GRAVE", "Coffin Drop", "the plan rises again"), but never "grave of {person}" and never death aimed at a real person. Everything else on the list applies to decks too.

**Length limits (also G2):** `wa.me` prefill text ≤ 2,000 characters; OSD lines ≤ 32 characters. Missing keys across en, hinglish and hi fail the guard.

## Approved examples: English (spec §17.12)

1. CP-TAPE-06 · Then text someone you've drifted from. Your "ghost". Someone you lost touch with, not someone who died.
2. CP-TAPE-07 · Do it within 7 days. Nothing bad happens. Promise.
3. CP-CURSE-01 · First, pass it to someone you talk to. Texting a friend first makes the hard text easier.
4. CP-CURSE-10 · Not yet. The tape will wait.
5. CP-CURSE-12 · You did the hard part. Whatever they say, you were brave.
6. CP-LAPSE-01 · SEVEN DAYS. THE TAPE FORGIVES YOU.
7. CP-GHOST-03 · That's all this is. A small light from someone who missed you.
8. CP-GHOST-04 · You don't have to reply. Nothing happens to anyone. This page forgets itself in 30 days.
9. CP-CANDLE-02 · Flickering, life's been busy
10. CP-SUMMON-01 · "Let's catch up soon" never happens. Summon it.

## Approved examples: Hinglish (Latin script)

1. CP-TAPE-06 · Phir us dost ko text kar jisse baat chhoot gayi. Tera "ghost". Matlab jisse contact toot gaya, koi aur matlab nahi.
2. CP-TAPE-07 · 7 din ke andar. Kuch bura nahi hoga. Promise.
3. CP-CURSE-01 · Pehle kisi roz wale dost ko bhej. Isse purane wale ko text karna easy lagta hai.
4. CP-CURSE-10 · Abhi nahi. Tape wait karegi.
5. CP-CURSE-12 · Mushkil kaam ho gaya. Jawab jo bhi aaye, tune himmat dikhayi.
6. CP-LAPSE-01 · 7 DIN KHATAM. TAPE NE MAAF KAR DIYA.
7. CP-GHOST-03 · Bas itni si baat hai. Kisi ne miss kiya, toh ek diya jala diya.
8. CP-GHOST-04 · Reply zaroori nahi. Kisi ko kuch nahi hoga. Yeh page 30 din mein khud mit jayega.
9. CP-CANDLE-02 · Tim-tima raha hai, life busy chal rahi hai
10. CP-SUMMON-01 · "Jaldi milte hain" kabhi hota nahi. Summon kar.

## Approved examples: Hindi (Devanagari)

Added by the native-speaker reviewer on the team. Hindi strings are not invented or machine-translated here; until the reviewer signs off, the `hi` locale falls back to English for any missing key (and G2 reports the gap).

## Candle copy (never shaming)

| State | English | Hinglish |
|---|---|---|
| Lit (70–100) | Lit, you two are close right now | Jal raha hai, abhi tum dono close ho |
| Flickering (40–69) | Flickering, life's been busy | Tim-tima raha hai, life busy chal rahi hai |
| Embers (10–39) | Embers, a small hello would do it | Angaare, ek chhota sa hello kaafi hai |
| Ghosting (0–9) | Drifting, {handle} is turning back into a ghost. Want to play something? | Door ho rahe ho, {handle} phir se ghost ban raha hai. Kuch khelein? |

## The copy A/B test ("curse" vs "haunted" framing)

Added after the test; not run yet. Record here: date, the two variants, the 5 people asked (no names: "tester 1…5"), how many flagged each framing, and the decision. Rule from spec §23.1: switch to the "haunted" framing if ≥ 2 of 5 flag the curse framing.

## Review

A teammate reviews tone in every PR that touches copy. G2 catches words; people catch tone.
