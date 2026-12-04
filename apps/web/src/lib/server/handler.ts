import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { ApiError, errorBody } from "./errors";
import { getCaller, getProfile, type Caller, type ProfileRow } from "./auth";
import { enforceLimits, type Limit, type LimitResult } from "./rate-limit";
import { clientIpHash } from "./ip";

type AuthMode = "public" | "optional" | "player" | "handle";

export type Ctx<B, Q, P> = {
  req: Request;
  rid: string;
  now: Date;
  body: B;
  query: Q;
  params: P;
  ip: string;
  caller: Caller | null;
  /** Present when auth is "player" or "handle". */
  playerId: string;
  /** Present when auth is "handle". */
  profile: ProfileRow | null;
  headers: Headers;
};

type Opts<B, Q> = {
  name: string;
  auth: AuthMode;
  body?: z.ZodType<B>;
  query?: z.ZodType<Q>;
  limits?: (c: { playerId: string | null; ip: string }) => Limit[];
  cache?: "no-store" | "public-short";
  /** Max JSON body size in bytes (§13.4: moves ≤ 8 KB). */
  maxBytes?: number;
};

const MAX_DEFAULT = 16 * 1024;

/**
 * The route wrapper (§10.1 C6): Zod validation → auth → rate limit → handler → JSON response.
 * Logs carry route, status, latency and a request id only — never bodies (FR-PRIV-006).
 */
export function route<B = undefined, Q = undefined, P = Record<string, string>>(
  opts: Opts<B, Q>,
  fn: (ctx: Ctx<B, Q, P>) => Promise<unknown>,
) {
  return async (req: Request, routeCtx?: { params?: Promise<P> | P }) => {
    const started = Date.now();
    const rid = randomUUID();
    const headers = new Headers({ "X-Request-Id": rid });
    headers.set(
      "Cache-Control",
      opts.cache === "public-short" ? "public, s-maxage=5, stale-while-revalidate=30" : "no-store",
    );
    let status = 200;
    try {
      const params = ((await routeCtx?.params) ?? {}) as P;
      const ip = clientIpHash(req);
      // auth
      let caller: Caller | null = null;
      let profile: ProfileRow | null = null;
      if (opts.auth !== "public") {
        caller = await getCaller(req);
        if (!caller && opts.auth !== "optional") throw new ApiError("unauthenticated");
      }
      if (opts.auth === "handle" && caller) {
        profile = await getProfile(caller.playerId);
        if (!profile) throw new ApiError("handle_required");
      }
      // validation
      let body = undefined as B;
      if (opts.body) {
        const text = await req.text();
        if (text.length > (opts.maxBytes ?? MAX_DEFAULT)) throw new ApiError("payload_too_large");
        let json: unknown;
        try {
          json = text ? JSON.parse(text) : {};
        } catch {
          throw new ApiError("invalid_request", [{ path: [], issue: "Body is not JSON" }]);
        }
        const parsed = opts.body.safeParse(json);
        if (!parsed.success) {
          if (parsed.error.issues.some((i) => i.message === "age_required")) throw new ApiError("age_required");
          throw new ApiError(
            "invalid_request",
            parsed.error.issues.slice(0, 10).map((i) => ({
              path: i.path.map((p) => (typeof p === "number" ? p : String(p))),
              issue: i.message,
            })),
          );
        }
        body = parsed.data;
      }
      let query = undefined as Q;
      if (opts.query) {
        const url = new URL(req.url);
        const obj: Record<string, string> = {};
        url.searchParams.forEach((v, k) => (obj[k] = v));
        const parsed = opts.query.safeParse(obj);
        if (!parsed.success) {
          throw new ApiError(
            "invalid_request",
            parsed.error.issues.slice(0, 10).map((i) => ({ path: i.path.map(String), issue: i.message })),
          );
        }
        query = parsed.data;
      }
      // rate limits
      let rl: LimitResult | null = null;
      if (opts.limits) rl = await enforceLimits(opts.limits({ playerId: caller?.playerId ?? null, ip }));
      if (rl) {
        headers.set("RateLimit-Limit", String(rl.limit));
        headers.set("RateLimit-Remaining", String(rl.remaining));
        headers.set("RateLimit-Reset", String(rl.resetSec));
      }
      const out = await fn({
        req,
        rid,
        now: new Date(),
        body,
        query,
        params,
        ip,
        caller,
        playerId: caller?.playerId ?? "",
        profile,
        headers,
      });
      if (out instanceof Response) {
        status = out.status;
        headers.forEach((v, k) => {
          if (!out.headers.has(k)) out.headers.set(k, v);
        });
        return out;
      }
      headers.set("Content-Type", "application/json; charset=utf-8");
      return new Response(JSON.stringify(out ?? { ok: true }), { status, headers });
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      if (!err) console.error(JSON.stringify({ rid, route: opts.name, error: "unhandled", kind: (e as Error)?.name }));
      const code = err?.code ?? "internal";
      status = err?.status ?? 500;
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      if (err?.extraHeaders) for (const [k, v] of Object.entries(err.extraHeaders)) headers.set(k, v);
      return new Response(JSON.stringify(errorBody(code, err?.details)), { status, headers });
    } finally {
      console.log(JSON.stringify({ rid, route: opts.name, status, ms: Date.now() - started }));
    }
  };
}

export function json(data: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...init.headers },
  });
}
