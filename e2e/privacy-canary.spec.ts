// Validates: FR-PRIV-001, FR-PRIV-002, FR-AI-002, FR-PRIV-007 | E2E-04
// Privacy canary (§15.3, spec-decisions #37/#38): type a unique ghost name, number and memory, run the whole loop
// including AI drafting, and prove that none of it left the browser — not in any request URL, header or body, and not
// in any WebSocket frame (sent or received). Tokens shorter than 3 letters ("Zq") are out of scope by design (#38).
// FR-PRIV-007: the promise is published at /about#privacy (server-rendered, readable without JavaScript) as a plain
// list per feature of what stays on the phone and what reaches the server, plus how long the server keeps things.
import type { Request, WebSocket } from "@playwright/test";
import { acceptTape, openTape, runCurseLoop, T } from "./flows";
import { expect, newPlayer, phoneOnly, rootWithPass, test } from "./fixtures";

phoneOnly();

const CANARY_NAME = "Zq Canary Ghostname";
const CANARY_PHONE = "+91 99999 12345";
const CANARY_LABEL = "Zq Passlabelcanary";
const NAME_TOKENS = [
  CANARY_NAME,
  CANARY_LABEL,
  ...`${CANARY_NAME} ${CANARY_LABEL}`.split(/\s+/).filter((t) => /^\p{L}{3,}$/u.test(t)),
];
const DIGIT_RUNS = ["919999912345", "9999912345"];

type Seen = { kind: string; url: string; text: string };

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
}

function leaksIn(seen: Seen[]): string[] {
  const hits: string[] = [];
  for (const e of seen) {
    const raw = `${e.url}\n${e.text}`;
    const hay = `${raw}\n${safeDecode(raw)}`;
    for (const tok of NAME_TOKENS)
      if (hay.toLowerCase().includes(tok.toLowerCase()))
        hits.push(`"${tok}" in ${e.kind} ${e.url.slice(0, 120)}`);
    const flat = hay.replace(/%20|%2B|[\s\-().+]/gi, "");
    for (const d of DIGIT_RUNS)
      if (flat.includes(d)) hits.push(`${d} in ${e.kind} ${e.url.slice(0, 120)}`);
  }
  return hits;
}

test("E2E-04 the ghost's name, number and label never leave the browser", async ({
  page,
  context,
}) => {
  expect(NAME_TOKENS).toEqual(expect.arrayContaining(["Canary", "Ghostname", "Passlabelcanary"]));
  // The detector itself catches encoded and spaced variants.
  expect(
    leaksIn([{ kind: "self-test", url: "/api/x?q=zq%20canary%20ghostname", text: "" }]),
  ).not.toEqual([]);
  expect(leaksIn([{ kind: "self-test", url: "", text: '{"n":"+91 (99999) 12-345"}' }])).not.toEqual(
    [],
  );
  expect(leaksIn([{ kind: "self-test", url: "", text: '{"m":"{friend} and I"}' }])).toEqual([]);
  const requests: Request[] = [];
  const frames: Seen[] = [];
  context.on("request", (r) => requests.push(r));
  const onSocket = (ws: WebSocket) => {
    ws.on("framesent", (f) => frames.push({ kind: "WS→", url: ws.url(), text: String(f.payload) }));
    ws.on("framereceived", (f) =>
      frames.push({ kind: "WS←", url: ws.url(), text: String(f.payload) }),
    );
  };
  context.on("page", (p) => p.on("websocket", onSocket));
  page.on("websocket", onSocket);

  const a = await newPlayer();
  const link = await rootWithPass(a);
  await openTape(page, link.url, "Canarysender");
  await acceptTape(page);
  await page.waitForURL("**/curse", { timeout: T.long });
  const loop = await runCurseLoop(page, {
    ghostName: CANARY_NAME,
    phone: CANARY_PHONE,
    memory: `${CANARY_NAME} and I shared maggi in the hostel`,
    ownName: "Canarysender",
    label: CANARY_LABEL,
  });

  // What the AI would receive is shown on the device: a {friend} placeholder, never the name or number.
  expect(loop.payloadPreview).toContain("{friend}");
  expect(leaksIn([{ kind: "preview", url: "", text: loop.payloadPreview }])).toEqual([]);
  // The name was really used on the device (so the canary was exercised): the wa.me hand-off carries the number.
  expect(loop.waUrl).toContain("919999912345");

  // A reload and the resume path (/curse, /api/me) must not send it either.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your tape" })).toBeVisible({ timeout: T.long });
  // The device still knows the name (it is shown locally), which is exactly what must never be sent.
  await expect(page.getByRole("heading", { name: /Did Zq reply\?/ })).toBeVisible();

  const seen: Seen[] = [...frames];
  for (const r of requests) {
    const headers = await r.allHeaders().catch(() => r.headers());
    const body = r.postDataBuffer()?.toString("utf8") ?? "";
    seen.push({ kind: `${r.method()}`, url: r.url(), text: `${JSON.stringify(headers)}\n${body}` });
  }
  const apiCalls = seen.filter((s) => s.url.includes("/api/"));
  expect(
    apiCalls.some((s) => s.url.includes("/api/draft")),
    "the loop drafted with the AI endpoint",
  ).toBe(true);
  expect(apiCalls.length).toBeGreaterThan(5);
  const hits = leaksIn(seen);
  expect(hits, `${seen.length} requests/frames scanned`).toEqual([]);
});

