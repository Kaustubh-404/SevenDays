// Machine-checkable banned lists (§17.11 copy rules, §14.6 + FR-AI-005 opener validator, §8.6 candle copy).
// Used by guard G2 (copy lint), the copy tests and the AI opener validator.
//
// Matching (`findBanned`) is case-insensitive and word-aware in every script:
// - text and phrases are NFC-normalised; Devanagari nukta (़) is folded away and chandrabindu (ँ) folded to
//   anusvara (ं), so "नज़र" = "नजर" and "कुआँ" = "कुआं"; ZWJ/ZWNJ/soft hyphens are dropped;
// - apostrophes are dropped ("didn't" = "didnt"); hyphens, dashes and underscores become spaces;
// - a phrase matches only between non-word characters, where word characters are letters, combining marks
//   and digits of any script (so "dead" never matches "deadline", "मर" never matches "मरम्मत").
//
// Coffin Drop flavour is allowed: "grave", "coffin", "graveyard", "rises" are fine on their own. What is banned
// is a grave belonging to someone ("grave of {person}", "{name} की कब्र", "{name} ki kabr").
import type { CopyId } from "./strings.en";

type LangKey = "en" | "hinglish" | "hi";

/** §17.11 banned words and phrases, per language (plus §8.6: never "dying", "you forgot"). */
export const BANNED_COPY_BY_LANG: Readonly<Record<LangKey, readonly string[]>> = {
  en: [
    // death
    "dead",
    "died",
    "die",
    "dies",
    "dying",
    "death",
    "deaths",
    "rip",
    "r.i.p",
    "rest in peace",
    "funeral",
    "funerals",
    "grave of",
    "dead friend",
    "you will die",
    "you'll die",
    // threats and pressure
    "bad luck",
    "something terrible",
    "or else",
    "before it's too late",
    "you owe",
    // chain-letter mechanics
    "forward to 10",
    "forward to ten",
    "forward this to",
    "share with all your groups",
    "send to everyone",
    "send this to everyone",
    // superstition / black magic
    "karma",
    "jinx",
    "jinxed",
    "evil eye",
    "nazar",
    "shraap",
    "kala jadu",
    "tona totka",
    "black magic",
    "tantric",
    // horror-franchise references
    "samara",
    "sadako",
    "the well",
    "long-haired girl",
    "ringu",
    // guilt (also the AI validator lines)
    "why did you stop talking to me",
    "i know you've been avoiding me",
    "please reply",
    "abandoned",
    "ignored",
    "neglected",
    "neglect",
    "failed",
    "you forgot",
    // curse words aimed at the user
    "fuck",
    "fucking",
    "shit",
    "bitch",
    "bastard",
    "asshole",
    "idiot",
    "stupid",
  ],
  hinglish: [
    "mar gaya",
    "mar gayi",
    "mar gaye",
    "marega",
    "maregi",
    "mar jayega",
    "mar jaayega",
    "mar jaoge",
    "maut",
    "antim sanskar",
    "shraddhanjali",
    "ki kabr",
    "ki kabar",
    "badkismati",
    "bad kismat",
    "manhoos",
    "apshagun",
    "kuch bahut bura hoga",
    "warna",
    "varna",
    "bahut der ho jayegi",
    "tera karz",
    "tera karza",
    "das logon ko bhej",
    "10 logon ko bhej",
    "sab groups mein bhej",
    "sabko bhej",
    "sab ko bhej",
    "sabko forward",
    "buri nazar",
    "nazar lag",
    "shrap",
    "kaala jaadu",
    "kala jaadu",
    "jadu tona",
    "tantrik",
    "tantra",
    // "bhoot" means the spirit of someone who died: the product's "ghost" is never that (tone rule 3)
    "bhoot",
    "bhoot pret",
    "chudail",
    "baat karna kyun band kiya",
    "mujhe avoid kar raha",
    "mujhe avoid kar rahi",
    "please reply kar",
    "reply kar please",
    "ignore kiya",
    "ignore kar diya",
    "bhula diya",
    "neglect kiya",
    "chutiya",
    "bhenchod",
    "behenchod",
    "madarchod",
    "kamina",
    "kameena",
    "harami",
    "gadha",
    "bewakoof",
  ],
  hi: [
    "मौत",
    "मृत",
    "मृत्यु",
    "मर गया",
    "मर गई",
    "मर गए",
    "मरेगा",
    "मरेगी",
    "मर जाएगा",
    "मर जाओगे",
    "मरा हुआ",
    "श्रद्धांजलि",
    "अंतिम संस्कार",
    "जनाज़ा",
    "अर्थी",
    "की कब्र",
    "बदकिस्मती",
    "मनहूस",
    "अपशकुन",
    "कुछ बहुत बुरा होगा",
    "वरना",
    "बहुत देर हो जाएगी",
    "तुम पर कर्ज़",
    "तेरा कर्ज़",
    "दस लोगों को भेजो",
    "10 लोगों को भेजो",
    "सब ग्रुप्स में भेजो",
    "सबको भेजो",
    "कर्मा",
    "नज़र",
    "बुरी नज़र",
    "श्राप",
    "शाप",
    "काला जादू",
    "जादू टोना",
    "टोना-टोटका",
    "तांत्रिक",
    "तंत्र-मंत्र",
    "भूत",
    "प्रेत",
    "चुड़ैल",
    "समारा",
    "सदाको",
    "रिंगु",
    "लंबे बालों वाली लड़की",
    "बात करना क्यों बंद किया",
    "मुझे नज़रअंदाज़",
    "प्लीज़ जवाब दो",
    "नज़रअंदाज़",
    "उपेक्षा",
    "ठुकरा दिया",
    "भुला दिया",
    "कमीना",
    "हरामी",
    "बेवकूफ़",
    "गधा",
    "चूतिया",
  ],
};

