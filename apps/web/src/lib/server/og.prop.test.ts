// Validates: FR-LINK-004, FR-LINK-005, FR-LINK-011 | Property: P-LINK-b
// P-LINK-b: OG images are 1200×630 JPEGs, ≤ 200 KB (ui-brief §6; tighter than FR-LINK-004's 300 KB), and contain no
// personal name (fixtures × random aggregates).
//
// Size: the cards are rendered for real (next/og → satori → resvg → og-jpeg, in Node) and the JPEG SOF is read, for random
// tape aggregates, the remembered-link card, every static card in public/og and the fallback after a failed render.
// No name: next/og's ImageResponse is wrapped so the element tree each card hands it is captured. The real /t and /r
// opengraph-image routes run over random aggregates (an invite row whose other columns are stuffed with fixture names:
// the ghost's name, the sender's display name and handle, a pass label) through the real tapeLinkInfo; only the
// service-role client is faked. The tree must equal the card built from (depth, city) alone, its text must be exactly
// the generic copy, and no name may appear in any text or prop.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import fc from "fast-check";
import { isValidElement, type ReactNode } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAME_FIXTURES } from "@sd/privacy";
import TapeImage, { size as TapeSize } from "@/app/t/[token]/opengraph-image";
import RememberedImage, { size as RememberedSize } from "@/app/r/[token]/opengraph-image";
import { ghostCard, OG_SIZE, staticCard, tapeCard } from "./og";
import { jpegSize } from "./og-jpeg";

