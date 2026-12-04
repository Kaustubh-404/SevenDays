"use client";
// THE network chokepoint (§10.1 C2, §15.4 layer 3). Every call to our /api/* goes through here. Before sending, the
// serialised request (path + body) is scanned against every locally stored ghost name token, number and friend label;
// a hit blocks the request. This module MUST NOT import lib/ghosts (and vice versa) — both talk to the registry in
// @sd/privacy instead.
import type { ErrorCode } from "@sd/contracts";
import { scanPayload, type NoLocalOnly } from "@sd/privacy";
import { currentToken, ensureSession } from "./supabase/client";
import { noteServerDate } from "./clock";

export class PrivacyBlockedError extends Error {
  constructor() {
    super("This would have sent a private name, so we stopped it.");
    this.name = "PrivacyBlockedError";
  }
}

export type ApiOk<T> = { ok: true; data: T; status: number; replay: boolean };
export type ApiErr = { ok: false; code: ErrorCode | "network" | "privacy_block"; message: string; status: number };
export type ApiResult<T> = ApiOk<T> | ApiErr;

type Opts = {
  /** "session": sign in anonymously first if needed; "token": attach if present; "none": public. */
  auth?: "session" | "token" | "none";
  signal?: AbortSignal;
};

/**
 * Handles are server-issued public identifiers (they must match an existing profile), so their dedicated slots are not
 * scanned: a ghost who later bonds usually has a handle containing their name, and looking them up must not be
 * blocked (spec-decisions #45). Every other path segment, query value and body field is scanned.
 */
const HANDLE_KEYS = new Set(["handle", "handles", "tagHandles", "inviteeHandles"]);
function withoutHandleSlots(path: string, body: unknown): string {
  let p = path.replace(/^\/api\/profile\/[^/?#]+/, "/api/profile/:handle").replace(/^\/api\/u\/[^/?#]+/, "/api/u/:handle");
  p = p.replace(/([?&](?:handle|author)=)[^&]*/g, "$1:handle");
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) out[k] = HANDLE_KEYS.has(k) ? ":handle" : strip(x);
      return out;
    }
    return v;
  };
  return `${p}\n${body === undefined ? "" : JSON.stringify(strip(body))}`;
}

async function send<T>(method: string, path: string, body: unknown, opts: Opts): Promise<ApiResult<T>> {
  if (!path.startsWith("/api/")) throw new Error("lib/api.ts only talks to our own /api/*");
  const serialised = body === undefined ? undefined : JSON.stringify(body);
  const scan = scanPayload(withoutHandleSlots(path, body));
  if (scan.blocked) {
    // logged locally only, never remotely (§15.4)
    console.warn("privacy_block");
    return { ok: false, code: "privacy_block", message: new PrivacyBlockedError().message, status: 0 };
  }
  const headers: Record<string, string> = {};
  if (serialised !== undefined) headers["Content-Type"] = "application/json";
  const mode = opts.auth ?? "session";
  if (mode !== "none") {
    const token = mode === "session" ? await ensureSession() : await currentToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      ...(serialised !== undefined ? { body: serialised } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    return { ok: false, code: "network", message: "No signal. Your tape is safe on this phone.", status: 0 };
  }
  noteServerDate(res.headers.get("date"));
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const e = (json as { error?: { code?: ErrorCode; message?: string } } | null)?.error;
    return { ok: false, code: e?.code ?? "internal", message: e?.message ?? "The tape jammed. Try again.", status: res.status };
  }
  return { ok: true, data: json as T, status: res.status, replay: res.headers.get("idempotent-replay") === "true" };
}

export const api = {
  get: <T>(path: string, opts: Opts = {}) => send<T>("GET", path, undefined, opts),
  post: <T, B = unknown>(path: string, body: NoLocalOnly<B>, opts: Opts = {}) => send<T>("POST", path, body, opts),
  patch: <T, B = unknown>(path: string, body: NoLocalOnly<B>, opts: Opts = {}) => send<T>("PATCH", path, body, opts),
  del: <T, B = unknown>(path: string, body: NoLocalOnly<B>, opts: Opts = {}) => send<T>("DELETE", path, body, opts),
  /** Raw text GET (e.g. the .ics file) through the same chokepoint. */
  async text(path: string): Promise<{ ok: boolean; text: string; status: number }> {
    if (!path.startsWith("/api/")) throw new Error("only /api/*");
    if (scanPayload(path).blocked) return { ok: false, text: "", status: 0 };
    const token = await currentToken();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" });
    noteServerDate(res.headers.get("date"));
    return { ok: res.ok, text: await res.text(), status: res.status };
  },
};

export const newId = (): string => crypto.randomUUID();
