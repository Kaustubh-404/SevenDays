// Shared E2E fixtures (§18.3): environment, API players (real anonymous Supabase sessions calling /api/* with a
// Bearer token), the service-role client for DB assertions, and browser-context helpers.
//
// Environment: read from apps/web/.env.local when present (local dev); in CI the same variables come from secrets.
//   PLAYWRIGHT_BASE_URL            the app under test (default http://localhost:3000)
//   NEXT_PUBLIC_SUPABASE_URL       the Supabase project behind that app
//   NEXT_PUBLIC_SUPABASE_ANON_KEY  anonymous sign-in for API players
//   SUPABASE_SERVICE_ROLE_KEY      DB assertions and clock injection (E2E-05, E2E-12, E2E-17, …)
//   VERCEL_AUTOMATION_BYPASS_SECRET (optional) sent as x-vercel-protection-bypass on API calls to a protected preview
//
// Test data rules: every test makes its own players through the API, handles are unique per run, names are obviously
// fictional and numbers are reserved test numbers. Nothing here ever leaves the app: window.open, navigator.share and
// the clipboard are stubbed in every context, and wa.me / WhatsApp / Telegram URLs are answered locally.
import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export { expect };

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = join(ROOT, "apps/web/.env.local");
// dotenv never overrides variables that are already set, so CI secrets win over a stray local file.
if (existsSync(ENV_FILE)) loadEnv({ path: ENV_FILE, quiet: true });