type Mode = "render" | "capture" | "throw" | "lazy-throw";
const h = vi.hoisted(() => {
  const prevCwd = process.cwd();
  // og.tsx reads its fonts (at import) and the static cards (per call) relative to process.cwd(), which is apps/web
  // when Next runs the app. This runs before the imports above.
  process.chdir(decodeURIComponent(new URL("../../../", import.meta.url).pathname));
  return {
    prevCwd,
    mode: "render" as Mode,
    trees: [] as unknown[],
    row: null as Record<string, unknown> | null,
    queries: [] as { table: string; columns: string }[],
    remote: [] as string[],
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/og", async (importOriginal) => {
  const real = await importOriginal<typeof import("next/og")>();
  // A plain constructor function: `new` returns whatever it returns, so "capture" can skip the eager render and
  // "throw" can simulate a failed render.
  function ImageResponse(...args: ConstructorParameters<typeof real.ImageResponse>): Response {
    h.trees.push(args[0]);
    if (h.mode === "throw") throw new Error("simulated render failure");
    // The real ImageResponse draws inside its body stream, so a font/layout failure surfaces only while reading it.
    if (h.mode === "lazy-throw")
      return new Response(new ReadableStream({ pull: (c) => c.error(new Error("simulated lazy render failure")) }), {
        headers: { "Content-Type": "image/png" },
      });
    if (h.mode === "capture") return new Response(new Uint8Array(0), { headers: { "Content-Type": "image/png" } });
    return new real.ImageResponse(...args);
  }
  return { ...real, ImageResponse };
});
vi.mock("./og", async (importOriginal) => {
  const real = await importOriginal<typeof import("./og")>();
  return { ...real, tapeCard: vi.fn(real.tapeCard) };
});
// The service-role client, faked: every invites lookup answers with the current aggregate row.
vi.mock("./supabase", async (importOriginal) => {
  const real = await importOriginal<typeof import("./supabase")>();
  const db = () => ({
    from: (table: string) => ({
      select: (columns: string) => {
        h.queries.push({ table, columns });
        const q = { eq: () => q, maybeSingle: async () => ({ data: h.row, error: null }) };
        return q;
      },
    }),
  });
  return { ...real, db };
});

/** FR-LINK-004, literally (not og.tsx's own OG_SIZE, which the cards and the routes also export). */
const SIZE = { width: 1200, height: 630 };
const MAX_BYTES = 200 * 1024;
const IMMUTABLE = /max-age=31536000.*immutable|immutable.*max-age=31536000/;
const TOKEN_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".split("");

// ---- JPEG checks --------------------------------------------------------------------------------------------------
async function expectOgJpeg(res: Response): Promise<Uint8Array> {
  expect(res.headers.get("content-type")).toBe("image/jpeg");
  expect(res.headers.get("cache-control") ?? "").toMatch(IMMUTABLE);
  const bytes = new Uint8Array(await res.arrayBuffer());
  expect([...bytes.subarray(0, 3)], "JPEG SOI + marker").toEqual([0xff, 0xd8, 0xff]);
  expect([...bytes.subarray(-2)], "JPEG EOI").toEqual([0xff, 0xd9]);
  expect(jpegSize(bytes)).toEqual(SIZE);
  expect(bytes.byteLength).toBeGreaterThan(1000);
  expect(bytes.byteLength).toBeLessThanOrEqual(MAX_BYTES);
  return bytes;
}

// ---- element trees --------------------------------------------------------------------------------------------------
type Norm = string | { type: string; props: Record<string, unknown>; children: Norm[] };
/** Intrinsic elements with their non-children props, text as strings; function components are expanded. */
function norm(node: ReactNode): Norm[] {
  if (node === null || node === undefined || typeof node === "boolean") return [];
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return [String(node)];
  if (Array.isArray(node)) return node.flatMap((n: ReactNode) => norm(n));
  if (isValidElement(node)) {
    const { children, ...props } = node.props as Record<string, unknown> & { children?: ReactNode };
    if (typeof node.type === "function") return norm((node.type as (p: unknown) => ReactNode)(node.props));
    return [{ type: String(node.type), props, children: norm(children) }];
  }
  return [];
}
/** Visible text, one entry per text run. */
const textOf = (ns: Norm[]): string[] =>
  ns.flatMap((n) => (typeof n === "string" ? [n] : textOf(n.children)));
/** Every string anywhere in the tree: text, prop values, style values. */
function stringsOf(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (typeof v === "number") return [String(v)];
  if (Array.isArray(v)) return v.flatMap(stringsOf);
  if (v && typeof v === "object") return Object.values(v).flatMap(stringsOf);
  return [];
}
const lastTree = (): Norm[] => {
  expect(h.trees.length, "one ImageResponse per card").toBe(1);
  return norm(h.trees[0] as ReactNode);
};

// ---- the generic copy (FR-LINK-005) -----------------------------------------------------------------------------------
function tapeCopy(depth: number | null, city: string | null): string[] {
  const passed = depth === null ? "" : depth + 1 === 1 ? "PASSED ONCE" : `PASSED ${depth + 1} TIMES`;
  return [
    "7 DAYS",
    "PLAY SP",
    "REC",
    "YOU'VE BEEN CURSED.",
    "7 DAYS · ONLY KINDNESS LIFTS IT",
    ...(depth !== null ? [passed] : []),
    ...(depth !== null && city ? [`FROM ${city.toUpperCase()}`] : []),
    "SEVEN DAYS",
    "Nothing bad happens. Promise.",
  ];
}
const GHOST_COPY = ["Someone remembered you", "Tap to light it"];

// ---- generators -----------------------------------------------------------------------------------------------------
const token = fc.oneof(
  { weight: 4, arbitrary: fc.array(fc.constantFrom(...TOKEN_ALPHABET), { minLength: 22, maxLength: 22 }).map((a) => a.join("")) },
  { weight: 1, arbitrary: fc.string({ maxLength: 40 }) }, // malformed: never reaches the database
);
// Cities are place names from the edge geo header (≤ 60 characters after decoding, lib/server/geo.ts), kept disjoint
// from the name generators below: a city is public, coarse, opt-in data, not a person's name. A test asserts the
// disjointness for the fixtures; generated names that happen to occur in a city are discarded with fc.pre.
const CITIES = [
  "Pune",
  "Mumbai",
  "Bengaluru",
  "Thiruvananthapuram",
  "New Delhi",
  "São Paulo",
  "Zürich",
  "Kraków",
  "Łódź",
  "Reykjavík",
  "Ciudad de México",
  "Montréal",
  "Dún Laoghaire",
  "Hồ Chí Minh City",
  "Saint-Jean-sur-Richelieu",
  "Taumatawhakatangihangakoauauotamateaturipukakapikimaungahoro", // 60 characters
];
const city = fc.oneof(fc.constant(null), fc.constant(""), fc.constantFrom(...CITIES));
const LETTER = /\p{L}/u;
const name = fc.oneof(
  fc.constantFrom(...Object.values(NAME_FIXTURES)),
  fc.string({ unit: "grapheme", minLength: 2, maxLength: 24 }),
  fc.stringMatching(/^[A-Z][a-z]{2,9}( [A-Z][a-z]{2,11})?$/),
).filter((s) => s.trim().length >= 2 && LETTER.test(s));
const handle = fc.stringMatching(/^[a-z][a-z0-9_]{2,19}$/);
const iso = (deltaDays: number) => new Date(Date.now() + deltaDays * 86_400_000).toISOString();
/** An invite aggregate as tapeLinkInfo reads it, with personal data stuffed into columns it must never surface. */
const aggregate = fc.record({
  ghostName: name,
  senderName: name,
  senderHandle: handle,
  passLabel: name,
  row: fc.option(
    fc.record({
      status: fc.constantFrom("open", "claimed", "revoked", "expired"),
      kind: fc.constantFrom("pass", "pass", "pass", "demo", "root"),
      expiresInDays: fc.integer({ min: -30, max: 7 }),
      claims: fc.integer({ min: 0, max: 3 }),
      maxClaims: fc.integer({ min: 1, max: 3 }),
      node: fc.option(fc.record({ depth: fc.integer({ min: 0, max: 100_000 }), city }), { nil: null }),
    }),
    { nil: null },
  ),
});
type Aggregate = typeof aggregate extends fc.Arbitrary<infer A> ? A : never;

function stuffedRow(a: Aggregate): Record<string, unknown> | null {
  if (!a.row) return null;
  const profile = { display_name: a.senderName, handle: a.senderHandle };
  return {
    status: a.row.status,
    kind: a.row.kind,
    expires_at: iso(a.row.expiresInDays),
    claims: a.row.claims,
    max_claims: a.row.maxClaims,
    label: a.passLabel,
    ghost_name: a.ghostName,
    profiles: profile,
    nodes: a.row.node
      ? { ...a.row.node, ghost_name: a.ghostName, label: a.passLabel, players: { profiles: profile }, profiles: profile }
      : null,
  };
}
/** What the card may show: depth and city of the passing node, only for a real pass invite (tapeLinkInfo). */
function expectedInputs(tok: string, a: Aggregate): { depth: number | null; city: string | null } {
  if (!/^[A-Za-z0-9_-]{22}$/.test(tok) || !a.row || a.row.kind !== "pass") return { depth: null, city: null };
  return { depth: a.row.node?.depth ?? null, city: a.row.node?.city ?? null };
}
const namesOf = (a: Aggregate) => [a.ghostName, a.senderName, a.senderHandle, a.passLabel];
const containsName = (strings: string[], n: string) => strings.some((s) => s.toLowerCase().includes(n.toLowerCase()));

// The card input type itself has no room for a name: exactly { depth, city }.
type TapeCardInput = Parameters<typeof tapeCard>[0];
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const inputKeysAreDepthAndCity: Same<keyof TapeCardInput, "depth" | "city"> = true;
const inputTypes: Same<TapeCardInput, { depth: number | null; city: string | null }> = true;

// ---- hooks ------------------------------------------------------------------------------------------------------------
const realFetch = globalThis.fetch;
beforeEach(() => {
  h.mode = "render";
  h.trees.length = 0;
  h.queries.length = 0;
  h.row = null;
  h.remote.length = 0;
  vi.mocked(tapeCard).mockClear();
  // Hermetic renders: the cards must not pull remote assets (dynamic fonts, emoji). data: URLs (wasm) are local.
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith("data:")) h.remote.push(url);
    return realFetch(input, init);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.OG_STATIC;
  expect(h.remote, "remote fetches while rendering").toEqual([]);
});
afterAll(() => process.chdir(h.prevCwd));

