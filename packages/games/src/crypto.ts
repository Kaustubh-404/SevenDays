// End-to-end encryption for catch-up games (§9.1, FR-ENGINE-003, FR-ENGINE-007).
// WebCrypto only (globalThis.crypto): works in browsers, Node ≥ 20 and edge runtimes. No node:* imports.
import type { CipherEnvelope } from "@sd/contracts";

/** Max base64url ciphertext length per move (FR-ENGINE-007). */
export const CIPHERTEXT_MAX_CHARS = 4096;
export const ROOM_KEY_BYTES = 32;
export const IV_BYTES = 12;

export type SealPhase = "write" | "guess" | "answer" | "mark" | "deeper";
/** The slot a ciphertext belongs to. Bound into AES-GCM as additional data so it can't be replayed elsewhere. */
export type EnvelopeAad = { roomId: string; round: number; phase: SealPhase; seat: 0 | 1 };

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error("WebCrypto is not available in this runtime");
  return c.subtle;
}

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(n));
  globalThis.crypto.getRandomValues(out);
  return out;
}

// ---------- base64url ----------

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] as number);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("Not base64url");
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const utf8 = (s: string): Uint8Array<ArrayBuffer> => {
  const enc = new TextEncoder().encode(s);
  const out = new Uint8Array(new ArrayBuffer(enc.length));
  out.set(enc);
  return out;
};

/** `roomId|round|phase|seat` (§9.1). */
export function aadString(aad: EnvelopeAad): string {
  return `${aad.roomId}|${aad.round}|${aad.phase}|${aad.seat}`;
}

// ---------- keys ----------

/** A fresh 256-bit room key as base64url (43 chars). It travels only in the `#k=` fragment. */
export function generateRoomKey(): string {
  return toBase64Url(randomBytes(ROOM_KEY_BYTES));
}

export async function importRoomKey(keyB64Url: string): Promise<CryptoKey> {
  const raw = fromBase64Url(keyB64Url);
  if (raw.length !== ROOM_KEY_BYTES) throw new Error("Room key must be 32 bytes");
  return subtle().importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

// ---------- envelopes ----------

/**
 * Encrypt a plaintext object (validate it with the game's payload schema first). AES-GCM-256, random 12-byte IV,
 * AAD = `roomId|round|phase|seat`. Throws if the ciphertext would exceed 4 KB.
 */
export async function encryptPayload(key: CryptoKey, plaintext: unknown, aad: EnvelopeAad): Promise<CipherEnvelope> {
  const iv = randomBytes(IV_BYTES);
  const data = utf8(JSON.stringify(plaintext));
  const ct = new Uint8Array(
    await subtle().encrypt({ name: "AES-GCM", iv, additionalData: utf8(aadString(aad)) }, key, data),
  );
  const ctB64 = toBase64Url(ct);
  if (ctB64.length > CIPHERTEXT_MAX_CHARS) throw new Error("payload_too_large");
  return { v: 1, iv: toBase64Url(iv), ct: ctB64 };
}

/** Decrypt an envelope. Throws if the key is wrong, the data was altered, or the AAD slot differs (P-ENGINE-e). */
export async function decryptPayload(key: CryptoKey, env: CipherEnvelope, aad: EnvelopeAad): Promise<unknown> {
  if (env.v !== 1) throw new Error("Unsupported envelope version");
  const iv = fromBase64Url(env.iv);
  if (iv.length !== IV_BYTES) throw new Error("Bad IV");
  const pt = await subtle().decrypt(
    { name: "AES-GCM", iv, additionalData: utf8(aadString(aad)) },
    key,
    fromBase64Url(env.ct),
  );
  return JSON.parse(new TextDecoder().decode(pt)) as unknown;
}

/** Decrypt and validate with a schema (e.g. `WritePayload`). Throws on any failure. */
export async function decryptAs<T>(
  key: CryptoKey,
  env: CipherEnvelope,
  aad: EnvelopeAad,
  schema: { parse(x: unknown): T },
): Promise<T> {
  return schema.parse(await decryptPayload(key, env, aad));
}
