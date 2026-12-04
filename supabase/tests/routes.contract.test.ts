// Validates: FR-PRIV-005, FR-ENGINE-007
// Contract layer, route level (§18.1 "every route rejects unknown keys", §13.1.2). Needs the running app (APP_URL,
// default http://localhost:3000) on the local Supabase stack. The route list is read from disk
// (packages/contracts/test/route-inventory.ts), so a new route is covered the day it lands:
//   - every handler that takes a JSON body or query answers the contract sample plus one unknown key with
//     422 invalid_request (an ErrorBody naming the key), while the same sample without the key gets past validation;
//   - every handler that declares neither reads no input at all (so it has nothing to smuggle an unknown key into);
//   - representative happy paths answer bodies that parse with their contract response schema.
// Validation runs after auth (src/lib/server/handler.ts), so each request is made as a caller the route admits.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  BlockListResponse,
  BondInviteResponse,
  BondListResponse,
  BondResponse,
  ChainResponse,
  CurseClaimResponse,
  CursePassResponse,
  DraftResponse,
  ErrorBody,
  GhostLinkCreateResponse,
  GhostLinkVerifyResponse,
  HandleAvailableResponse,
  HauntClaimResponse,
  MeResponse,
  NodeResponse,
  OkResponse,
  ProfileResponse,
  ProfileViewResponse,
  RelightResponse,
  RoomCreateResponse,
  RoomJoinResponse,
  RoomListResponse,
  RoomProjection,
  SearchResponse,
  StatsDto,
  SummonListResponse,
  SummonResolveResponse,
  SummonResponse,
  UploadUrlResponse,
  WallResponse,
  WhisperListResponse,
  WhisperReadResponse,
} from "@sd/contracts";
import type { z } from "zod";
import { apiRoutes, type RouteEntry } from "../../packages/contracts/test/route-inventory";
import { NOBODY_HANDLE, REQUEST_SAMPLES } from "../../packages/contracts/test/samples";
import { admin, BASE, newPlayer, resetRateLimits, testIp, tokenOf, uniqueHandle, withHaunt, type Player } from "./helpers";

const UNKNOWN_KEY = "zzUnknownKey";
/** One documentation-range client IP for this file (RFC 5737), so per-IP limits don't collide with other suites. */
const IP = testIp();

/**
 * Routes that cannot take the unknown-key check, with the reason. Everything else that reads a body or query must pass.
 * (Photo bytes never pass through /api: the browser PUTs them straight to Storage with the signed URL from
 * POST /api/polaroids/upload-url, which itself is plain JSON and is checked like any other route.)
 */
const SKIP: Record<string, string> = {
  "POST /api/cron/sweep":
    "no JSON body or query: pg_cron calls it with only `Authorization: Bearer CRON_SECRET`, and a run lapses curses DB-wide",
};

/** Per-route sample overrides for the control request (never touch a real player; keep claims unique per run). */
const CONTROL_OVERRIDE: Record<string, Record<string, unknown>> = {
  "POST /api/haunt/claim": { handle: uniqueHandle("ct") },
};

/** Request samples for a route: the contract samples for its schema, or an inline sample for inline schemas. */
function samplesFor(r: RouteEntry): Record<string, unknown>[] {
  const name = r.body ?? r.query!;
  if (name === "z.strictObject" && r.path === "/api/haunt/available") return [{ handle: NOBODY_HANDLE }];
  const base = REQUEST_SAMPLES[name];
  if (!base) throw new Error(`${r.method} ${r.path}: no sample for ${name} in packages/contracts/test/samples.ts`);
  const over = CONTROL_OVERRIDE[`${r.method} ${r.path}`] ?? {};
  return base.map((s) => ({ ...s, ...over }));
}

type Res = { status: number; body: { error?: { code: string; details?: unknown[] } } & Record<string, unknown> };
async function send(method: string, path: string, opts: { token?: string; body?: unknown } = {}): Promise<Res> {
  const headers: Record<string, string> = { "X-Forwarded-For": IP };
  if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, {
    method,
    headers,
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {} };
}
const concrete = (p: string) =>
  p.replace(/\[handle\]/g, NOBODY_HANDLE).replace(/\[file\]/g, `${randomUUID()}.ics`).replace(/\[[a-z]+\]/g, randomUUID());
const qs = (q: Record<string, unknown>) => new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
/** The wrapper's schema failure: 422 invalid_request with Zod issue details. */
const isSchemaFailure = (r: Res) =>
  r.status === 422 && r.body.error?.code === "invalid_request" && Array.isArray(r.body.error.details);

const ROUTES = apiRoutes();
const INPUT = ROUTES.filter((r) => (r.body || r.query) && !SKIP[`${r.method} ${r.path}`]);
const NO_INPUT = ROUTES.filter((r) => !r.body && !r.query);