test("FR-PRIV-007 /about#privacy: what leaves the phone, what the server stores, and for how long", async ({
  page,
}) => {
  // Published: the server-rendered HTML already carries the whole list (no JavaScript needed to read it).
  const res = await page.request.get("/about");
  expect(res.status()).toBe(200);
  const html = await res.text();
  for (const s of [
    'id="privacy"',
    "What leaves your phone",
    "Stays on this phone",
    "Reaches our server",
    "How long we keep things",
  ])
    expect(html, s).toContain(s);

  await page.goto("/about#privacy");
  const section = page.locator("section#privacy");
  await expect(section.getByRole("heading", { level: 2, name: "Privacy" })).toBeInViewport({
    timeout: T.long,
  });
  await expect(section.getByRole("heading", { name: "What leaves your phone" })).toBeVisible();

  // One plain entry per feature, each saying both what stays on the phone and what reaches the server.
  const entries = section.locator("ul > li").filter({ hasText: "Stays on this phone" });
  await expect(entries).toHaveCount(8);
  const features: string[] = [];
  for (const entry of await entries.all()) {
    await expect(entry).toBeVisible();
    const text = (await entry.innerText()).replace(/\s+/g, " ");
    expect(text).toMatch(/Stays on this phone: \S/);
    expect(text).toMatch(/Reaches our server: \S/);
    features.push(text.split(" Stays on this phone")[0]!.trim());
  }
  expect(features).toEqual([
    "Your ghost",
    "AI openers",
    "Passing the tape",
    "Your messages",
    "Candle links",
    "Your tape",
    "Games",
    "The Haunt",
  ]);
  // The core promise, in those words: the ghost's name stays; the server only learns a step happened.
  await expect(entries.filter({ hasText: "Your ghost" })).toContainText(
    "Their name, their number and the memory you typed.",
  );
  await expect(entries.filter({ hasText: "Your ghost" })).toContainText("Never the name.");

  // How long the server keeps what it stores.
  const keep = section
    .getByRole("heading", { name: "How long we keep things" })
    .locator("xpath=..")
    .getByRole("listitem");
  await expect(keep).toHaveCount(6);
  const periods = (await keep.allInnerTexts()).join("\n");
  for (const p of ["until you delete your Haunt", "7 days", "30 days", "90 days", "48 hours"])
    expect(periods).toContain(p);
  await expect(section.getByRole("heading", { name: "What we never do" })).toBeVisible();
  await expect(section.getByRole("heading", { name: "Deleting your data" })).toBeVisible();
});
