// Validates: FR-AI-001, FR-AI-006, FR-AI-009, FR-AI-010 | E2E-26
// The app never depends on the AI (§14): with DRAFT_MODE=mock the openers are the fixed mock set (badged "test draft");
// with DRAFT_MODE=live but no API key, the server falls back to templates labelled "offline draft"; and /demo always
// has drafts to show, badged "cached example" when they are the cached ones.
//
// Which variant can run depends on how the server under test is configured, which this suite can't change:
//  • DRAFT_MODE=mock (local dev, the default in apps/web/.env.local) → the "mock set" test runs. It also checks the
//    server's own answer (`mode` in POST /api/draft), so in CI it runs whenever the preview is in mock mode.
//  • DRAFT_MODE=live with ANTHROPIC_API_KEY empty → the "no key → offline draft" test runs. It is skipped unless the
//    runner's environment says exactly that (DRAFT_MODE=live and no key), because the runner can't see whether a
//    remote server has a key, and a keyed server would (correctly) answer with real drafts. To exercise it locally,
//    start the dev server with `DRAFT_MODE=live ANTHROPIC_API_KEY= next dev` and run with the same two variables set.
//  • The /demo check runs unless the server is drafting live (then /demo shows real drafts, not cached ones).
// DRAFT_MODE / ANTHROPIC_API_KEY are read from the environment or apps/web/.env.local (where a local server reads them).
// FR-AI-001 (any mode): naming the ghost and picking the chips leads to exactly one POST /api/draft that carries those
// chips (and nothing that names the ghost) and comes back with 3 openers, shown as 3 cards.
import { acceptTape, makePass, openTape, T } from "./flows";
import {
  admin,
  cei,
  DRAFT_MODE,
  expect,
  HAS_AI_KEY,
  newPlayer,
  phoneOnly,
  rootWithPass,
  test,
  type Player,
} from "./fixtures";

phoneOnly();

// The DRAFT_MODE=mock set (FR-AI-009, packages/copy opener-validator MOCK.en), with {friend} as sent by the server.
const MOCK_EN = [
  "Hey {friend}, I was thinking about you today and realised how long it's been. How are things with you?",
  "Okay, I've officially been the worst at keeping in touch 😅 How's life treating you these days?",
  "A random memory popped up today and it made me smile. It's been way too long. What have you been up to?",
];

/** A node at the draft step (ghost named) and the draft API's answer for it. */
async function draftFor(p: Player) {
  const root = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
  const nodeId = root.body.node.id as string;
  await p.call("POST", "/api/curse/pass", { nodeId, clientEventId: cei() });
  for (const event of ["warm", "summon"])
    await p.call("POST", "/api/curse/advance", { nodeId, event, clientEventId: cei() });
  return p.call("POST", "/api/draft", {
    nodeId,
    lang: "en",
    vibe: "warm",
    howWeKnew: "college",
    gap: "1-3y",
    includeCandleLink: false,
  });
}

/** Run the curse UI to the draft cards; returns the cards' text. */
async function draftCardsInUi(page: import("@playwright/test").Page): Promise<string[]> {
  const link = await rootWithPass(await newPlayer());
  await openTape(page, link.url);
  await acceptTape(page);
  await page.waitForURL("**/curse", { timeout: T.long });
  await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
    timeout: T.long,
  });
  await page.getByLabel(/Your first name/).fill("Aioffsender");
  await page.getByLabel(/Who are you passing it to/).fill("Aiofflabel");
  await makePass(page, 1);
  await page.getByTestId("i-passed-it").click();
  await page.getByRole("checkbox", { name: "They haven't asked me to stay away." }).check();
  await page.getByLabel("Their first name").fill("Quorra Testghost");
  await page.getByTestId("ghost-next").click();
  await page.getByTestId("draft-write").click({ timeout: T.short });
  await expect(page.getByTestId("draft-card")).toHaveCount(3, { timeout: 30_000 });
  return page.getByTestId("draft-card").allInnerTexts();
}

