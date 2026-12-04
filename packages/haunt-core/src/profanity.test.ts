// Validates: FR-PROF-009, FR-WALL-004
//
// The test never spells a slur or a vulgarity out: every "should be refused" case is derived
// from the shipped lists, or from fictional terms injected through `lists`. The "should be
// allowed" cases are ordinary words and names, written plainly — they are the point.
import { describe, expect, it } from "vitest";
import {
  checkTextAllowed,
  collapseRuns,
  containsProfanity,
  leetNormalise,
  normaliseForMatch,
  profanityMatch,
} from "./profanity";
import { DEVANAGARI_TERMS, STRONG_TERMS, TOKEN_TERMS } from "./profanity-lists";
import type { ProfanityLists } from "./profanity";

const token = TOKEN_TERMS[0] ?? "";
const strong = STRONG_TERMS[0] ?? "";
const devanagari = DEVANAGARI_TERMS[0] ?? "";

const leetify = (s: string): string =>
  s.replace(/o/g, "0").replace(/i/g, "1").replace(/e/g, "3").replace(/a/g, "4").replace(/s/g, "5");

describe("normalisation (§8.2)", () => {
  it("folds leetspeak, including 7 → t and $ → s", () => {
    expect(leetNormalise("P@55W0RD")).toBe("password");
    expect(leetNormalise("1337")).toBe("ieet");
  });

  it("collapses runs of three or more, leaving doubles alone", () => {
    expect(collapseRuns("coool")).toBe("col");
    expect(collapseRuns("cool")).toBe("cool");
    expect(collapseRuns("shiitake")).toBe("shiitake");
  });

  it("builds tokens and a separator-stripped string", () => {
    const n = normaliseForMatch("Meera  J. Rao-07");
    // Digits fold too (§8.2: 0 → o, 7 → t), which is why matching is list- and token-based.
    expect(n.tokens).toEqual(["meera", "j", "rao", "ot"]);
    expect(n.squashed).toBe("meerajraoot");
    expect(n.script).toBe("meerajrao07");
  });

  it("keeps both the plain and the run-collapsed forms", () => {
    const n = normaliseForMatch("passs");
    expect(n.tokens).toEqual(["passs"]);
    expect(n.collapsed.tokens).toEqual(["pas"]);
  });
});

describe("refusals", () => {
  it("refuses a listed token on its own, in any case", () => {
    expect(token.length).toBeGreaterThanOrEqual(3);
    expect(containsProfanity(token)).toBe(true);
    expect(containsProfanity(token.toUpperCase())).toBe(true);
    expect(containsProfanity(`hello ${token} there`)).toBe(true);
  });

  it("refuses separator and leetspeak obfuscation", () => {
    expect(containsProfanity([...token].join("."))).toBe(true);
    expect(containsProfanity([...token].join(" "))).toBe(true);
    expect(containsProfanity([...token].join("_"))).toBe(true);
    expect(containsProfanity(leetify(token))).toBe(true);
  });

  it("refuses a listed token with a common suffix", () => {
    expect(containsProfanity(`${token}s`)).toBe(true);
    expect(containsProfanity(`${token}ing`)).toBe(true);
    expect(containsProfanity(`${token}head`)).toBe(true);
  });

  it("refuses a long listed term anywhere inside a word", () => {
    expect(strong.length).toBeGreaterThan(5);
    expect(containsProfanity(`xx${strong}xx`)).toBe(true);
  });

  it("refuses Hindi (Devanagari) terms", () => {
    expect(devanagari.length).toBeGreaterThan(0);
    expect(containsProfanity(devanagari)).toBe(true);
    expect(containsProfanity(`मेरा ${devanagari}`)).toBe(true);
  });

  it("returns the matched term for logs, not for players", () => {
    expect(profanityMatch(token)).toBe(token);
    expect(profanityMatch("meera")).toBeNull();
  });
});

describe("false positives: the Scunthorpe cases", () => {
  // Every one of these contains a short vulgar stem. Whole-token matching is what saves them.
  const allowed = [
    "scunthorpe",
    "classic",
    "class",
    "classics",
    "assam",
    "assassin",
    "assess",
    "assessment",
    "shiitake",
    "shitake",
    "Shital",
    "Shitij",
    "Chaudhary",
    "Chodhary",
    "Wankhede",
    "Randeep",
    "Gandhi",
    "cocktail",
    "cockpit",
    "peacock",
    "Dickens",
    "Dickson",
    "analysis",
    "analyst",
    "Massachusetts",
    "compass",
    "embassy",
    "passage",
    "Titan",
    "cumin",
    "butter",
  ];

  it.each(allowed)("allows %s", (word) => {
    expect(checkTextAllowed(word)).toBe(true);
  });

  it("allows multi-word names whose squashed form embeds a stem", () => {
    expect(checkTextAllowed("Class Icon")).toBe(true);
    expect(checkTextAllowed("Pass Assam")).toBe(true);
    expect(checkTextAllowed("Rani Shital")).toBe(true);
    expect(checkTextAllowed("Here lies my sleep schedule.")).toBe(true);
    expect(checkTextAllowed("chai aur baatein, bas")).toBe(true);
  });

  it("documents the cost: a stem glued inside a longer word is not caught", () => {
    // Whole-token matching cannot see this, and widening it would refuse "classic".
    expect(containsProfanity(`big${token}name`)).toBe(false);
  });
});

describe("injected lists", () => {
  const lists: ProfanityLists = {
    tokenTerms: ["frob", "nargle"],
    strongTerms: ["quuxbarglewock"],
    devanagariTerms: ["अअअ"],
    allowlist: ["frobnicate"],
  };

  it("matches injected token terms with the same rules", () => {
    expect(containsProfanity("frob", lists)).toBe(true);
    expect(containsProfanity("frobs", lists)).toBe(true);
    expect(containsProfanity("frober", lists)).toBe(true);
    expect(containsProfanity("f.r.o.b", lists)).toBe(true);
    expect(containsProfanity("frobnicate", lists)).toBe(false);
    expect(containsProfanity("narglebarge", lists)).toBe(false);
  });

  it("matches injected slur-style terms anywhere (the SLUR_TERMS path)", () => {
    expect(containsProfanity("myquuxbarglewockname", lists)).toBe(true);
    expect(profanityMatch("a quuxbarglewock b", lists)).toBe("quuxbarglewock");
  });

  it("matches injected Devanagari terms", () => {
    expect(containsProfanity("नमस्ते अअअ", lists)).toBe(true);
  });

  it("allows everything when the lists are empty", () => {
    const empty: ProfanityLists = {
      tokenTerms: [],
      strongTerms: [],
      devanagariTerms: [],
      allowlist: [],
    };
    expect(containsProfanity(token, empty)).toBe(false);
  });
});
