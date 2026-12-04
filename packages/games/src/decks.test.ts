// Validates: FR-G-SWLS-005, FR-G-RW-002, FR-G-RW-003, FR-G-TOT-003, FR-G-TRACK-001, FR-ENGINE-010
// Deck lint (§9.2, §17.11): schema, counts, unique ids, ≤ 90 chars, locales, languages, banned words, no PII.
import { containsPii } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import { kavyaSwlsSets } from "./bot";
import { DECKS, DECK_FILES, DECK_TEXT_MAX, DeckSchema, deckFor, deckItem, fillTemplate, textFor } from "./decks";
import type { DeckItem } from "./decks";
import { WritePayload } from "./sinceWeLastSpoke";
import type { DeckChoice } from "./types";

const ALL: DeckItem[] = DECK_FILES.flatMap((f) => [...DECKS[f]]);
const variants = (it: DeckItem): string[] => [it.text.en, it.text.hinglish, it.text.hi].filter((x): x is string => typeof x === "string");
const DEVANAGARI = /[ऀ-ॿ]/;

/** §17.11 banned words and phrases (case-insensitive; English, Hinglish and Hindi variants), plus §9.2 source bans. */
const BANNED: RegExp[] = [
  /\bdead\b/i, /\bdied\b/i, /\bdeath\b/i, /\brip\b/i, /\bfuneral/i, /\bgrave of\b/i, /dead friend/i,
  /you will die/i, /bad luck/i, /something terrible/i, /\bor else\b/i, /before it'?s too late/i, /\byou owe\b/i,
  /forward to \d+/i, /share with all your groups/i, /send to everyone/i,
  /\bkarma\b/i, /\bjinx/i, /evil eye/i, /\bnazar\b/i, /\bshraap\b/i, /श्राप/, /kala jadu/i, /काला जादू/, /tona[- ]?totka/i, /टोना/, /black magic/i, /\btantric/i,
  /\bsamara\b/i, /\bsadako\b/i, /\bthe well\b/i, /long-haired girl/i, /\bringu?\b/i,
  /why did you stop talking to me/i, /i know you'?ve been avoiding me/i, /please reply/i,
  /\babandoned\b/i, /\bignored\b/i, /\bneglected\b/i, /\bfailed\b/i,
  /मौत/, /मृत्यु/, /मर गय/, /मरना/, /\bmaut\b/i, /\bmar gay[ae]\b/i, /\bmarna\b/i,
  /not really strangers/i, /36 questions/i,
];

