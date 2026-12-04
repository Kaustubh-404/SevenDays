// Validates: FR-PRIV-004, FR-PRIV-002, P-PRIV-c
// P-PRIV-c: URL fragment values (#f = the sender's first name, #k = a game key) never appear in any
// server-received path, query or body. Adding a fragment never changes what a browser sends; values can't
// escape into the path or query; the chokepoint refuses fragment URLs and bodies carrying a registered key.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildShareUrl,
  clearSecrets,
  guardRequest,
  nameTokens,
  parseFragment,
  registerSecret,
  serverVisible,
  stripFragment,
} from "../src/index";

afterEach(() => clearSecrets());

const origin = fc.constantFrom(
  "https://sevendays.example",
  "https://preview-123.sevendays.example/",
  "http://localhost:3000",
);
const route = fc.constantFrom("/t/", "/r/", "/g/", "/h/", "/s/");
const base64url = fc.string({
  unit: fc.constantFrom(..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"),
  minLength: 22,
  maxLength: 43,
});
const token = fc.oneof(
  base64url,
  fc.string({ maxLength: 30 }),
  fc.constantFrom("a?f=x", "a#k=y", "../x", "%23f%3D"),
);
const f = fc.oneof(
  fc.constantFrom("Riya", "आरव", "Meera 🌸", "سارا", "a&k=b", "x#y?z=1", "%41%42"),
  fc.string({ unit: "grapheme", maxLength: 30 }),
);
const k = fc.option(base64url, { nil: undefined });

describe("P-PRIV-c: fragments stay in fragments", () => {
  it("a fragment never changes the server-visible path or query, and round-trips", () => {
    fc.assert(
      fc.property(origin, route, token, f, k, (o, r, t, fv, kv) => {
        const plain = buildShareUrl(o, `${r}${t}`);
        const link = buildShareUrl(o, `${r}${t}`, { f: fv, k: kv });
        expect(serverVisible(link)).toEqual(serverVisible(plain));
        expect(stripFragment(link)).toBe(plain);
        const parsed = parseFragment(new URL(link).hash);
        expect(parsed.f).toBe(fv === "" ? undefined : fv);
        expect(parsed.k).toBe(kv);
      }),
    );
  });

  it("lone surrogates in a name can't break the builder", () => {
    expect(() =>
      buildShareUrl("https://sevendays.example", "/t/abc", { f: "R\uD800iya" }),
    ).not.toThrow();
  });

  it("the chokepoint refuses fragment URLs and bodies that carry a fragment value", () => {
    fc.assert(
      fc.property(
        route,
        base64url,
        base64url,
        fc.constantFrom("Riya", "आरव", "Kabir Anand"),
        (r, t, key, name) => {
          clearSecrets();
          registerSecret("key", key);
          registerSecret("name", name);
          const link = buildShareUrl("https://sevendays.example", `${r}${t}`, { f: name, k: key });
          // What fetch would get if a bug passed the full share link as the target:
          expect(guardRequest({ method: "GET", url: link }).ok).toBe(false);
          // A bug copying the key or name into a body or query:
          expect(guardRequest({ method: "POST", url: "/api/rooms", body: { k: key } }).ok).toBe(
            false,
          );
          expect(
            guardRequest({ method: "GET", url: `/api/rooms?k=${encodeURIComponent(key)}` }).ok,
          ).toBe(false);
          if (nameTokens(name).length > 0) {
            expect(
              guardRequest({ method: "POST", url: "/api/ghost-link", body: { from: name } }).ok,
            ).toBe(false);
          }
          // The honest request carries the token path only.
          expect(
            guardRequest({
              method: "GET",
              url: stripFragment(link).replace("https://sevendays.example", ""),
            }).ok,
          ).toBe(true);
        },
      ),
    );
  });
});
