// Validates: FR-AI-004, FR-AI-005, FR-AI-006, FR-AI-009, FR-AI-010, P-AI-a, P-AI-b
// The deterministic validator's rules, one by one, and assembly on the §18.4 AI-output fixtures.
import { describe, expect, it } from "vitest";
import {
  DEMO_MEMORY,
  assembleOpeners,
  cachedDemoOpeners,
  devanagariRatio,
  mockOpeners,
  similarity,
  toneOrder,
  validateOpener,
} from "../src/opener-validator";
import type { OpenerContext, OpenerTriple } from "../src/opener-validator";

const EN: OpenerContext = { lang: "en" };
const ok = "Was just thinking about our hostel days and smiled. How have you been lately?";

function expectAllValid(openers: OpenerTriple, ctx: Omit<OpenerContext, "kept">) {
  const kept: string[] = [];
  for (const o of openers) {
    expect(validateOpener(o.text, { ...ctx, lang: o.language, kept }), o.text).toEqual({
      ok: true,
    });
    kept.push(o.text);
  }
  expect(openers.map((o) => o.id)).toEqual(["o1", "o2", "o3"]);
}

describe("validateOpener", () => {
  it("accepts a good opener", () => {
    expect(validateOpener(ok, EN)).toEqual({ ok: true });
    expect(validateOpener("Hey {friend}! " + ok, EN)).toEqual({ ok: true });
  });

  it("enforces 40–280 characters, 230 with a candle link", () => {
    expect(validateOpener("Hey, how are you?", EN)).toEqual({ ok: false, reason: "too_short" });
    const long = "Hey there, how have you been? ".repeat(10).trim(); // > 280
    expect(validateOpener(long, EN)).toEqual({ ok: false, reason: "too_long" });
    const t240 = ("So good to think of you. ".repeat(10) + "How are you?").slice(0, 240);
    expect(t240.length).toBe(240);
    expect(validateOpener(t240, EN).ok).toBe(true);
    expect(validateOpener(t240, { ...EN, includeCandleLink: true })).toEqual({
      ok: false,
      reason: "too_long",
    });
  });

  it("allows {friend} at most once and no other placeholders", () => {
    expect(validateOpener("Hey {friend}, {friend}! It's been forever. How are you?", EN)).toEqual({
      ok: false,
      reason: "friend_repeated",
    });
    expect(validateOpener("Hey {name}! It's been forever, how have you been doing?", EN)).toEqual({
      ok: false,
      reason: "stray_placeholder",
    });
  });

  it("drops banned phrases", () => {
    expect(validateOpener("Text me back or the curse will get you, it has been ages!", EN)).toEqual(
      {
        ok: false,
        reason: "banned_phrase",
      },
    );
    expect(validateOpener("Why haven't you texted me? It has been such a long time.", EN)).toEqual({
      ok: false,
      reason: "banned_phrase",
    });
  });

  it("drops digits that weren't in the memory hint", () => {
    const text = "Still can't believe the 2012 farewell was that long ago. How are you doing?";
    expect(validateOpener(text, EN)).toEqual({ ok: false, reason: "new_digits" });
    expect(validateOpener(text, { ...EN, memory: "the 2012 farewell" })).toEqual({ ok: true });
    expect(validateOpener(text, { ...EN, memory: "the २०१२ farewell" })).toEqual({ ok: true });
  });

  it("drops URLs, emails, @handles and phone numbers", () => {
    for (const s of [
      "Saw this and thought of you: https://example.com/x — how are you doing?",
      "Found your old blog at example.in today, how have you been these days?",
      "Mail me at riya.k@example.com sometime, it has been way too long!",
      "Follow me @moth_light, it has been way too long since we talked, right?",
    ]) {
      expect(validateOpener(s, EN), s).toEqual({ ok: false, reason: "contact_or_link" });
    }
    const phone = "Call me on 98765 43210 sometime, it has been way too long!";
    expect(validateOpener(phone, { ...EN, memory: "98765 43210" })).toEqual({
      ok: false,
      reason: "contact_or_link",
    });
  });

  it("checks the script", () => {
    const hiText = "बहुत दिन हो गए बात किए, आज आपकी याद आई। कैसे हैं आप?";
    expect(validateOpener(hiText, { lang: "hi" })).toEqual({ ok: true });
    expect(validateOpener(hiText, { lang: "hinglish" })).toEqual({
      ok: false,
      reason: "wrong_script",
    });
    expect(validateOpener(hiText, EN)).toEqual({ ok: false, reason: "wrong_script" });
    expect(validateOpener(ok, { lang: "hi" })).toEqual({ ok: false, reason: "wrong_script" });
    expect(devanagariRatio("नमस्ते {friend}! कैसे हो?")).toBe(1);
    const mixed = "Hey yaar, bahut time ho gaya! आज याद आई. Kaisa hai sab, kya chal raha hai?";
    expect(devanagariRatio(mixed)).toBeLessThan(0.6);
    expect(validateOpener(mixed, { lang: "hi" })).toEqual({ ok: false, reason: "wrong_script" });
  });

  it("drops near-duplicates of a kept opener", () => {
    const a = "Was just thinking about the old days and smiled. What are you up to these days?";
    const b = "Was just thinking about the old days and smiled! What are you up to nowadays?";
    expect(similarity(a, b)).toBeGreaterThan(0.8);
    expect(validateOpener(b, { ...EN, kept: [a] })).toEqual({
      ok: false,
      reason: "near_duplicate",
    });
    expect(validateOpener(ok, { ...EN, kept: [a] })).toEqual({ ok: true });
  });
});

