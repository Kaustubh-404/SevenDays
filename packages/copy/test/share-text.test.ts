// Validates: FR-LINK-006, FR-LINK-009, FR-TAPE-009, FR-SUMMON-006, FR-CANDLE-006, FR-G-SWLS-004
// Prefilled share texts (§13.9, CP-WA-*), the 2,000-character wa.me cap, and phone normalisation.
import { describe, expect, it } from "vitest";
import {
  WA_URL_MAX,
  fitWhatsAppUrl,
  gameTurnMessage,
  hauntMeMessage,
  normalisePhoneDigits,
  passMessage,
  reachOutParts,
  relightMessage,
  selfReminderMessage,
  smsUrl,
  summonConfirmMessage,
  summonHandoffMessage,
  summonInviteMessage,
  tellMeMoreMessage,
} from "../src/share-text";

const LINK = "https://sevendays.example/t/AbCdEfGhIjKlMnOpQrStUv#f=Riya";

describe("prefilled texts", () => {
  it("builds the §17.12 / §13.9 texts", () => {
    expect(passMessage("en", LINK)).toBe(
      `I got cursed 👻 7 days. The only cure is kindness. Your turn: ${LINK}`,
    );
    expect(passMessage("hinglish", LINK)).toBe(
      `Mujhe curse lag gaya 👻 7 din. Ilaaj sirf pyaar. Ab teri baari: ${LINK}`,
    );
    expect(gameTurnMessage("en", "L")).toBe("Your move 👻 L");
    expect(tellMeMoreMessage("en", "learned to surf in Goa")).toBe(
      "WAIT. You learned to surf in Goa?? Tell me everything.",
    );
    expect(hauntMeMessage("en", "L")).toBe("Let's not drift again. Bond with me on Seven Days 🕯 L");
    expect(summonConfirmMessage("en", { title: "Chai", date: "Sat 6 Dec", time: "7:30 pm" })).toBe(
      "Summoned: Chai, Sat 6 Dec 7:30 pm. Don't ghost 👻",
    );
    expect(summonInviteMessage("en", "Chai", "L")).toBe(
      "You've been summoned 🕯 Chai — pick a time: L",
    );
    expect(relightMessage("en")).toBe("🕯 lit a candle for you on Seven Days");
    expect(selfReminderMessage("en", "Riya")).toBe("Reminder from my cursed tape: text Riya 🕯");
    expect(
      summonHandoffMessage("en", "game_night", { title: "x", date: "Sat", time: "9 pm" }),
    ).toBe("Arcade night: Sat 9 pm. Bring your best Coffin Drop.");
    expect(reachOutParts("Hey Riya!", "en", "L")).toEqual({
      text: "Hey Riya!",
      tail: "(someone remembered you 🕯 L)",
    });
    expect(reachOutParts("Hey Riya!", "en")).toEqual({ text: "Hey Riya!", tail: "" });
  });

  it("never re-expands placeholders inside user text", () => {
    expect(tellMeMoreMessage("en", "moved to {link} city")).toBe(
      "WAIT. You moved to {link} city?? Tell me everything.",
    );
  });
});

describe("fitWhatsAppUrl", () => {
  it("keeps short messages whole and encodes # as %23", () => {
    const r = fitWhatsAppUrl("Hey {friend}", LINK);
    expect(r.shortened).toBe(false);
    expect(r.message).toBe(`Hey {friend}\n\n${LINK}`);
    expect(r.url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(r.url).toContain("%23f%3DRiya");
    expect(r.url).not.toContain("#");
  });

  it("targets a known number", () => {
    expect(fitWhatsAppUrl("hi", null, undefined, "919876543210").url).toBe(
      "https://wa.me/919876543210?text=hi",
    );
    expect(() => fitWhatsAppUrl("hi", null, undefined, "+91 98765")).toThrow(RangeError);
  });

  it("trims the opener, never the link, to stay ≤ 2,000 characters", () => {
    const opener = "बहुत दिन हो गए बात किए, आज आपकी याद आई। ".repeat(40);
    const r = fitWhatsAppUrl(opener, LINK);
    expect(r.shortened).toBe(true);
    expect(r.url.length).toBeLessThanOrEqual(WA_URL_MAX);
    expect(r.message.endsWith(`…\n\n${LINK}`)).toBe(true);
    expect(decodeURIComponent(r.url.slice(r.url.indexOf("?text=") + 6))).toBe(r.message);
    expect(opener.startsWith(r.message.slice(0, r.message.indexOf("…")))).toBe(true);
  });

  it("cuts at a word boundary when one is close", () => {
    const r = fitWhatsAppUrl("word ".repeat(1000), "L");
    expect(r.message).toMatch(/word…\n\nL$/);
  });

  it("handles lone surrogates and emoji without throwing", () => {
    const r = fitWhatsAppUrl(`a\uD800b 👩‍👩‍👧 `.repeat(300), "L");
    expect(r.url.length).toBeLessThanOrEqual(WA_URL_MAX);
    expect(r.message.endsWith("…\n\nL")).toBe(true);
  });

  it("throws only if the link alone can't fit", () => {
    expect(() => fitWhatsAppUrl("hi", "x".repeat(2100))).toThrow(RangeError);
  });

  it("builds sms: links per platform", () => {
    expect(smsUrl("hi there", "android")).toBe("sms:?&body=hi%20there");
    expect(smsUrl("hi there", "ios")).toBe("sms:&body=hi%20there");
  });
});

describe("normalisePhoneDigits", () => {
  it("returns E.164 digits without + and prefixes 91 to 10-digit numbers", () => {
    expect(normalisePhoneDigits("98765 43210")).toBe("919876543210");
    expect(normalisePhoneDigits("098765-43210")).toBe("919876543210");
    expect(normalisePhoneDigits("+91 99999 12345")).toBe("919999912345");
    expect(normalisePhoneDigits("+1 (415) 555-0134")).toBe("14155550134");
    expect(normalisePhoneDigits("0014155550134")).toBe("14155550134");
    expect(normalisePhoneDigits("919876543210")).toBe("919876543210");
    expect(normalisePhoneDigits("९८७६५ ४३२१०")).toBe("919876543210");
    expect(normalisePhoneDigits("(415) 555-0134", "1")).toBe("14155550134");
  });

  it("rejects things that can't be phone numbers", () => {
    expect(normalisePhoneDigits("")).toBeNull();
    expect(normalisePhoneDigits("call me")).toBeNull();
    expect(normalisePhoneDigits("12345")).toBeNull();
    expect(normalisePhoneDigits("+1234567890123456")).toBeNull();
  });
});
