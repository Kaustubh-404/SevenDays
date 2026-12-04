// Link tokens (§13.1.7, FR-LINK-001): derived with HMAC-SHA256 so an idempotent replay returns the
// same URL without storing the raw token; only sha256(token) is stored. WebCrypto only, so this
// runs on Node ≥ 20, edge runtimes and browsers alike.

/** Link kinds: `/t` pass, `/r` remembered (ghost), `/g` game room, `/h` Haunt invite, `/s` summon. */
export type LinkKind = "t" | "r" | "g" | "h" | "s";
export const LINK_KINDS = ["t", "r", "g", "h", "s"] as const satisfies readonly LinkKind[];

export const LINK_TOKEN_LENGTH = 22;
/** Minimum secret length in bytes for `LINK_TOKEN_SECRET`. */
export const LINK_SECRET_MIN_BYTES = 32;

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (s === undefined) throw new Error("WebCrypto (globalThis.crypto.subtle) is not available");
  return s;
}

/** Copies into a fresh ArrayBuffer-backed view (what WebCrypto's BufferSource expects). */
function own(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  out.set(bytes);
  return out;
}

const utf8 = (s: string): Uint8Array<ArrayBuffer> => own(new TextEncoder().encode(s));

/** base64url without padding (RFC 4648 §5). */
export function base64url(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out +=
      B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]! + B64URL[(n >> 6) & 63]! + B64URL[n & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = (bytes[i] ?? 0) << 16;
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]!;
  } else if (rest === 2) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8);
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]! + B64URL[(n >> 6) & 63]!;
  }
  return out;
}

/** Decodes unpadded base64url; throws on characters outside the alphabet. */
export function base64urlDecode(text: string): Uint8Array {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64URL.indexOf(ch);
    if (v < 0) throw new TypeError("base64urlDecode: invalid character");
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
    buffer &= (1 << bits) - 1;
  }
  return Uint8Array.from(bytes);
}

/**
 * `base64url(HMAC-SHA256(secret, "<kind>|<creatorId>|<ref>"))`, first 22 characters (§13.1.7).
 * 22 base64url characters carry 132 bits of the MAC (≥ the 128 bits FR-LINK-001 requires).
 * `ref` is the request's `clientEventId` (or client ref), so a retried request gets the same link.
 */
export async function deriveLinkToken(
  secret: string | Uint8Array,
  kind: LinkKind,
  creatorId: string,
  ref: string,
): Promise<string> {
  const keyBytes = typeof secret === "string" ? utf8(secret) : own(secret);
  if (keyBytes.byteLength < LINK_SECRET_MIN_BYTES) {
    throw new Error(`LINK_TOKEN_SECRET must be at least ${LINK_SECRET_MIN_BYTES} bytes`);
  }
  if (!(LINK_KINDS as readonly string[]).includes(kind)) throw new TypeError("unknown link kind");
  const key = await subtle().importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const mac = await subtle().sign("HMAC", key, utf8(`${kind}|${creatorId}|${ref}`));
  return base64url(new Uint8Array(mac)).slice(0, LINK_TOKEN_LENGTH);
}

/** 128 random bits as a 22-character base64url token (for team-minted seeds). */
export function randomLinkToken(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return base64url(bytes);
}

/** sha256 of the token's UTF-8 bytes: the only form a token is stored in (`token_hash bytea`). */
export async function hashToken(token: string): Promise<Uint8Array> {
  return new Uint8Array(await subtle().digest("SHA-256", utf8(token)));
}

/** Lowercase hex (for `'\x…'::bytea` literals and logs of hashes, never of tokens). */
export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Constant-time comparison for equal-length inputs; different lengths return false. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** True if a string has the link-token shape (22 base64url characters). */
export const isLinkTokenShape = (s: string): boolean => /^[A-Za-z0-9_-]{22}$/.test(s);