export const BASE_URL = (process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const BYPASS = process.env.VERCEL_AUTOMATION_BYPASS_SECRET ?? "";
const isLoopback = (u: string) =>
  /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(u);
/** The Supabase project is the local stack (`pnpm db:start`): safe to reset counters and drive the clock. */
export const LOCAL_DB = isLoopback(SUPABASE_URL);
/** The app is a local dev/prod server: per-IP limits can be spread with x-forwarded-for (a platform overwrites it). */
export const LOCAL_APP = isLoopback(BASE_URL);
/** DRAFT_MODE as the server sees it (only knowable for a local server; CI sets it explicitly when it matters). */
export const DRAFT_MODE = process.env.DRAFT_MODE ?? "";
export const HAS_AI_KEY = Boolean(process.env.ANTHROPIC_API_KEY);

function need(name: string, v: string): string {
  if (!v)
    throw new Error(
      `E2E needs ${name}: set it in the environment (CI secrets) or in apps/web/.env.local`,
    );
  return v;
}

// ---- small utilities ------------------------------------------------------------------------------------------------
export const cei = (): string => randomUUID();
/** The token at the end of a /t /r /h /s /g URL (fragment and query removed). */
export const tokenOf = (url: string): string =>
  new URL(url, BASE_URL).pathname.split("/").filter(Boolean).pop()!;
/** A path on the app under test for a URL the API minted (the API may answer with its own canonical origin). */
export const pathOf = (url: string): string => {
  const u = new URL(url, BASE_URL);
  return `${u.pathname}${u.search}${u.hash}`;
};
/** bytea filter value for `token_hash` columns: sha256(raw token) (§13.1.7). */
export const tokenHash = (token: string): string =>
  `\\x${createHash("sha256").update(token).digest("hex")}`;
const rnd = (n: number) => Math.floor(Math.random() * n);
/** A TEST-NET-2 address (RFC 5737) so per-IP limits on a local server don't collide between tests. */
const testIp = () => `198.51.${rnd(250) + 1}.${rnd(250) + 1}`;
let seq = 0;
/** A unique, valid @handle: lowercase letters/digits, starts with a letter, ≤ 20 chars, unique across parallel runs. */
export const uniqueHandle = (prefix = "e2e"): string =>
  `${prefix.replace(/[^a-z]/g, "").slice(0, 6) || "e"}${Date.now().toString(36).slice(-5)}${(seq++ % 36).toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`.slice(0, 20);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- API ------------------------------------------------------------------------------------------------------------
// Response bodies are untyped on purpose: each test asserts the fields it relies on (status, error.code, …), and a
// broken contract should fail as an assertion, not as a compile error in the suite.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- see above
export type Body = any;
export type ApiRes<T = Body> = { status: number; body: T; headers: Headers };

/** Call the app's /api/* directly (no browser). `token` adds `Authorization: Bearer`. */
export async function api<T = Body>(
  method: string,
  path: string,
  body?: unknown,
  opts: { token?: string; ip?: string; headers?: Record<string, string> } = {},
): Promise<ApiRes<T>> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.token) headers["Authorization"] = `Bearer ${opts.token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (BYPASS) headers["x-vercel-protection-bypass"] = BYPASS;
  if (LOCAL_APP && opts.ip) headers["x-forwarded-for"] = opts.ip;
  const res = await fetch(BASE_URL + path, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json as T, headers: res.headers };
}

export type Player = {
  id: string;
  token: string;
  session: Session;
  ip: string;
  handle: string | null;
  displayName: string | null;
  call: <T = Body>(method: string, path: string, body?: unknown) => Promise<ApiRes<T>>;
};

/** A fresh anonymous player (FR-CURSE-001). Retries a couple of times if auth is briefly rate limited. */
export async function newPlayer(): Promise<Player> {
  const sb = createClient(
    need("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL),
    need("NEXT_PUBLIC_SUPABASE_ANON_KEY", ANON_KEY),
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (!error && data.session && data.user) {
      const session = data.session;
      const ip = testIp();
      const p: Player = {
        id: data.user.id,
        token: session.access_token,
        session,
        ip,
        handle: null,
        displayName: null,
        call: (method, path, body) => api(method, path, body, { token: session.access_token, ip }),
      };
      return p;
    }
    lastError = error;
    await sleep(1500 * (attempt + 1));
  }
  throw new Error(
    `anonymous sign-in failed: ${String((lastError as Error | null)?.message ?? lastError)}`,
  );
}

export type HauntOpts = { handle?: string; displayName?: string; costumeId?: string; tz?: string };
/** Claim a Haunt for `p` (POST /api/haunt/claim). Returns the handle. */
export async function withHaunt(p: Player, opts: HauntOpts = {}): Promise<string> {
  const handle = opts.handle ?? uniqueHandle();
  const displayName = opts.displayName ?? "Test Ghost";
  const r = await p.call("POST", "/api/haunt/claim", {
    handle,
    displayName,
    costumeId: opts.costumeId ?? "pumpkin",
    ageOk: true,
    tz: opts.tz ?? "Asia/Kolkata",
  });
  if (r.status !== 200) throw new Error(`haunt claim failed ${r.status} ${JSON.stringify(r.body)}`);
  p.handle = handle;
  p.displayName = displayName;
  return handle;
}

/** A new player with a Haunt. `prefix` becomes the start of the handle. */
export async function hauntPlayer(
  prefix = "e2e",
  opts: Omit<HauntOpts, "handle"> = {},
): Promise<Player> {
  const p = await newPlayer();
  await withHaunt(p, { ...opts, handle: uniqueHandle(prefix) });
  return p;
}

/** Bond two Haunt holders through a one-time /h/ invite (a's link, b claims). Returns the bond id. */
export async function bondPlayers(a: Player, b: Player): Promise<string> {
  const inv = await a.call("POST", "/api/bonds/invite", { clientRef: cei() });
  if (inv.status !== 200)
    throw new Error(`bond invite failed ${inv.status} ${JSON.stringify(inv.body)}`);
  const res = await b.call("POST", "/api/bonds/invite/claim", { token: tokenOf(inv.body.url) });
  if (res.status !== 200) throw new Error(`bond failed ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.bond.id as string;
}