describe("assembleOpeners on the §18.4 AI-output fixtures", () => {
  const req = {
    lang: "en" as const,
    vibe: "funny" as const,
    memory: "hostel days",
    includeCandleLink: false,
  };
  const good = {
    openers: [
      {
        text: "Okay, I've officially been the worst at keeping in touch 😅 How's life treating you?",
        tone: "funny",
        language: "en",
      },
      {
        text: "Hey {friend}, you popped into my head today and I had to say hi. How are you doing?",
        tone: "warm",
        language: "en",
      },
      {
        text: "Still smile about our hostel days whenever they come up. What are you up to these days?",
        tone: "nostalgic",
        language: "en",
      },
    ],
  };

  it("valid output: all kept and labelled ai", () => {
    const r = assembleOpeners({ modelOutput: good, req, mode: "live", seed: 1 });
    expect(r.aiKept).toBe(3);
    expect(r.openers.map((o) => o.source)).toEqual(["ai", "ai", "ai"]);
    expect(r.openers.map((o) => o.tone)).toEqual(["funny", "warm", "nostalgic"]);
    expectAllValid(r.openers, req);
  });

  it("raw JSON text is parsed; malformed JSON falls back to templates", () => {
    expect(
      assembleOpeners({ modelOutput: JSON.stringify(good), req, mode: "live", seed: 1 }).aiKept,
    ).toBe(3);
    const r = assembleOpeners({
      modelOutput: '{"openers": [ {"text": "Hey',
      req,
      mode: "live",
      seed: 1,
    });
    expect(r.aiKept).toBe(0);
    expect(r.dropped).toEqual(["malformed"]);
    expect(r.openers.map((o) => o.source)).toEqual(["template", "template", "template"]);
    expect(r.openers.map((o) => o.tone)).toEqual(toneOrder("funny"));
    expectAllValid(r.openers, req);
  });

  it("refusal / timeout (null) gives 3 templates, nothing marked malformed", () => {
    const r = assembleOpeners({ modelOutput: null, req, mode: "live", seed: 7 });
    expect(r.aiKept).toBe(0);
    expect(r.dropped).toEqual([]);
    expectAllValid(r.openers, req);
  });

  it("missing placeholder is fine; over-length and banned openers are replaced by templates", () => {
    const long = `${"It has been such a long time and I keep meaning to write to you properly. ".repeat(4).slice(0, 249)}?`;
    expect(long.length).toBe(250);
    const out = {
      openers: [
        good.openers[0], // no {friend}: allowed
        { text: long, tone: "warm", language: "en" },
        {
          text: "Reply or the curse gets you 👻 It has been way too long, seriously.",
          tone: "nostalgic",
          language: "en",
        },
      ],
    };
    const withLink = { ...req, includeCandleLink: true };
    const r = assembleOpeners({ modelOutput: out, req: withLink, mode: "live", seed: 3 });
    expect(r.openers.map((o) => o.source)).toEqual(["ai", "template", "template"]);
    expect(r.openers.map((o) => o.tone)).toEqual(["funny", "warm", "nostalgic"]);
    expect(r.aiKept).toBe(1);
    expect(r.dropped).toEqual(["too_long", "banned_phrase"]);
    expectAllValid(r.openers, withLink);
  });

  it("an opener over 280 characters fails the output schema, so all three come from templates", () => {
    const out = {
      openers: [
        good.openers[0],
        { text: "x".repeat(281), tone: "warm", language: "en" },
        good.openers[2],
      ],
    };
    const r = assembleOpeners({ modelOutput: out, req, mode: "live", seed: 3 });
    expect(r.dropped).toEqual(["malformed"]);
    expect(r.openers.every((o) => o.source === "template")).toBe(true);
    expectAllValid(r.openers, req);
  });

  it("fills a dropped slot with the same tone where possible", () => {
    const out = {
      openers: [good.openers[0], good.openers[1], { ...good.openers[2], language: "hinglish" }],
    };
    const r = assembleOpeners({ modelOutput: out, req, mode: "live", seed: 5 });
    expect(r.dropped).toEqual(["wrong_language"]);
    expect(r.openers[2]).toMatchObject({ source: "template", tone: "nostalgic", language: "en" });
  });

  it("template and mock modes ignore the model output", () => {
    const t = assembleOpeners({ modelOutput: good, req, mode: "template", seed: 2 });
    expect(t.openers.every((o) => o.source === "template")).toBe(true);
    const m = assembleOpeners({
      modelOutput: good,
      req: { ...req, lang: "hi" },
      mode: "mock",
      seed: 2,
    });
    expect(m.openers).toEqual(mockOpeners("hi"));
  });

  it("is deterministic for a seed", () => {
    const a = assembleOpeners({ modelOutput: null, req, mode: "live", seed: 42 });
    const b = assembleOpeners({ modelOutput: null, req, mode: "live", seed: 42 });
    expect(a).toEqual(b);
  });
});

describe("fixed openers", () => {
  it("mock openers are 3 per language, labelled mock, and valid (with a candle link too)", () => {
    for (const lang of ["en", "hinglish", "hi"] as const) {
      const m = mockOpeners(lang);
      expect(m.every((o) => o.source === "mock" && o.language === lang)).toBe(true);
      expectAllValid(m, { lang, includeCandleLink: true });
    }
  });

  it("cached demo openers are labelled cached and valid for the demo memory", () => {
    const c = cachedDemoOpeners();
    expect(c.every((o) => o.source === "cached")).toBe(true);
    expectAllValid(c, { lang: "en", memory: DEMO_MEMORY });
  });
});
