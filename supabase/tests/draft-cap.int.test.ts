// Validates: FR-OPS-004, FR-AI-007
// What the code enforces of the AI spend controls (§14.8, §16.5 item 7), run through the real POST /api/draft handler
// in-process (real auth, real nodes, the real Postgres limiter `rate_limit_hit` on the local stack) with DRAFT_MODE=live
// and the model endpoint answered by a local stub (ANTHROPIC_BASE_URL points at a host that doesn't exist, and every
// request to it is intercepted here; nothing reaches Anthropic):
//   - the global daily draft cap (DRAFT_DAILY_CAP, the `draft:global` day window): once it is used up the route serves
//     templates and makes no further model call, for any player;
//   - the monthly spend cap itself is a setting on the API key in the Anthropic Console (not testable here). What the
//     code controls is the fallback: when the provider refuses a call (spend limit reached, rate limited, key blocked),
//     the visitor still gets 3 openers, silently, from the template deck (200, mode "template").
// The running dev server uses DRAFT_MODE=mock and never touches `draft:global`; this file resets that one counter.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { admin, cei, newPlayer, resetRateLimits, testIp, type Player } from "./helpers";

vi.mock("server-only", () => ({}));

const CAP = 2;
const MODEL_HOST = "http://anthropic-stub.invalid";
const ENV = {
  DRAFT_MODE: "live",
  DRAFT_DAILY_CAP: String(CAP),
  ANTHROPIC_API_KEY: "sk-ant-test-not-a-real-key",
  ANTHROPIC_BASE_URL: MODEL_HOST,
  AI_PROVIDER: "anthropic",
  RATE_LIMIT_SCALE: "1",
};
const saved: Record<string, string | undefined> = {};

// The model stub: counts calls and answers with whatever the current test wants.
type Answer = { status: number; body: unknown };
let modelCalls = 0;
let answer: Answer = { status: 500, body: {} };
const realFetch = globalThis.fetch;
const OPENERS = {
  openers: [
    {
      text: "Hey {friend}, I was thinking about you today and realised how long it's been. How are things with you?",
      tone: "warm",
      language: "en",
    },
    {
      text: "Okay, I've officially been the worst at keeping in touch. How's life treating you these days?",
      tone: "funny",
      language: "en",
    },
    {
      text: "A random memory popped up today and it made me smile. It's been way too long. What have you been up to?",
      tone: "nostalgic",
      language: "en",
    },
  ],
};
const MESSAGE = {
  id: "msg_stub",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content: [{ type: "text", text: JSON.stringify(OPENERS) }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: {
    input_tokens: 1200,
    output_tokens: 180,
    cache_read_input_tokens: 1100,
    cache_creation_input_tokens: 0,
  },
};
const refusal = (status: number, type: string, message: string): Answer => ({
  status,
  body: { type: "error", error: { type, message } },
});

type DraftRoute = typeof import("../../apps/web/src/app/api/draft/route");
let POST: DraftRoute["POST"];

beforeAll(async () => {
  for (const [k, v] of Object.entries(ENV)) {
    saved[k] = process.env[k];
    process.env[k] = v;
  }
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(MODEL_HOST)) return realFetch(input, init);
    modelCalls++;
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: {
        "content-type": "application/json",
        "retry-after-ms": "0",
        "request-id": "req_stub",
      },
    });
  });
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  await resetRateLimits();
  ({ POST } = await import("../../apps/web/src/app/api/draft/route"));
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  await admin().from("rate_limits").delete().eq("key", "draft:global");
});

beforeEach(async () => {
  await admin().from("rate_limits").delete().eq("key", "draft:global");
  modelCalls = 0;
});