/** Root → pass → warm → summon → reached_out: a lifted node owned by `p`. Returns the node id. */
export async function liftedNode(p: Player): Promise<string> {
  const node = (await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body
    .node;
  await p.call("POST", "/api/curse/pass", { nodeId: node.id, clientEventId: cei() });
  for (const event of ["warm", "summon", "reached_out"])
    await p.call("POST", "/api/curse/advance", { nodeId: node.id, event, clientEventId: cei() });
  return node.id as string;
}

/** A root curse for `p` plus one open pass link. Returns the node and the /t/ URL. */
export async function rootWithPass(
  p: Player,
): Promise<{ nodeId: string; url: string; token: string }> {
  const root = await p.call("POST", "/api/curse/root", {
    ageOk: true,
    cityOptIn: false,
    fromUsedInvite: false,
    clientEventId: cei(),
  });
  if (root.status !== 200)
    throw new Error(`root failed ${root.status} ${JSON.stringify(root.body)}`);
  const pass = await p.call("POST", "/api/curse/pass", {
    nodeId: root.body.node.id,
    clientEventId: cei(),
  });
  if (pass.status !== 200)
    throw new Error(`pass failed ${pass.status} ${JSON.stringify(pass.body)}`);
  return { nodeId: root.body.node.id, url: pass.body.url, token: tokenOf(pass.body.url) };
}

export type Stats = {
  cursed: number;
  passed: number;
  reachedOut: number;
  verified: number;
  repliesSelf: number;
  repliesVerified: number;
  ghostsJoined: number;
  lifted: number;
  [k: string]: unknown;
};
/** GET /api/stats from a fresh "IP" and past the CDN cache. */
export async function stats(): Promise<Stats> {
  const r = await api<Stats>("GET", `/api/stats?e2e=${Date.now()}`, undefined, {
    ip: testIp(),
    headers: { "Cache-Control": "no-cache" },
  });
  if (r.status !== 200) throw new Error(`stats ${r.status}`);
  return r.body;
}

// ---- service role ---------------------------------------------------------------------------------------------------
let adminClient: SupabaseClient | null = null;
/** Service-role client for DB assertions and clock injection. Never used to make the app's own writes. */
export function admin(): SupabaseClient {
  adminClient ??= createClient(
    need("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL),
    need("SUPABASE_SERVICE_ROLE_KEY", SERVICE_KEY),
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  return adminClient;
}

/**
 * Local stack only: clear the per-IP fixed-window counters (`*:ip:*` keys) so repeated runs from one machine don't trip
 * per-IP limits (root 20/h, claim 10/min, demo 20/h, …). Per-player keys are left alone: every test has fresh players,
 * and clearing them could race with a test that is asserting a limit (E2E-09). A no-op against a hosted project.
 */
export async function resetRateLimits(): Promise<void> {
  if (!LOCAL_DB || !SERVICE_KEY) return;
  await admin().from("rate_limits").delete().like("key", "%:ip:%");
}

// ---- browser contexts -----------------------------------------------------------------------------------------------
/** Answer outbound share targets locally so a click never leaves the app (and never reaches a real service). */
const SHARE_HOSTS =
  /^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|t\.me|telegram\.me|www\.instagram\.com|instagram\.com|twitter\.com|x\.com|www\.facebook\.com|m\.me)(\/|$)/;

/** Stubs + local answers for outbound links, applied to every context the tests use. */
export async function hardenContext(ctx: BrowserContext): Promise<void> {
  await ctx.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const load = (k: string): unknown[] => {
      try {
        return JSON.parse(sessionStorage.getItem(k) ?? "[]") as unknown[];
      } catch {
        return [];
      }
    };
    const save = (k: string, v: unknown[]) => {
      try {
        sessionStorage.setItem(k, JSON.stringify(v));
      } catch {
        /* storage may be unavailable on error pages */
      }
    };
    const opened = load("__e2e_opened");
    const shared = load("__e2e_shared");
    const copied = load("__e2e_copied");
    w.__opened = opened;
    w.__shared = shared;
    w.__copied = copied;
    window.open = ((u?: string | URL) => {
      opened.push(String(u ?? ""));
      save("__e2e_opened", opened);
      return null;
    }) as typeof window.open;
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (d: ShareData) => {
        shared.push({ title: d?.title ?? null, text: d?.text ?? null, url: d?.url ?? null });
        save("__e2e_shared", shared);
      },
    });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (t: string) => {
          copied.push(t);
          save("__e2e_copied", copied);
        },
        readText: async () => String(copied.at(-1) ?? ""),
        write: async () => undefined,
      },
    });
  });
  await ctx.route(SHARE_HOSTS, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>share stub</title><p>share stub</p>",
    }),
  );
  if (LOCAL_APP) {
    // One stable fake client IP per context, so per-IP limits on a local server are per "device" (a platform in front
    // of a preview overwrites x-forwarded-for, so this is a no-op there).
    const ip = testIp();
    await ctx.route(
      (url) => url.origin === new URL(BASE_URL).origin && url.pathname.startsWith("/api/"),
      (route) =>
        route.fallback({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }),
    );
  }
}