let anon: Player; // "player" routes
let haunt: Player; // "handle" routes
let leaver: Player; // DELETE /api/profile (the control deletes the caller's Haunt)
beforeAll(async () => {
  await resetRateLimits();
  [anon, haunt, leaver] = await Promise.all([newPlayer({ ip: IP }), newPlayer({ ip: IP }), newPlayer({ ip: IP })]);
  await withHaunt(haunt);
  await withHaunt(leaver);
});
const callerFor = (r: RouteEntry): Player | null => {
  if (r.auth === "public") return null;
  if (r.method === "DELETE" && r.path === "/api/profile") return leaver;
  return r.auth === "handle" ? haunt : anon;
};

describe("the route inventory", () => {
  it("every /api handler goes through the route() wrapper with an auth mode", () => {
    expect(ROUTES.length).toBeGreaterThanOrEqual(50);
    expect(ROUTES.filter((r) => r.auth === null).map((r) => `${r.method} ${r.path}`)).toEqual([]);
  });
  it("the skip list names only real routes", () => {
    const names = new Set(ROUTES.map((r) => `${r.method} ${r.path}`));
    expect(Object.keys(SKIP).filter((k) => !names.has(k))).toEqual([]);
  });
  it("handlers without a body or query schema read no request input (nothing for an unknown key to ride in)", () => {
    const readsInput = /\breq\.(json|text|formData|arrayBuffer|blob)\(|\.searchParams\b|\brequest\.(json|text|formData)\(/;
    expect(NO_INPUT.filter((r) => readsInput.test(r.source)).map((r) => `${r.method} ${r.path}`)).toEqual([]);
  });
});

describe("every route rejects unknown keys (§18.1)", () => {
  it.each(INPUT.map((r) => [`${r.method} ${r.path}`, r] as const))("%s", async (_name, r) => {
    const caller = callerFor(r);
    const token = caller?.token;
    for (const sample of samplesFor(r)) {
      const path = concrete(r.path);
      const bad = { ...sample, [UNKNOWN_KEY]: "boo" };
      const rejected = r.body
        ? await send(r.method, path, { ...(token ? { token } : {}), body: bad })
        : await send(r.method, `${path}?${qs(bad)}`, token ? { token } : {});
      expect(rejected.status, JSON.stringify(rejected.body)).toBe(422);
      expect(ErrorBody.parse(rejected.body).error.code).toBe("invalid_request");
      expect(JSON.stringify(rejected.body.error?.details)).toContain(UNKNOWN_KEY);

      // Control: the same sample without the unknown key gets past validation (it may still fail later, e.g. 404).
      const control = r.body
        ? await send(r.method, path, { ...(token ? { token } : {}), body: sample })
        : await send(r.method, `${path}?${qs(sample)}`, token ? { token } : {});
      expect(isSchemaFailure(control), `${r.method} ${path} control: ${control.status} ${JSON.stringify(control.body)}`).toBe(false);
      expect(control.status, JSON.stringify(control.body)).toBeLessThan(500);
      if (control.status >= 400) ErrorBody.parse(control.body);
    }
  });
});

/** Parse with the contract and report the issues on failure. */
function conforms<T>(schema: z.ZodType<T>, r: Res, what: string): T {
  expect(r.status, `${what}: ${JSON.stringify(r.body)}`).toBe(200);
  const p = schema.safeParse(r.body);
  expect(p.success, `${what}: ${JSON.stringify(p.error?.issues)}`).toBe(true);
  return p.data as T;
}
const call = (p: Player, method: string, path: string, body?: unknown) =>
  send(method, path, { token: p.token, ...(body !== undefined ? { body } : {}) });

describe("happy paths answer with their contract response schema", () => {
  it("public reads, the curse loop with a draft, and the remembered link", async () => {
    conforms(StatsDto, await send("GET", "/api/stats"), "GET /api/stats");
    conforms(ChainResponse, await send("GET", "/api/chain?limit=5"), "GET /api/chain");
    conforms(OkResponse, await send("POST", "/api/events", { body: { type: "tape_opened", meta: { channel: "whatsapp" } } }), "POST /api/events");

    const [a, b, ghost] = await Promise.all([newPlayer({ ip: IP }), newPlayer({ ip: IP }), newPlayer({ ip: IP })]);
    const root = conforms(NodeResponse, await call(a, "POST", "/api/curse/root", { ageOk: true, clientEventId: randomUUID() }), "root");
    const pass = conforms(CursePassResponse, await call(a, "POST", "/api/curse/pass", { nodeId: root.node.id, clientEventId: randomUUID() }), "pass");
    conforms(CurseClaimResponse, await call(b, "POST", "/api/curse/claim", { token: tokenOf(pass.url), ageOk: true, clientEventId: randomUUID() }), "claim");
    for (const event of ["warm", "summon"]) {
      conforms(NodeResponse, await call(a, "POST", "/api/curse/advance", { nodeId: root.node.id, event, clientEventId: randomUUID() }), event);
    }
    // drafting happens on the ghost step, before "I sent it"
    conforms(
      DraftResponse,
      await call(a, "POST", "/api/draft", { nodeId: root.node.id, lang: "en", vibe: "warm", howWeKnew: "hostel", gap: "3-10y" }),
      "draft",
    );
    conforms(NodeResponse, await call(a, "POST", "/api/curse/advance", { nodeId: root.node.id, event: "reached_out", clientEventId: randomUUID() }), "reached_out");
    conforms(MeResponse, await call(a, "GET", "/api/me"), "GET /api/me");
    const gl = conforms(GhostLinkCreateResponse, await call(a, "POST", "/api/ghost-link", { nodeId: root.node.id, clientEventId: randomUUID() }), "ghost-link");
    conforms(
      GhostLinkVerifyResponse,
      await call(ghost, "POST", "/api/ghost-link/verify", { token: tokenOf(gl.url), response: "heart", clientEventId: randomUUID() }),
      "ghost-link/verify",
    );
  });

  it("The Haunt, bonds, whispers, rooms, summons, the wall and Delete my Haunt", async () => {
    const [a, b] = await Promise.all([newPlayer({ ip: IP }), newPlayer({ ip: IP })]);
    const ha = uniqueHandle("cta");
    conforms(HandleAvailableResponse, await call(a, "GET", `/api/haunt/available?handle=${ha}`), "haunt/available");
    conforms(
      HauntClaimResponse,
      await call(a, "POST", "/api/haunt/claim", { handle: ha, displayName: "Riya Lantern", costumeId: "witch", ageOk: true, tz: "Asia/Kolkata" }),
      "haunt/claim",
    );
    const hb = await withHaunt(b);
    const inv = conforms(BondInviteResponse, await call(a, "POST", "/api/bonds/invite", { clientRef: randomUUID() }), "bonds/invite");
    const bond = conforms(BondResponse, await call(b, "POST", "/api/bonds/invite/claim", { token: tokenOf(inv.url) }), "bonds/invite/claim");
    conforms(BondListResponse, await call(a, "GET", "/api/bonds"), "GET /api/bonds");
    conforms(RelightResponse, await call(a, "POST", `/api/bonds/${bond.bond.id}/relight`), "relight");
    conforms(WhisperListResponse, await call(b, "GET", "/api/whispers"), "GET /api/whispers");
    conforms(WhisperReadResponse, await call(b, "POST", "/api/whispers/read", { all: true }), "whispers/read");
    conforms(SearchResponse, await call(a, "GET", `/api/search?handle=${hb}`), "search");
    conforms(ProfileViewResponse, await call(a, "GET", `/api/profile/${hb}`), "profile/[handle] bonded");
    conforms(ProfileViewResponse, await call(a, "GET", `/api/profile/${ha}`), "profile/[handle] self");
    conforms(ProfileResponse, await call(a, "PATCH", "/api/profile", { epitaph: "Still owes me a samosa" }), "PATCH profile");
    conforms(BlockListResponse, await call(a, "GET", "/api/blocks"), "GET /api/blocks");

    const room = conforms(RoomCreateResponse, await call(a, "POST", "/api/rooms", { kind: "coffin_drop", bondId: bond.bond.id, clientRef: randomUUID() }), "rooms");
    conforms(RoomJoinResponse, await call(b, "POST", "/api/rooms/join", { token: room.token }), "rooms/join");
    const view = conforms(RoomProjection, await call(a, "GET", `/api/rooms/${room.roomId}`), "GET room");
    conforms(RoomProjection, await call(a, "POST", `/api/rooms/${room.roomId}/move`, { version: view.version, move: { type: "drop", column: 3 } }), "move");
    conforms(RoomListResponse, await call(b, "GET", "/api/rooms"), "GET /api/rooms");

    const soon = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
    const summon = conforms(
      SummonResponse,
      await call(a, "POST", "/api/summons", {
        kind: "call",
        title: "Chai and catch-up",
        inviteeHandles: [hb],
        options: [{ startsAt: soon(24) }, { startsAt: soon(48), durationMin: 45 }],
        tz: "Asia/Kolkata",
        clientRef: randomUUID(),
      }),
      "summons",
    );
    conforms(SummonListResponse, await call(b, "GET", "/api/summons?status=open"), "GET /api/summons");
    conforms(
      SummonResponse,
      await call(b, "POST", `/api/summons/${summon.summon.id}/vote`, { votes: [{ optionId: summon.summon.options[0]!.id, value: "yes" }] }),
      "vote",
    );
    if (summon.summon.url) {
      conforms(SummonResolveResponse, await call(b, "GET", `/api/summons/resolve?token=${tokenOf(summon.summon.url)}`), "summons/resolve");
    }

    conforms(WallResponse, await call(a, "GET", "/api/wall"), "GET /api/wall");
    conforms(UploadUrlResponse, await call(a, "POST", "/api/polaroids/upload-url", { ext: "webp", bytes: 50_000, width: 800, height: 600 }), "upload-url");

    conforms(OkResponse, await call(b, "DELETE", "/api/profile", { confirm: "DELETE" }), "DELETE /api/profile");
    const { count } = await admin().from("profiles").select("player_id", { count: "exact", head: true }).eq("player_id", b.id);
    expect(count).toBe(0);
  });
});
