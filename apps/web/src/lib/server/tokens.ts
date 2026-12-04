import "server-only";
import { deriveLinkToken, hashToken, type LinkKind } from "@sd/chain-core";
import { env, siteUrl } from "./env";
import { byteaHex } from "./supabase";

/**
 * Link tokens (§13.1.7): HMAC(LINK_TOKEN_SECRET, kind|creator|ref) truncated to 128 bits, so an idempotent replay
 * re-derives the same URL; only sha256(token) is stored.
 */
export async function mintLink(kind: LinkKind, creatorId: string, ref: string) {
  const token = await deriveLinkToken(env().LINK_TOKEN_SECRET, kind, creatorId, ref);
  const hash = byteaHex(await hashToken(token));
  return { token, hash, url: `${siteUrl()}/${kind}/${token}` };
}
export async function tokenHash(token: string): Promise<string> {
  return byteaHex(await hashToken(token));
}