describe("P-LINK-b: OG cards are 1200×630 JPEGs ≤ 200 KB", () => {
  it("every static card in public/og (the fallbacks and the static link cards)", async () => {
    expect(OG_SIZE).toEqual(SIZE);
    expect(TapeSize).toEqual(SIZE);
    expect(RememberedSize).toEqual(SIZE);
    const files = readdirSync(path.join(process.cwd(), "public/og")).filter((f) => /\.(png|jpe?g)$/.test(f)).sort();
    expect(files).toEqual(["og-default.jpg", "og-game.jpg", "og-haunt.jpg", "og-summon.jpg"]);
    for (const f of files) await expectOgJpeg(await staticCard(f as Parameters<typeof staticCard>[0]));
  });

  it("a failed render falls back to the static default card, same size (FR-LINK-011)", async () => {
    const fallback = readFileSync(path.join(process.cwd(), "public/og/og-default.jpg"));
    h.mode = "throw";
    const tape = await expectOgJpeg(await tapeCard({ depth: 4, city: "Pune" }));
    const ghost = await expectOgJpeg(await ghostCard());
    expect(Buffer.from(tape).equals(fallback)).toBe(true);
    expect(Buffer.from(ghost).equals(fallback)).toBe(true);
    // A failure while the image is being drawn (inside the body stream) falls back too, instead of a broken 200.
    h.mode = "lazy-throw";
    const lazyTape = await expectOgJpeg(await tapeCard({ depth: 4, city: "Pune" }));
    const lazyGhost = await expectOgJpeg(await ghostCard());
    expect(Buffer.from(lazyTape).equals(fallback) && Buffer.from(lazyGhost).equals(fallback)).toBe(true);
    // OG_STATIC=1 (the WhatsApp runbook switch) serves the same static card from both routes without rendering.
    h.mode = "render";
    h.trees.length = 0;
    process.env.OG_STATIC = "1";
    const forcedT = await expectOgJpeg(await TapeImage({ params: Promise.resolve({ token: "A".repeat(22) }) }));
    const forcedR = await expectOgJpeg(await RememberedImage());
    expect(Buffer.from(forcedT).equals(fallback) && Buffer.from(forcedR).equals(fallback)).toBe(true);
    expect(h.trees).toEqual([]);
  });

  it("real renders of the /t card over random aggregates, and the /r card", async () => {
    // A broken font path or renderer silently serves the fallback, so a real render must not be that file.
    const fallback = readFileSync(path.join(process.cwd(), "public/og/og-default.jpg"));
    const ghost = await expectOgJpeg(await RememberedImage());
    expect(Buffer.from(ghost).equals(fallback), "the /r card was really rendered").toBe(false);
    await fc.assert(
      fc.asyncProperty(token, aggregate, async (tok, a) => {
        h.mode = "render";
        h.row = stuffedRow(a);
        h.trees.length = 0;
        const res = await TapeImage({ params: Promise.resolve({ token: tok }) });
        const bytes = await expectOgJpeg(res);
        expect(Buffer.from(bytes).equals(fallback), "the /t card was really rendered").toBe(false);
      }),
      // Each render is ~40 ms; the cheap tree property below runs the full fast tier.
      { numRuns: 40 },
    );
  });
});

