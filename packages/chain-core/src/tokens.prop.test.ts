// Validates: FR-LINK-001, P-LINK-c
// Link tokens carry 128 random bits (seeds) or ≥ 128 MAC bits (derived), are 22 base64url chars, and
// are stored only as their SHA-256.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LinkToken } from "@sd/contracts";
import {
  LINK_KINDS,
  base64url,
  base64urlDecode,
  bytesToHex,
  deriveLinkToken,
  hashToken,
  randomLinkToken,
  timingSafeEqual,
} from "./tokens";

const secretArb = fc.string({ minLength: 32, maxLength: 64 });
const kindArb = fc.constantFrom(...LINK_KINDS);

describe("link tokens (P-LINK-c)", () => {
  it("derived tokens: 22 chars, deterministic per input, distinct per input, hash is 32 bytes", async () => {
    await fc.assert(
      fc.asyncProperty(
        secretArb,
        kindArb,
        fc.uuid(),
        fc.uuid(),
        fc.uuid(),
        async (secret, kind, creator, ref1, ref2) => {
          fc.pre(ref1 !== ref2);
          const t1 = await deriveLinkToken(secret, kind, creator, ref1);
          expect(LinkToken.safeParse(t1).success).toBe(true);
          expect(await deriveLinkToken(secret, kind, creator, ref1)).toBe(t1); // idempotent replay
          expect(await deriveLinkToken(secret, kind, creator, ref2)).not.toBe(t1);
          const h = await hashToken(t1);
          expect(h.byteLength).toBe(32);
          expect(bytesToHex(h)).not.toContain(t1);
          expect(timingSafeEqual(h, await hashToken(t1))).toBe(true);
          expect(
            timingSafeEqual(h, await hashToken(await deriveLinkToken(secret, kind, creator, ref2))),
          ).toBe(false);
        },
      ),
    );
  });

  it("random tokens: exactly 16 bytes (128 bits), canonical base64url, unbiased bits, no repeats", () => {
    const n = 2000;
    const ones = new Array<number>(128).fill(0);
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      const t = randomLinkToken();
      expect(LinkToken.safeParse(t).success).toBe(true);
      const bytes = base64urlDecode(t);
      expect(bytes.byteLength).toBe(16);
      expect(base64url(bytes)).toBe(t);
      seen.add(t);
      bytes.forEach((b, j) => {
        for (let k = 0; k < 8; k++) if ((b >> k) & 1) ones[j * 8 + k]!++;
      });
    }
    expect(seen.size).toBe(n);
    // Each bit is set about half the time: ±6.3 standard deviations around n/2.
    for (const c of ones) expect(Math.abs(c - n / 2)).toBeLessThan(6.3 * Math.sqrt(n / 4));
  });

  it("base64url round-trips any bytes", () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 64 }), (bytes) => {
        const text = base64url(bytes);
        expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
        expect([...base64urlDecode(text)]).toEqual([...bytes]);
      }),
    );
  });
});
