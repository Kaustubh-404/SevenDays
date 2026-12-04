// Validates: FR-LINK-001, P-LINK-c
import { describe, expect, it } from "vitest";
import { LinkToken } from "@sd/contracts";
import {
  base64url,
  base64urlDecode,
  bytesToHex,
  deriveLinkToken,
  hashToken,
  randomLinkToken,
  timingSafeEqual,
} from "./tokens";

const SECRET = "fictional-test-secret-0123456789abcdef";
const PLAYER = "11111111-1111-4111-8111-111111111111";
const REF = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("link tokens (§13.1.7)", () => {
  it("derives the HMAC vector (checked against an independent implementation)", async () => {
    const token = await deriveLinkToken(SECRET, "t", PLAYER, REF);
    expect(token).toBe("DxLaj2aOnPSppa6ySOU_Zb");
    expect(LinkToken.safeParse(token).success).toBe(true);
    expect(bytesToHex(await hashToken(token))).toBe(
      "44f5ce6f6c04c7e7f9326161b9a1a88717b43bc9c91329d1c1285b3baaaa4ab5",
    );
  });

  it("is idempotent per ref and separated by kind", async () => {
    expect(await deriveLinkToken(SECRET, "t", PLAYER, REF)).toBe(
      await deriveLinkToken(SECRET, "t", PLAYER, REF),
    );
    expect(await deriveLinkToken(SECRET, "r", PLAYER, REF)).not.toBe(
      await deriveLinkToken(SECRET, "t", PLAYER, REF),
    );
  });

  it("refuses a short secret", async () => {
    await expect(deriveLinkToken("short", "t", PLAYER, REF)).rejects.toThrow(/32 bytes/);
  });

  it("sha256 matches the standard vector", async () => {
    expect(bytesToHex(await hashToken("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("random tokens are 22 chars encoding exactly 16 bytes", () => {
    const t = randomLinkToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(base64urlDecode(t)).toHaveLength(16);
    expect(base64url(base64urlDecode(t))).toBe(t);
  });

  it("timing-safe equality", () => {
    expect(timingSafeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3))).toBe(true);
    expect(timingSafeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 4))).toBe(false);
    expect(timingSafeEqual(Uint8Array.of(1, 2), Uint8Array.of(1, 2, 3))).toBe(false);
  });
});