describe("P-LINK-b: OG cards contain no personal name", () => {
  it("the fixtures and the city pool are disjoint (a city is a place, not a person)", () => {
    for (const n of Object.values(NAME_FIXTURES)) expect(containsName(CITIES, n), n).toBe(false);
    expect(inputKeysAreDepthAndCity && inputTypes).toBe(true);
  });

  it("/t: the tree depends on (depth, city) only, shows only the generic copy, and carries none of the names", async () => {
    await fc.assert(
      fc.asyncProperty(token, aggregate, async (tok, a) => {
        const want = expectedInputs(tok, a);
        // Baseline: the card built from the allowed inputs alone, with no aggregate in sight.
        h.mode = "capture";
        h.trees.length = 0;
        await tapeCard(want);
        const baseline = lastTree();
        const baselineStrings = stringsOf(baseline);
        // A generated name that is a substring of the legitimate card (e.g. "Pun", "Days") is no leak: skip it.
        fc.pre(namesOf(a).every((n) => !containsName(baselineStrings, n)));

        vi.mocked(tapeCard).mockClear();
        h.trees.length = 0;
        h.queries.length = 0;
        h.row = stuffedRow(a);
        await TapeImage({ params: Promise.resolve({ token: tok }) });
        const tree = lastTree();

        // The route hands the card exactly { depth, city } and nothing else.
        expect(vi.mocked(tapeCard).mock.calls.length).toBe(1);
        const arg = vi.mocked(tapeCard).mock.calls[0]![0];
        expect(Object.keys(arg).sort()).toEqual(["city", "depth"]);
        expect(arg).toEqual(want);
        // The lookup never even asks for a name-bearing column.
        for (const q of h.queries) {
          expect(q.table).toBe("invites");
          expect(q.columns).not.toMatch(/name|handle|label|phone|email|player|profile/i);
        }
        expect(JSON.stringify(tree)).toBe(JSON.stringify(baseline));
        expect(textOf(tree)).toEqual(tapeCopy(want.depth, want.city));
        for (const n of namesOf(a)) expect(containsName(stringsOf(tree), n), `name leaked: ${n}`).toBe(false);
      }),
    );
  });

  it("/r: the remembered-link card reads nothing and shows only the generic copy, for any token", async () => {
    // The route ignores its params (Next passes { params }); it never looks the token up.
    expect(RememberedImage.length).toBe(0);
    const route = RememberedImage as unknown as (p: { params: Promise<{ token: string }> }) => Promise<Response>;
    h.mode = "capture";
    await ghostCard();
    const baseline = lastTree();
    expect(textOf(baseline)).toEqual(GHOST_COPY);
    const baselineStrings = stringsOf(baseline);
    for (const n of Object.values(NAME_FIXTURES)) expect(containsName(baselineStrings, n), n).toBe(false);
    await fc.assert(
      fc.asyncProperty(token, aggregate, async (tok, a) => {
        fc.pre(namesOf(a).every((n) => !containsName(baselineStrings, n)));
        h.trees.length = 0;
        h.queries.length = 0;
        h.row = stuffedRow(a);
        await route({ params: Promise.resolve({ token: tok }) });
        const tree = lastTree();
        expect(h.queries).toEqual([]);
        expect(JSON.stringify(tree)).toBe(JSON.stringify(baseline));
        for (const n of namesOf(a)) expect(containsName(stringsOf(tree), n), `name leaked: ${n}`).toBe(false);
      }),
      { numRuns: 50 },
    );
  });
});