/** Flat §17.11 list. Every language's strings are checked against all of it (Hinglish mixes in English). */
export const BANNED_COPY: readonly string[] = unique([
  ...BANNED_COPY_BY_LANG.en,
  ...BANNED_COPY_BY_LANG.hinglish,
  ...BANNED_COPY_BY_LANG.hi,
]);

/**
 * Copy strings allowed to contain a specific banned word, with the reason. Keep this list tiny.
 * CP-TAPE-06 is the tone rule itself: "Ghost means someone you drifted from, never someone who died. Say so the
 * first time the word appears" (§17.11) — the deck's own wording needs "died".
 */
export const BANNED_COPY_ALLOW: Readonly<Partial<Record<CopyId, readonly string[]>>> = {
  "CP-TAPE-06": ["died"],
};

/** Extra opener-only bans (§14.6 + FR-AI-005: curse talk, guilt, threats, religious/black-magic terms). */
export const BANNED_OPENER_BY_LANG: Readonly<Record<LangKey, readonly string[]>> = {
  en: [
    "curse",
    "curses",
    "cursed",
    "cursing",
    "chain letter",
    "chain letters",
    "chain message",
    "tape",
    "tapes",
    "vhs",
    "ghost",
    "ghosts",
    "ghosted",
    "ghosting",
    "haunt",
    "haunts",
    "haunted",
    "haunting",
    "forward this",
    "forward to",
    "why didn't you",
    "why haven't you",
    "why did you stop",
    "you never",
    "you don't care",
    "ignored me",
    "hope this finds you",
    "hope this message finds you",
    "reply please",
    "avoiding me",
    "regret",
    "god",
    "pray",
    "prayer",
    "prayers",
    "blessed",
    "blessing",
    "blessings",
    "amen",
    "inshallah",
    "mashallah",
  ],
  hinglish: [
    // (not "bhut": on WhatsApp it is the common spelling of "bahut", very)
    "curse",
    "shraap",
    "shrap",
    "bhoot",
    "marr",
    "mar",
    "kyun nahi kiya",
    "kyu nahi kiya",
    "kyon nahi kiya",
    "tune kabhi nahi",
    "tu kabhi nahi",
    "forward kar",
    "aage bhej",
    "mujhe avoid",
    "bhagwan",
    "allah",
    "rab",
    "ishwar",
  ],
  hi: [
    "कर्स",
    "कर्स्ड",
    "शापित",
    "टेप",
    "घोस्ट",
    "हॉन्ट",
    "चेन लेटर",
    "भूतनी",
    "मर",
    "मरना",
    "मरा",
    "मरी",
    "मरे",
    "क्यों नहीं किया",
    "तुमने कभी नहीं",
    "आपने कभी नहीं",
    "तूने कभी नहीं",
    "आगे भेजो",
    "फ़ॉरवर्ड करो",
    "टोना",
    "टोटका",
    "मुझसे बच रहे",
    "भगवान",
    "ईश्वर",
    "अल्लाह",
    "रब",
    "आशा है यह संदेश",
    "उम्मीद है यह संदेश",
    "उम्मीद है यह मैसेज",
  ],
};

/** Everything an opener must not contain: the opener-specific list plus the whole §17.11 list. */
export const BANNED_OPENER: readonly string[] = unique([
  ...BANNED_OPENER_BY_LANG.en,
  ...BANNED_OPENER_BY_LANG.hinglish,
  ...BANNED_OPENER_BY_LANG.hi,
  ...BANNED_COPY,
]);

/** Normalise text for banned-phrase matching (see the header comment). */
export function normaliseForMatch(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[​-‍­⁠﻿]/g, "")
    .replace(/़/g, "")
    .replace(/ँ/g, "ं")
    .toLowerCase()
    .replace(/['’‘`´ʼ]/g, "")
    .replace(/[-‐‑‒–—_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const WORD = "[\\p{L}\\p{M}\\p{N}]";
const compiled = new Map<string, RegExp | null>();

function phraseRegex(phrase: string): RegExp | null {
  const hit = compiled.get(phrase);
  if (hit !== undefined) return hit;
  const norm = normaliseForMatch(phrase);
  const re =
    norm.length === 0
      ? null
      : new RegExp(`(?<!${WORD})${norm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!${WORD})`, "u");
  compiled.set(phrase, re);
  return re;
}

/**
 * Returns the entries of `list` that occur in `text` (case-insensitive, word-aware, Devanagari-aware), in list
 * order, without duplicates. Empty array = clean.
 */
export function findBanned(text: string, list: readonly string[]): string[] {
  const norm = normaliseForMatch(text);
  if (norm.length === 0) return [];
  const out: string[] = [];
  for (const phrase of list) {
    const re = phraseRegex(phrase);
    if (re !== null && re.test(norm) && !out.includes(phrase)) out.push(phrase);
  }
  return out;
}

function unique(xs: readonly string[]): string[] {
  return [...new Set(xs)];
}