export type ContextOpts = BrowserContextOptions & { player?: Player | null };
/**
 * A new browser context (inherits the project's device settings), hardened like the default one, optionally signed in
 * as `player` (the app's supabase-js session lives in localStorage under "sd-auth").
 */
export async function newContext(
  browser: Browser,
  opts: ContextOpts = {},
): Promise<BrowserContext> {
  const { player, ...options } = opts;
  const ctx = await browser.newContext({
    ...options,
    ...(player
      ? {
          storageState: {
            cookies: [],
            origins: [
              {
                origin: new URL(BASE_URL).origin,
                localStorage: [{ name: "sd-auth", value: JSON.stringify(player.session) }],
              },
            ],
          },
        }
      : {}),
  });
  await hardenContext(ctx);
  return ctx;
}

/** A page in a new context signed in as `player` (or anonymous). */
export async function pageFor(
  browser: Browser,
  player: Player | null,
  opts: BrowserContextOptions = {},
): Promise<Page> {
  const ctx = await newContext(browser, { ...opts, player });
  return ctx.newPage();
}

export type Stubbed = {
  opened: string[];
  shared: { title: string | null; text: string | null; url: string | null }[];
  copied: string[];
};
/** What the page tried to open, share or copy (from the stubs). */
export async function stubbed(page: Page): Promise<Stubbed> {
  return page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    return {
      opened: (w.__opened ?? []) as string[],
      shared: (w.__shared ?? []) as Stubbed["shared"],
      copied: (w.__copied ?? []) as string[],
    };
  });
}

/** Collect uncaught page errors (console noise from the dev server is ignored). */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e?.message ?? e)));
  return errors;
}

// ---- the test object ------------------------------------------------------------------------------------------------
type Fixtures = { harden: void };
export const test = base.extend<Fixtures>({
  // Every test: harden the default context and (local stack only) clear per-IP counters first.
  harden: [
    async ({ context }, use) => {
      await resetRateLimits();
      await hardenContext(context);
      await use();
    },
    { auto: true },
  ],
});

/** For specs whose scenario is defined at a phone viewport (390×844): run on the phone projects only. */
export function phoneOnly(): void {
  test.skip(
    ({ isMobile }) => !isMobile,
    "phone-viewport scenario: runs on the Pixel 7 / iPhone 14 projects",
  );
  test.use({ viewport: { width: 390, height: 844 } });
}
/** For scenarios defined at a laptop viewport: run on the Desktop Chrome project only. */
export function desktopOnly(viewport = { width: 1280, height: 800 }): void {
  test.skip(
    ({ isMobile }) => isMobile,
    "laptop-viewport scenario: runs on the Desktop Chrome project",
  );
  test.use({ viewport });
}