/** The §9.2–§9.7 sample rows (id → English). Two were reworded to pass the banned-word lint (see report). */
const SPEC_SAMPLES: Record<string, string> = {
  "swls.places.01": "A city I moved to for work",
  "swls.places.02": "A state I lived in",
  "swls.places.03": "A trek I actually finished",
  "swls.places.04": "A road trip I took",
  "swls.work.01": "An exam I cleared (or didn't)",
  "swls.work.02": "My job title now, honestly",
  "swls.work.03": "A job I quit",
  "swls.skills.01": "A dish I can now cook (dal counts)",
  "swls.skills.02": "A language I'm learning",
  "swls.skills.03": "Something I can fix now",
  "swls.people.01": "A wedding I danced at",
  "swls.people.02": "Someone famous I met",
  "swls.pets.01": "A pet I adopted",
  "swls.pets.02": "A gadget I regret buying",
  "swls.firsts.01": "My first salary went on…",
  "swls.firsts.02": "My first apartment",
  "rw.warm.01": "Where did we first meet?",
  "rw.warm.02": "Our usual canteen order?",
  "rw.warm.03": "What was always in our dorm fridge?",
  "rw.warm.04": "Which teacher's catchphrase do you still hear?",
  "rw.spec.01": "The movie we bunked class for?",
  "rw.spec.02": "The worst road-trip snack?",
  "rw.spec.03": "What did I always borrow from you?",
  "rw.chaos.01": "Our worst plan that somehow worked?",
  "rw.chaos.02": "The 2 a.m. Maggi incident: what actually happened?",
  "rw.chaos.03": "The time we got lost: where were we even going?",
  "rw.chaos.04": "Who got us in trouble, and how?",
  "rw.tender.01": "Something I never thanked you for",
  "rw.tender.02": "When did you have my back?",
  "rw.tender.03": "What do you miss from back then?",
  "rw.tender.04": "What's one thing I'd be surprised you remember?",
  "track.light.01": "What's a food you'd travel back for?",
  "track.light.02": "Best street food within 1 km of your home right now?",
  "track.light.03": "Best diner order of all time?",
  "track.light.04": "What's on your phone's lock screen and why?",
  "track.catch.01": "Who from back then do you still talk to?",
  "track.catch.02": "What changed about you that I'd notice first?",
  "track.catch.03": 'Which relative asks about your "plans" the most?',
  "track.catch.04": "Where would you live if work didn't matter?",
  "track.deep.01": "What's one thing you wish you'd told me back then?",
  "track.deep.02": "When did you last feel really proud of yourself?",
  "track.deep.03": "What's something you're quietly working on?",
  "track.deep.04": "What would you tell the version of you from when we met?",
  "coffin.win.01": "{name} rises from the grave. Show-off.",
  "coffin.win.02": "{name} wins. Chai's on the loser.",
  "coffin.win.03": "{name} wins. Loser buys the coffee.",
  "coffin.draw.01": "The graveyard is full. Everyone rests.",
  "coffin.taunt.01": "Bold column choice.",
  "coffin.taunt.02": "The ghosts are watching.",
  "coffin.taunt.03": "Arre, think before you drop.",
  "coffin.taunt.04": "Interesting strategy. Wrong, but interesting.",
  "coffin.bot.01": "Kavya yawns and drops a ghost.",
  "coffin.bot.02": "Kavya blocked you. Kavya is not that sleepy.",
  "coffin.share.01": "I just beat {name} at Coffin Drop 🎃 rematch? {link}",
  "tot.door.01": "Door 1: a porch with one suspicious candy bowl.",
  "tot.door.02": "Door 2: Sharma ji's house. He's watching.",
  "tot.door.03": "Door 2: the house that gives full-size bars.",
  "tot.door.04": "Door 3: the lights are on but nobody's home.",
  "tot.door.05": "Door 4: a pumpkin with too many teeth.",
  "tot.door.06": "Door 5: the last house. Make it count.",
  "tot.react.01": "You were tricked. Classic.",
  "tot.react.02": "Two treats. Wholesome. Suspicious.",
  "tot.react.03": "Both tricked. Bas, this friendship is chaos.",
  "tot.react.04": "Both tricked. Iconic, honestly.",
  "tot.share.01": "We played Trick or Treat — trust meter {n}% {emoji}. Rematch? {link}",
  "tot.share.02": "Trust meter {n}%. Bhai, we need to talk. {link}",
};
/** Spec rows that contain a banned word ("death", "dead") and were reworded. */
const REWORDED = ["rw.spec.04", "coffin.rematch.01"];

const groupCount = (file: (typeof DECK_FILES)[number], group: string) => DECKS[file].filter((x) => x.group === group).length;
const eligible = (items: readonly DeckItem[], loc: "in" | "us") => items.filter((x) => x.locale === "both" || x.locale === loc).length;

describe("deck schema and ids", () => {
  it("every deck parses with the DeckItem schema", () => {
    for (const f of DECK_FILES) expect(DeckSchema.safeParse(DECKS[f]).success).toBe(true);
  });
  it("ids are unique across all decks and prefixed by their file", () => {
    expect(new Set(ALL.map((x) => x.id)).size).toBe(ALL.length);
    const prefix: Record<string, string> = { swls: "swls.", rw: "rw.", coffin: "coffin.", tot: "tot.", tracking: "track.", "bot-kavya": "kavya." };
    for (const f of DECK_FILES) for (const it of DECKS[f]) expect(it.id.startsWith(prefix[f] ?? "?"), it.id).toBe(true);
    const game: Record<string, string> = { swls: "since_we_last_spoke", rw: "remember_when", coffin: "coffin_drop", tot: "trick_or_treat", tracking: "tracking" };
    for (const f of DECK_FILES) if (f !== "bot-kavya") for (const it of DECKS[f]) expect(it.game).toBe(game[f]);
  });
});