test("FR-AI-001 a named ghost + picked chips → one POST /api/draft for 3 openers with exactly those chips", async ({
  page,
}) => {
  const link = await rootWithPass(await newPlayer());
  await openTape(page, link.url);
  await acceptTape(page);
  await page.waitForURL("**/curse", { timeout: T.long });
  await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
    timeout: T.long,
  });
  await makePass(page, 1);
  await page.getByTestId("i-passed-it").click();

  // Name the ghost and pick a memory hint.
  await page.getByRole("checkbox", { name: "They haven't asked me to stay away." }).check();
  await page.getByLabel("Their first name").fill("Quillon Testghost");
  await page.getByRole("button", { name: "late-night chai" }).click();
  const drafts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname === "/api/draft")
      drafts.push(r.postData() ?? "");
  });
  await page.getByTestId("ghost-next").click();
  await expect(page.getByRole("heading", { name: "Three ways to start" })).toBeVisible({
    timeout: T.short,
  });
  // Nothing is requested until the chips are picked and the player asks.
  expect(drafts).toEqual([]);

  // Language and tone are VCR slide switches (radios named by the language and the tone word, brief §6 /curse 3);
  // how you know them and how long it's been stay chips.
  for (const name of ["Hinglish", "funny"]) {
    const option = page.getByRole("radio", { name, exact: true });
    await option.check({ force: true }); // the input sits under the switch's label
    await expect(option).toBeChecked();
  }
  for (const name of ["Hostel", "3–10 years"]) {
    const chip = page.getByRole("button", { name, exact: true });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  }
  const answer = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/draft",
  );
  await page.getByTestId("draft-write").click();
  const res = await answer;
  expect(res.status()).toBe(200);

  const body = JSON.parse(res.request().postData() ?? "{}");
  expect(body).toMatchObject({
    lang: "hinglish",
    vibe: "funny",
    howWeKnew: "hostel",
    gap: "3-10y",
    includeCandleLink: false,
  });
  expect(body.nodeId).toMatch(/^[0-9a-f-]{36}$/);
  expect(body.memory).toContain("late-night chai");
  for (const k of Object.keys(body))
    expect(["nodeId", "lang", "vibe", "howWeKnew", "gap", "memory", "includeCandleLink"]).toContain(
      k,
    );
  expect(JSON.stringify(body)).not.toMatch(/Quillon|Testghost/i);
  // The ghost was named first: the server has the tape at "summoned".
  const { data: node } = await admin().from("nodes").select("state").eq("id", body.nodeId).single();
  expect(node!.state).toBe("summoned");

  const out = await res.json();
  expect(out.openers).toHaveLength(3);
  await expect(page.getByTestId("draft-card")).toHaveCount(3, { timeout: 30_000 });
  expect(drafts, "one request for the three openers").toHaveLength(1);
});

test("E2E-26 DRAFT_MODE=mock: the openers are the fixed mock set, badged as test drafts", async ({
  page,
}) => {
  const r = await draftFor(await newPlayer());
  expect(r.status).toBe(200);
  test.skip(
    r.body.mode !== "mock",
    `the server under test answers mode=${r.body.mode} (DRAFT_MODE=${DRAFT_MODE || "unknown here"})`,
  );
  expect(r.body.mode).toBe("mock");
  expect(r.body.openers.map((o: { text: string }) => o.text)).toEqual(MOCK_EN);
  expect(r.body.openers.every((o: { source: string }) => o.source === "mock")).toBe(true);

  const cards = await draftCardsInUi(page);
  // {friend} is restored on the device with the local first name; the rest is the mock text.
  expect(cards[0]).toContain("Hey Quorra, I was thinking about you today");
  expect(cards[1]).toContain("Okay, I've officially been the worst at keeping in touch");
  expect(cards[2]).toContain("A random memory popped up today and it made me smile.");
  for (const c of cards) expect(c).toContain("test draft");
});

test("E2E-26 no AI key: templates labelled 'offline draft'", async ({ page }) => {
  // Skipped unless the server runs DRAFT_MODE=live without ANTHROPIC_API_KEY: that is the only configuration where the
  // "no key" fallback is reachable, and the suite can't reconfigure a running server (see the header).
  test.skip(
    !(DRAFT_MODE === "live" && !HAS_AI_KEY),
    "needs a server with DRAFT_MODE=live and no ANTHROPIC_API_KEY",
  );
  const r = await draftFor(await newPlayer());
  expect(r.status).toBe(200);
  expect(r.body.mode).toBe("template");
  expect(r.body.openers).toHaveLength(3);
  expect(r.body.openers.every((o: { source: string }) => o.source === "template")).toBe(true);

  const cards = await draftCardsInUi(page);
  for (const c of cards) expect(c).toContain("offline draft");
  await expect(
    page.getByText("The drafting helper is resting. Here are some starters."),
  ).toBeVisible();
});

test("E2E-26 /demo drafts are headed OFFLINE DRAFTS when the AI isn't live", async ({ page }) => {
  const probe = await draftFor(await newPlayer());
  test.skip(probe.body?.mode === "live", "the server drafts live: /demo shows real drafts");
  await page.goto("/demo");
  await expect(page.getByTestId("demo-tape").first()).toBeVisible({ timeout: T.long });
  // Fast-forward with the beat's own controls: Next ▶ (cold open) → Accept → Draft.
  await page.getByTestId("demo-next").click();
  await page.getByRole("button", { name: "Accept the tape" }).click({ timeout: T.short });
  await page.getByRole("button", { name: "Draft", exact: true }).click({ timeout: T.short });
  await expect(page.getByTestId("draft-card")).toHaveCount(3, { timeout: T.short });
  // spec decision #64: the receipt's OFFLINE DRAFTS header replaced the "cached example" badge (same test id).
  await expect(page.getByTestId("cached-badge")).toHaveText(/OFFLINE DRAFTS/);
  // What "left the browser" uses the placeholder, never the demo name.
  const preview = (await page.getByTestId("payload-preview").innerText()) ?? "";
  expect(preview).toContain("{friend}");
  expect(preview).not.toMatch(/Riya/);
});
