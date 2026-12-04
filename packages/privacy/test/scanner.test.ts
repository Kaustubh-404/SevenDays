// Validates: FR-PRIV-001, FR-PRIV-002, FR-PRIV-006, P-PRIV-a
// The local-name registry and the chokepoint's runtime scan, on the §18.4 fixtures.
import { afterEach, describe, expect, it } from "vitest";
import {
  CANARY,
  NAME_FIXTURES,
  PHONE_FIXTURES,
  clearSecrets,
  guardRequest,
  nameTokens,
  registerSecret,
  scanPayload,
  secretTokens,
} from "../src/index";

afterEach(() => clearSecrets());

describe("nameTokens", () => {
  it("keeps tokens of ≥ 3 letters in any script", () => {
    expect(nameTokens(NAME_FIXTURES.ascii)).toEqual(["Riya"]);
    expect(nameTokens(NAME_FIXTURES.devanagari)).toEqual(["आरव"]);
    expect(nameTokens(NAME_FIXTURES.tamil)).toEqual(["கார்த்திக்"]);
    expect(nameTokens(NAME_FIXTURES.emoji)).toEqual(["Meera"]);
    expect(nameTokens(NAME_FIXTURES.rtl)).toEqual(["سارا"]);
    expect(nameTokens(NAME_FIXTURES.long64)).toHaveLength(6);
    expect(NAME_FIXTURES.long64).toHaveLength(64);
    expect(nameTokens(CANARY.name)).toEqual(["Canary", "Ghostname"]);
    expect(nameTokens("Al B. Jo")).toEqual([]);
    expect(nameTokens(NAME_FIXTURES.phoneLikeIndia)).toEqual([]);
    expect(nameTokens(NAME_FIXTURES.emailLike)).toEqual(["riya", "example", "com"]);
  });
});

describe("scanPayload", () => {
  it("passes everything when nothing is registered", () => {
    expect(scanPayload('{"memory":"Riya"}')).toEqual({ blocked: false, hits: 0 });
  });

  it("finds name tokens case-insensitively, word-bounded, in any script", () => {
    for (const n of [
      NAME_FIXTURES.ascii,
      NAME_FIXTURES.devanagari,
      NAME_FIXTURES.tamil,
      NAME_FIXTURES.rtl,
    ]) {
      registerSecret("name", n);
    }
    expect(scanPayload('{"caption":"with RIYA at the beach"}').blocked).toBe(true);
    expect(scanPayload('{"caption":"riya\'s birthday"}').blocked).toBe(true);
    expect(scanPayload('{"caption":"riya_s"}').blocked).toBe(true);
    expect(scanPayload('{"caption":"आरव के साथ"}').blocked).toBe(true);
    expect(scanPayload('{"caption":"கார்த்திக் வந்தான்"}').blocked).toBe(true);
    expect(scanPayload('{"caption":"مع سارا"}').blocked).toBe(true);
    expect(scanPayload('{"caption":"Riyaz and Priya"}')).toEqual({ blocked: false, hits: 0 });
    expect(scanPayload('{"caption":"riya and आरव"}').hits).toBe(2);
  });

  it("sees through JSON escapes and URL encoding", () => {
    registerSecret("name", "Riya");
    expect(scanPayload(JSON.stringify({ a: "hello\nRiya" })).blocked).toBe(true);
    expect(scanPayload('{"a":"\\u0052iya"}').blocked).toBe(true);
    expect(scanPayload("/api/search?handle=%20Riya").blocked).toBe(true);
    expect(scanPayload("/api/search?q=hi+riya").blocked).toBe(true);
  });

  it("matches numbers on their last 7 digits, whatever the formatting", () => {
    registerSecret("phone", PHONE_FIXTURES.indiaSpaced);
    registerSecret("phone", PHONE_FIXTURES.us);
    for (const p of Object.values(PHONE_FIXTURES))
      expect(scanPayload(`{"x":"${p}"}`).blocked, p).toBe(true);
    expect(scanPayload('{"x":"9876543210"}').blocked).toBe(true);
    expect(scanPayload('{"x":"98765"}').blocked).toBe(false);
    expect(scanPayload('{"x":"5550134"}').blocked).toBe(true);
    expect(scanPayload('{"nodeId":"6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"}').blocked).toBe(false);
  });

  it("registers labels like names, memory contacts, and exact keys", () => {
    registerSecret("label", "Aman from gym");
    registerSecret("memory", "mail riya.k@example.com or www.example.com/old, call 98765 43210");
    registerSecret("key", "k9F2-xY7_qL3mN8pR1sT4u");
    registerSecret("key", "short");
    const tokens = secretTokens();
    expect(tokens.words).toEqual(["aman", "from", "gym"]);
    expect(tokens.digits).toEqual(["9876543210"]);
    expect(tokens.exact).toContain("riya.k@example.com");
    expect(tokens.exact).toContain("k9f2-xy7_ql3mn8pr1st4u");
    expect(tokens.exact).not.toContain("short");
    expect(scanPayload('{"x":"aman"}').blocked).toBe(true);
    expect(scanPayload('{"x":"RIYA.K@EXAMPLE.COM"}').blocked).toBe(true);
    expect(scanPayload('{"x":"k9F2-xY7_qL3mN8pR1sT4u"}').blocked).toBe(true);
  });

  it("ignores the {friend} placeholder and never returns the matched values", () => {
    registerSecret("name", "Friend Riya");
    expect(scanPayload('{"memory":"{friend} and the canteen"}')).toEqual({
      blocked: false,
      hits: 0,
    });
    const r = scanPayload('{"memory":"riya and friend"}');
    expect(Object.keys(r).sort()).toEqual(["blocked", "hits"]);
    expect(JSON.stringify(r)).not.toMatch(/riya|friend/i);
  });

  it("clears", () => {
    registerSecret("name", "Riya");
    clearSecrets();
    expect(secretTokens()).toEqual({ words: [], digits: [], exact: [] });
  });
});

describe("guardRequest", () => {
  it("blocks requests that carry a secret in the URL, headers or body", () => {
    registerSecret("name", CANARY.name);
    registerSecret("phone", CANARY.phone);
    expect(
      guardRequest({ method: "POST", url: "/api/curse/pass", body: { nodeId: "n1" } }).ok,
    ).toBe(true);
    expect(guardRequest({ method: "GET", url: "/api/search?handle=ghostname" })).toMatchObject({
      ok: false,
      code: "privacy_block",
    });
    expect(guardRequest({ method: "GET", url: "/api/x", headers: { "x-note": "Canary" } }).ok).toBe(
      false,
    );
    expect(
      guardRequest({ method: "POST", url: "/api/x", body: { a: ["+91-99999-12345"] } }).ok,
    ).toBe(false);
  });

  it("refuses fragments and unserialisable bodies", () => {
    expect(guardRequest({ method: "GET", url: "/t/abc#f=Riya" })).toMatchObject({
      ok: false,
      code: "fragment_in_url",
    });
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;
    expect(guardRequest({ method: "POST", url: "/api/x", body: cyclic as never })).toMatchObject({
      ok: false,
      code: "unserialisable",
    });
  });
});