describe("deck counts (§9.3–§9.7)", () => {
  it("SWLS has 48 starters, 6 themes × 8", () => {
    expect(DECKS.swls).toHaveLength(48);
    for (const g of ["places", "work", "skills", "people", "pets", "firsts"]) expect(groupCount("swls", g)).toBe(8);
  });
  it("Remember When has 60 prompts, 4 tiers × 15, Tender opt-in only", () => {
    expect(DECKS.rw).toHaveLength(60);
    for (const g of ["warm", "spec", "chaos", "tender"]) expect(groupCount("rw", g)).toBe(15);
    for (const it of DECKS.rw) expect(it.optIn === true).toBe(it.group === "tender");
  });
  it("Tracking has 24 frame questions, 8 light / 8 catch-up / 8 deeper (opt-in)", () => {
    expect(DECKS.tracking).toHaveLength(24);
    for (const g of ["light", "catch", "deep"]) expect(groupCount("tracking", g)).toBe(8);
    for (const it of DECKS.tracking) expect(it.optIn === true).toBe(it.group === "deep");
  });
  it("Coffin Drop and Trick or Treat carry every group the game uses", () => {
    for (const g of ["win", "draw", "taunt", "rematch", "bot", "share", "full", "forfeit"]) expect(groupCount("coffin", g)).toBeGreaterThan(0);
    for (const t of ["sleepy", "block", "win", "think"]) expect(DECKS.coffin.some((x) => x.group === "bot" && x.tags?.includes(t))).toBe(true);
    for (const g of ["door", "betrayal", "mutual_treat", "mutual_trick", "share", "verdict"]) expect(groupCount("tot", g)).toBeGreaterThan(0);
    expect(DECKS.tot.filter((x) => x.group === "verdict").map((x) => x.text.en)).toEqual([
      "Partners in candy 🍬",
      "Mostly trustworthy… mostly",
      "Frenemies 🎃",
      "Never trust a ghost 👻",
    ]);
  });
  it("Kavya has 12 SWLS sets with exactly one fib each, off answers and reactions", () => {
    const groups = new Map<string, DeckItem[]>();
    for (const it of DECKS["bot-kavya"].filter((x) => x.group.startsWith("set."))) groups.set(it.group, [...(groups.get(it.group) ?? []), it]);
    expect(groups.size).toBe(12);
    for (const items of groups.values()) {
      expect(items).toHaveLength(3);
      expect(items.filter((x) => x.tags?.includes("fib"))).toHaveLength(1);
      for (const lang of ["en", "hinglish", "hi"] as const) {
        expect(WritePayload.safeParse({ statements: items.map((x) => textFor(x, lang)), fib: 0 }).success).toBe(true);
      }
    }
    expect(kavyaSwlsSets()).toHaveLength(12);
    expect(DECKS["bot-kavya"].filter((x) => x.group === "off_answer").length).toBeGreaterThanOrEqual(24);
    for (const it of DECKS["bot-kavya"].filter((x) => x.group === "off_answer")) {
      for (const t of it.tags ?? []) if (t.startsWith("prompt:")) expect(deckItem(t.slice(7)), t).toBeDefined();
    }
    for (const g of ["react_swls", "react_rw", "react_tot", "react_track"]) expect(groupCount("bot-kavya", g)).toBeGreaterThanOrEqual(4);
  });
});

