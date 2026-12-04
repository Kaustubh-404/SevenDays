// Validates: FR-AI-005, FR-SAFE-002
// Banned-phrase matching: case-insensitive, word-aware, Devanagari-aware; Coffin Drop flavour allowed.
import { describe, expect, it } from "vitest";
import { BANNED_COPY, BANNED_OPENER, findBanned, normaliseForMatch } from "../src/banned";

describe("findBanned", () => {
  it("is case-insensitive and word-aware", () => {
    expect(findBanned("The DEAD of night", ["dead"])).toEqual(["dead"]);
    expect(findBanned("Your deadline is Friday", ["dead"])).toEqual([]);
    expect(findBanned("undead", ["dead"])).toEqual([]);
    expect(findBanned("dead.", ["dead"])).toEqual(["dead"]);
  });

  it("matches multi-word phrases across spacing, hyphens and apostrophes", () => {
    expect(findBanned("Why  didn't you call?", ["why didn't you"])).toEqual(["why didn't you"]);
    expect(findBanned("why didnt you call", ["why didn't you"])).toEqual(["why didn't you"]);
    expect(findBanned("Why didn’t you call", ["why didn't you"])).toEqual(["why didn't you"]);
    expect(findBanned("tona-totka", ["tona totka"])).toEqual(["tona totka"]);
    expect(findBanned("long haired girl", ["long-haired girl"])).toEqual(["long-haired girl"]);
  });

  it("is Devanagari-aware (nukta, chandrabindu, word boundaries)", () => {
    expect(findBanned("बुरी नजर से बचो", ["नज़र"])).toEqual(["नज़र"]);
    expect(findBanned("बुरी नज़र से बचो", ["नजर"])).toEqual(["नजर"]);
    expect(findBanned("नज़रअंदाज़ मत करो", ["नज़र"])).toEqual([]);
    expect(findBanned("मरम्मत चल रही है", ["मर"])).toEqual([]);
    expect(findBanned("वो मर गया", ["मर गया"])).toEqual(["मर गया"]);
    expect(normaliseForMatch("कुआँ")).toBe(normaliseForMatch("कुआं"));
  });

  it("allows Coffin Drop flavour but bans a grave belonging to someone", () => {
    expect(findBanned("FOUR IN A GRAVE. YOU WIN.", BANNED_COPY)).toEqual([]);
    expect(findBanned("Riya rises from the grave", BANNED_COPY)).toEqual([]);
    expect(findBanned("The graveyard is full. Everyone rests.", BANNED_COPY)).toEqual([]);
    expect(findBanned("the grave of Riya", BANNED_COPY)).toContain("grave of");
    expect(findBanned("Riya ki kabr", BANNED_COPY)).toContain("ki kabr");
    expect(findBanned("रिया की कब्र", BANNED_COPY)).toContain("की कब्र");
  });

  it("covers the §14.6 opener list in all three languages", () => {
    for (const s of [
      "the curse will get you",
      "this chain letter",
      "Forward this to five people",
      "or else",
      "You never write",
      "Hope this finds you well",
      "bad luck",
      "Tera shraap",
      "bhoot",
      "kyun nahi kiya?",
      "please reply",
      "I know you've been avoiding me",
      "आपने कभी नहीं लिखा",
      "श्राप",
    ]) {
      expect(findBanned(s, BANNED_OPENER).length, s).toBeGreaterThan(0);
    }
    expect(findBanned("Bahut time ho gaya, bhut yaad aayi", BANNED_OPENER)).toEqual([]);
  });

  it("returns each phrase once, in list order", () => {
    expect(findBanned("dead dead died", ["died", "dead"])).toEqual(["died", "dead"]);
    expect(findBanned("", BANNED_COPY)).toEqual([]);
  });
});
