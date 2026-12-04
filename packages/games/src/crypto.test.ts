// Validates: FR-ENGINE-003, FR-ENGINE-007, P-ENGINE-e
import { CipherEnvelope } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  CIPHERTEXT_MAX_CHARS,
  aadString,
  decryptAs,
  decryptPayload,
  encryptPayload,
  fromBase64Url,
  generateRoomKey,
  importRoomKey,
  toBase64Url,
} from "./crypto";
import { WritePayload } from "./sinceWeLastSpoke";

const aad = { roomId: "6f1c1d2e-1111-4222-8333-944455556666", round: 1, phase: "write" as const, seat: 0 as const };
const payload = { statements: ["I learned to surf in Goa", "I adopted a one-eyed cat", "I was on a reality show"], fib: 2 };

describe("room keys and base64url", () => {
  it("generates 256-bit keys as 43-char base64url", async () => {
    const k = generateRoomKey();
    expect(k).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(fromBase64Url(k)).toHaveLength(32);
    expect(generateRoomKey()).not.toBe(k);
    await expect(importRoomKey(k)).resolves.toBeDefined();
    await expect(importRoomKey(toBase64Url(new Uint8Array(16)))).rejects.toThrow();
  });
  it("round-trips bytes through base64url", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(Array.from(fromBase64Url(toBase64Url(bytes)))).toEqual(Array.from(bytes));
    expect(() => fromBase64Url("not base64!")).toThrow();
  });
  it("binds roomId|round|phase|seat", () => {
    expect(aadString(aad)).toBe("6f1c1d2e-1111-4222-8333-944455556666|1|write|0");
  });
});

describe("envelopes", () => {
  it("encrypts to a contract-valid envelope and decrypts back", async () => {
    const key = await importRoomKey(generateRoomKey());
    const env = await encryptPayload(key, payload, aad);
    expect(CipherEnvelope.safeParse(env).success).toBe(true);
    expect(env.iv).toHaveLength(16);
    expect(JSON.stringify(env)).not.toContain("Goa");
    await expect(decryptPayload(key, env, aad)).resolves.toEqual(payload);
    await expect(decryptAs(key, env, aad, WritePayload)).resolves.toEqual(payload);
    // Fresh IV each time.
    expect((await encryptPayload(key, payload, aad)).iv).not.toBe(env.iv);
  });
  it("fails on a wrong key, altered ciphertext or a different slot", async () => {
    const key = await importRoomKey(generateRoomKey());
    const other = await importRoomKey(generateRoomKey());
    const env = await encryptPayload(key, payload, aad);
    await expect(decryptPayload(other, env, aad)).rejects.toThrow();
    const flipped = env.ct.startsWith("A") ? `B${env.ct.slice(1)}` : `A${env.ct.slice(1)}`;
    await expect(decryptPayload(key, { ...env, ct: flipped }, aad)).rejects.toThrow();
    await expect(decryptPayload(key, env, { ...aad, seat: 1 })).rejects.toThrow();
    await expect(decryptPayload(key, env, { ...aad, phase: "guess" })).rejects.toThrow();
  });
  it("refuses ciphertext over 4 KB", async () => {
    const key = await importRoomKey(generateRoomKey());
    await expect(encryptPayload(key, { blob: "x".repeat(3100) }, aad)).rejects.toThrow("payload_too_large");
    const max = await encryptPayload(key, { s: "y".repeat(2900) }, aad);
    expect(max.ct.length).toBeLessThanOrEqual(CIPHERTEXT_MAX_CHARS);
  });
});
