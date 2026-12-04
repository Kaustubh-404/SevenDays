// Validates: FR-AI-002, FR-AI-008, FR-PRIV-008, P-PRIV-b
// §14.3 redaction and restore on the §18.4 fixtures, and the exact "What leaves your phone" payload.
import { DraftRequest, containsPii } from "@sd/contracts";
import { afterEach, describe, expect, it } from "vitest";
import {
  CANARY,
  MEMORY_FIXTURES,
  NAME_FIXTURES,
  buildDraftPayload,
  clearSecrets,
  draftPayloadPreview,
  firstNameOf,
  guardRequest,
  redactMemory,
  registerSecret,
  restoreOpener,
} from "../src/index";

afterEach(() => clearSecrets());
const NODE = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

describe("redactMemory", () => {
  it("replaces name tokens in any script and case with {friend}", () => {
    expect(redactMemory({ name: "Riya", memory: "the Riya and I midnight Maggi runs" })).toBe(
      "the {friend} and I midnight Maggi runs",
    );
    expect(redactMemory({ name: "Riya", memory: "RIYA's terrible playlist" })).toBe(
      "{friend}'s terrible playlist",
    );
    expect(redactMemory({ name: "आरव", memory: "आरव के साथ बारिश में भीगना" })).toBe(
      "{friend} के साथ बारिश में भीगना",
    );
    expect(redactMemory({ name: "கார்த்திக்", memory: "கார்த்திக் and the cricket bat" })).toBe(
      "{friend} and the cricket bat",
    );
    expect(redactMemory({ name: "سارا", memory: "سارا taught me chess" })).toBe(
      "{friend} taught me chess",
    );
    expect(redactMemory({ name: NAME_FIXTURES.emoji, memory: "Meera 🌸 and the terrace" })).toBe(
      "{friend} 🌸 and the terrace",
    );
  });

  it("collapses adjacent placeholders for multi-word names", () => {
    expect(redactMemory({ name: "Kabir Anand", memory: "Kabir Anand and the 2012 farewell" })).toBe(
      "{friend} and the 2012 farewell",
    );
    expect(redactMemory({ name: "Kabir Anand", memory: "Anand, Kabir-Anand and me" })).toBe(
      "{friend}, {friend} and me",
    );
  });

  it("never rewrites an existing placeholder (a ghost called Friend)", () => {
    expect(redactMemory({ name: "Friend", memory: "Friend and my {friend} hoodie" })).toBe(
      "{friend} and my {friend} hoodie",
    );
    const once = redactMemory({ name: "Friend Riya", memory: "FRIEND Riya, friend" });
    expect(once).toBe("{friend}, {friend}");
    expect(redactMemory({ name: "Friend Riya", memory: once })).toBe(once);
  });

  it("does not touch other words that merely contain the name", () => {
    expect(redactMemory({ name: "Riya", memory: "Riyaz and Priya at Riya's" })).toBe(
      "Riyaz and Priya at {friend}'s",
    );
  });

  it("strips phone-like runs, emails and URLs", () => {
    expect(redactMemory({ name: "Riya", memory: "call me on 98765 43210 lol" })).toBe(
      "call me on lol",
    );
    expect(redactMemory({ name: "Riya", memory: "my old number was +1 (415) 555-0134" })).toBe(
      "my old number was",
    );
    expect(redactMemory({ name: "Riya", memory: "send it to riya.k@example.com" })).toBe(
      "send it to",
    );
    expect(redactMemory({ name: "Riya", memory: "our blog at www.example.com/old-days ok" })).toBe(
      "our blog at ok",
    );
    expect(redactMemory({ name: "Riya", memory: "the 2012 batch" })).toBe("the 2012 batch");
    expect(redactMemory({ name: "Riya", phone: "+91 98765 43210", memory: "ends in 43210" })).toBe(
      "ends in",
    );
  });

  it("handles the canary and every fixture without leaving PII", () => {
    const r = redactMemory({ name: CANARY.name, phone: CANARY.phone, memory: CANARY.memory });
    expect(r).not.toMatch(/canary|ghostname|99999|12345/i);
    expect(containsPii(r)).toBe(false);
    for (const m of MEMORY_FIXTURES) {
      for (const n of Object.values(NAME_FIXTURES)) {
        const out = redactMemory({ name: n, memory: m });
        expect(containsPii(out), `${n} | ${m}`).toBe(false);
        expect(out.length).toBeLessThanOrEqual(160);
      }
    }
  });

  it("trims to 160 characters at a word boundary", () => {
    const memory = "we used to sit on the hostel terrace ".repeat(8);
    const out = redactMemory({ name: "Riya", memory });
    expect(out.length).toBeLessThanOrEqual(160);
    expect(memory.startsWith(out)).toBe(true);
    expect(memory[out.length]).toBe(" ");
    const noSpaces = "x".repeat(170);
    expect(redactMemory({ name: "Riya", memory: noSpaces })).toHaveLength(160);
  });
});

describe("restore", () => {
  it("puts the first name back only where {friend} was", () => {
    expect(firstNameOf("  Meera 🌸 ")).toBe("Meera");
    expect(firstNameOf(CANARY.name)).toBe("Zq");
    expect(restoreOpener("Hey {friend}! Long time.", "Riya")).toBe("Hey Riya! Long time.");
    expect(restoreOpener("Long time, how are you?", "Riya")).toBe("Long time, how are you?");
    expect(restoreOpener("{friend}", "$&$1")).toBe("$&$1");
  });
});

describe("buildDraftPayload", () => {
  it("builds the exact §14.2 request, in order, with the memory redacted", () => {
    const req = buildDraftPayload({
      nodeId: NODE,
      lang: "hinglish",
      vibe: "nostalgic",
      howWeKnew: "school",
      gap: "10y+",
      ghost: { name: "Riya", phone: "98765 43210" },
      memory: "Riya and the back bench, 98765 43210",
    });
    expect(Object.keys(req)).toEqual([
      "nodeId",
      "lang",
      "vibe",
      "howWeKnew",
      "gap",
      "memory",
      "includeCandleLink",
    ]);
    expect(req.memory).toBe("{friend} and the back bench,");
    expect(DraftRequest.safeParse(req).success).toBe(true);
    expect(draftPayloadPreview(req)).toBe(JSON.stringify(req, null, 2));
    expect(draftPayloadPreview(req)).not.toMatch(/riya|98765/i);
  });

  it("omits an empty memory and passes the chokepoint with the ghost registered", () => {
    registerSecret("name", CANARY.name);
    registerSecret("phone", CANARY.phone);
    registerSecret("memory", CANARY.memory);
    registerSecret("label", CANARY.label);
    const empty = buildDraftPayload({
      nodeId: NODE,
      lang: "en",
      vibe: "warm",
      howWeKnew: "hostel",
      gap: "3-10y",
      ghost: { name: CANARY.name },
      memory: "98765 43210",
      includeCandleLink: true,
    });
    expect("memory" in empty).toBe(false);
    expect(empty.includeCandleLink).toBe(true);
    const full = buildDraftPayload({
      nodeId: NODE,
      lang: "en",
      vibe: "warm",
      howWeKnew: "hostel",
      gap: "3-10y",
      ghost: { name: CANARY.name, phone: CANARY.phone },
      memory: `${CANARY.memory} with Zq Canary Passlabel`,
      alsoRedact: [CANARY.label],
    });
    expect(guardRequest({ method: "POST", url: "/api/draft", body: full }).ok).toBe(true);
  });
});
