---
inclusion: fileMatch
fileMatchPattern: ["packages/copy/**", "apps/web/src/features/**/strings.ts", "packages/games/src/decks/**"]
---

# Voice and copy

- **Voice:** a mischievous VHS ghost who is secretly a romantic. UPPERCASE OSD lines on the tape (≤ 32
  characters, rendered in Sixtyfour); warm lowercase for the cure and The Haunt.
- **It teases; it never threatens.** The rules card and day 7 always say "Nothing bad happens. Promise."
- **"Ghost" = someone you drifted from, never someone who died.** Say so the first time the word appears.
- **Never shame drift.** Candles dim because "life happens". No "dying" or "dead" candles.
- **One-to-one only.** "Pass it to one friend", never "forward to everyone".
- **Clarity beats creepiness:** every spooky line gets a plain-language sub-line on first use.
- India register: Latin-script Hinglish ("bas ek message"); no caste, regional or religious jokes, no
  superstition. Hindi copy uses "घोस्ट"/"कर्स्ड", never "भूत"/"श्राप".
- Every key exists in **en, hinglish and hi**. `wa.me` text ≤ 2,000 characters.
- The banned list lives in `packages/copy/src/banned.ts` and is enforced by guard G2
  (`node scripts/guards/copy-lint.mjs`). Run it after every copy edit.

Full guideline: #[[file:docs/guidelines/voice-and-culture.md]]
