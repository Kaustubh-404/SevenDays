// The pure core of the one network chokepoint (`apps/web/src/lib/api.ts`, §15.4 layer 3). `lib/api.ts` calls
// `guardRequest` before every request to our origin and sends nothing when it returns `ok: false` (it logs
// `privacy_block` locally and shows CP-ERR-privacy_block). Bodies are typed `NoLocalOnly<B>` at compile time.
import type { NoLocalOnly } from "./local-only";
import { scanPayload } from "./scanner";

export interface OutgoingRequest<B = unknown> {
  readonly method: string;
  /** Path + query (or a full URL to our origin). Must not contain a fragment. */
  readonly url: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: B;
}

export type GuardResult =
  | { readonly ok: true; readonly url: string; readonly body: string | undefined }
  | {
      readonly ok: false;
      readonly code: "privacy_block" | "unserialisable" | "fragment_in_url";
      readonly hits: number;
    };

/** JSON-serialises a request body (strings are sent as they are). Throws on cycles or BigInt. */
export function serialiseBody(body: unknown): string | undefined {
  if (body === undefined) return undefined;
  if (typeof body === "string") return body;
  return JSON.stringify(body);
}

/**
 * Serialises the request exactly as it would be sent and scans URL, headers and body together. Fragments are
 * refused outright: they must never reach a request (FR-PRIV-004).
 */
export function guardRequest<B>(req: OutgoingRequest<B & NoLocalOnly<B>>): GuardResult {
  if (req.url.includes("#")) return { ok: false, code: "fragment_in_url", hits: 0 };
  let body: string | undefined;
  try {
    body = serialiseBody(req.body);
  } catch {
    return { ok: false, code: "unserialisable", hits: 0 };
  }
  const headerText = Object.entries(req.headers ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  const scan = scanPayload(`${req.method} ${req.url}\n${headerText}\n\n${body ?? ""}`);
  if (scan.blocked) return { ok: false, code: "privacy_block", hits: scan.hits };
  return { ok: true, url: req.url, body };
}