/** A player whose tape is at the draft step (root → pass → warm → summon), through the running app. */
async function atDraftStep(): Promise<{ p: Player; nodeId: string; ip: string }> {
  const ip = testIp();
  const p = await newPlayer({ ip });
  const root = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
  expect(root.status, JSON.stringify(root.body)).toBe(200);
  const nodeId = root.body.node.id as string;
  expect((await p.call("POST", "/api/curse/pass", { nodeId, clientEventId: cei() })).status).toBe(
    200,
  );
  for (const event of ["warm", "summon"])
    expect(
      (await p.call("POST", "/api/curse/advance", { nodeId, event, clientEventId: cei() })).status,
    ).toBe(200);
  return { p, nodeId, ip };
}

/** POST /api/draft through the route handler itself. */
async function draft(who: { p: Player; nodeId: string; ip: string }) {
  const res = await POST(
    new Request("http://localhost:3000/api/draft", {
      method: "POST",
      headers: {
        authorization: `Bearer ${who.p.token}`,
        "content-type": "application/json",
        "x-forwarded-for": who.ip,
      },
      body: JSON.stringify({
        nodeId: who.nodeId,
        lang: "en",
        vibe: "warm",
        howWeKnew: "college",
        gap: "1-3y",
        includeCandleLink: false,
      }),
    }),
  );
  return {
    status: res.status,
    body: (await res.json()) as {
      mode: string;
      openers: { source: string; text: string }[];
      error?: { code: string };
    },
  };
}

describe("FR-OPS-004 global daily draft cap", () => {
  it(`after ${CAP} live drafts today, every player gets templates and the model is not called`, async () => {
    answer = { status: 200, body: MESSAGE };
    const players = await Promise.all(Array.from({ length: CAP + 2 }, () => atDraftStep()));

    for (let i = 0; i < CAP; i++) {
      const r = await draft(players[i]!);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.mode).toBe("live");
      expect(r.body.openers.map((o) => o.source)).toEqual(["ai", "ai", "ai"]);
    }
    expect(modelCalls).toBe(CAP);

    for (const who of players.slice(CAP)) {
      const r = await draft(who);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.mode).toBe("template");
      expect(r.body.openers).toHaveLength(3);
      expect(r.body.openers.every((o) => o.source === "template")).toBe(true);
    }
    expect(modelCalls, "no model call past the cap").toBe(CAP);

    // The counter is the Postgres day window the route uses (one row, today's window).
    const { data } = await admin()
      .from("rate_limits")
      .select("count, window_start")
      .eq("key", "draft:global");
    expect(data).toHaveLength(1);
    expect(data![0]!.count).toBeGreaterThanOrEqual(CAP);
  });

  it("the cap resets with the next day window", async () => {
    answer = { status: 200, body: MESSAGE };
    const [a, b] = await Promise.all([atDraftStep(), atDraftStep()]);
    // Yesterday's window is full; today's is empty.
    const yesterday = new Date(
      Math.floor(Date.now() / 86_400_000) * 86_400_000 - 86_400_000,
    ).toISOString();
    await admin()
      .from("rate_limits")
      .insert({ key: "draft:global", window_start: yesterday, count: CAP + 100 });
    expect((await draft(a)).body.mode).toBe("live");
    expect((await draft(b)).body.mode).toBe("live");
    expect(modelCalls).toBe(2);
  });
});

describe("FR-OPS-004 when the provider refuses (e.g. the monthly spend limit is reached)", () => {
  const cases: [string, Answer][] = [
    [
      "400 usage limit",
      refusal(400, "invalid_request_error", "You have reached your specified API usage limits."),
    ],
    [
      "403 key not allowed",
      refusal(403, "permission_error", "This key is not allowed to make requests."),
    ],
    ["429 rate limited", refusal(429, "rate_limit_error", "Rate limited.")],
  ];
  for (const [name, a] of cases) {
    it(`${name} → 200 with 3 template openers, no error shown`, async () => {
      answer = a;
      const who = await atDraftStep();
      const r = await draft(who);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.error).toBeUndefined();
      expect(r.body.mode).toBe("template");
      expect(r.body.openers).toHaveLength(3);
      expect(r.body.openers.every((o) => o.source === "template" && o.text.length > 0)).toBe(true);
      expect(modelCalls).toBeGreaterThanOrEqual(1);
    });
  }
});