describe("copy lint (§17.11, guard G2)", () => {
  it("every text is ≤ 90 chars and has English + Hinglish (Latin script)", () => {
    for (const it of ALL) {
      for (const v of variants(it)) expect(v.length, `${it.id}: ${v}`).toBeLessThanOrEqual(DECK_TEXT_MAX);
      expect(it.text.hinglish, it.id).toBeDefined();
      expect(DEVANAGARI.test(it.text.hinglish ?? ""), it.id).toBe(false);
      expect(DEVANAGARI.test(it.text.en), it.id).toBe(false);
      if (it.text.hi) expect(DEVANAGARI.test(it.text.hi), it.id).toBe(true);
    }
  });
  it("has Hindi on every item (needs native review)", () => {
    expect(ALL.filter((x) => !x.text.hi).map((x) => x.id)).toEqual([]);
  });
  it("uses no banned words or phrases in any language", () => {
    for (const it of ALL) for (const v of variants(it)) for (const re of BANNED) expect(re.test(v), `${it.id} matches ${re}: ${v}`).toBe(false);
  });
  it("contains no phone numbers, emails or links", () => {
    for (const it of ALL) for (const v of variants(it)) expect(containsPii(v), `${it.id}: ${v}`).toBe(false);
  });
  it("keeps placeholders identical across languages", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    for (const it of ALL) for (const v of variants(it)) expect(ph(v), it.id).toBe(ph(it.text.en));
  });
  it("includes the spec's sample rows", () => {
    for (const [id, en] of Object.entries(SPEC_SAMPLES)) expect(deckItem(id)?.text.en, id).toBe(en);
    for (const id of REWORDED) expect(deckItem(id), id).toBeDefined();
  });
});

describe("locale selection (§9.2)", () => {
  it("in → in + both, us → us + both, mixed → all; opt-in items only on request", () => {
    expect(deckFor("remember_when", "in").every((x) => x.locale !== "us" && !x.optIn)).toBe(true);
    expect(deckFor("remember_when", "us").every((x) => x.locale !== "in")).toBe(true);
    expect(deckFor("remember_when", "mixed", { includeOptIn: true })).toHaveLength(60);
    expect(deckFor("remember_when", "mixed", { group: "tender" })).toHaveLength(0);
    expect(deckFor("remember_when", "mixed", { group: "tender", includeOptIn: true })).toHaveLength(15);
  });
  it("every locale has enough items for each game's selection", () => {
    for (const loc of ["in", "us"] as const) {
      for (const g of ["places", "work", "skills", "people", "pets", "firsts"]) expect(eligible(DECKS.swls.filter((x) => x.group === g), loc)).toBeGreaterThanOrEqual(4);
      expect(eligible(DECKS.rw.filter((x) => x.group === "warm" || x.group === "spec"), loc)).toBeGreaterThanOrEqual(6);
      for (const g of ["chaos", "tender"]) expect(eligible(DECKS.rw.filter((x) => x.group === g), loc)).toBeGreaterThanOrEqual(3);
      for (const g of ["light", "catch", "deep"]) expect(eligible(DECKS.tracking.filter((x) => x.group === g), loc)).toBeGreaterThanOrEqual(4);
      for (const n of [1, 2, 3, 4, 5]) expect(eligible(DECKS.tot.filter((x) => x.tags?.includes(`door:${n}`)), loc), `door ${n}`).toBeGreaterThan(0);
      for (const g of ["win", "draw", "taunt", "rematch", "share"]) expect(eligible(DECKS.coffin.filter((x) => x.group === g), loc)).toBeGreaterThan(0);
      expect(kavyaSwlsSets(loc as DeckChoice).length).toBeGreaterThanOrEqual(3);
    }
  });
  it("falls back to English and fills placeholders", () => {
    const it0 = { ...(deckItem("coffin.win.01") as DeckItem), text: { en: "{name} wins" } };
    expect(textFor(it0, "hi")).toBe("{name} wins");
    expect(fillTemplate("I just beat {name} {link} {x}", { name: "Meera", link: "/g/abc" })).toBe("I just beat Meera /g/abc {x}");
  });
});
