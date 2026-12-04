// Validates: FR-DEMO-001, FR-DEMO-003, FR-DEMO-005, FR-DEMO-006 | E2E-02, E2E-03
// Guard G5: the /demo path in ≤ 60 s with the §17.3 per-beat budgets, at 1280×800 by keyboard (E2E-02, Desktop
// Chrome) and at 390×844 by taps (E2E-03, phone projects). Every run appends its timings to docs/demo-path.jsonl and
// saves one screenshot per beat to docs/shots/latest/. It also checks the demo's privacy promise (the draft request
// carries {friend}, never "Riya"), that the Demo Ghost game makes no room requests, and that demo data stays out of
// the public counts.
//
// FR-DEMO-003 (as changed by spec decision #63): one SCREENER COPY sticker per demo object (the demo tape on every
// chapter; the demo Haunt's shelf, wall and summon) instead of per-element DEMO badges, and DEMO GHOST · bot next to
// every Kavya label (in /demo and in the Kavya arcade room). FR-DEMO-006: the whole path still completes with the
// drafting endpoint unreachable (OFFLINE DRAFTS, spec decision #64) and no Realtime connection possible (the Spread
// is a fetched snapshot).
//
// Beat timings measure the app, not a human: each starts when the visitor can act and ends when the next beat is ready.
// The cold open no longer auto-advances (spec decision #65): the run inserts the tape and presses SKIP once the
// odometer has rolled, as a visitor would.
import type { Page, Request, TestInfo } from "@playwright/test";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { admin, BASE_URL, expect, LOCAL_APP, pageErrors, ROOT, stats, test } from "./fixtures";
import { checkAge, T as FLOW_T } from "./flows";

const T_LONG = FLOW_T.long;

/**
 * §17.3 budgets (ms), re-derived for the screener (spec decision #65). `cold` runs from navigation to the rules: the
 * first frame (≤ 1.5 s), INSERT TAPE, the odometer roll (H1 1300–1900 ms) and SKIP. `send` holds the pretend share
 * sheet for 2.2 s (≥ 2 s, brief §5 H2) and plays H2 (2.4 s) before the game; the 5-lift screenshot is subtracted.
 * The sum of the beat budgets stays under the 60 s total.
 */
const BUDGET = {
  firstFrame: 1500,
  cold: 6000,
  rules: 4000,
  ghost: 6000,
  drafts: 6000,
  send: 7500,
  game: 15000,
  spread: 10000,
  haunt: 5000,
  total: 60000,
} as const;
type Beat = keyof typeof BUDGET;
const SHOTS = join(ROOT, "docs/shots/latest");
const JSONL = join(ROOT, "docs/demo-path.jsonl");

type Mode = "keyboard" | "taps";

async function runDemo(page: Page, info: TestInfo, scenario: "E2E-02" | "E2E-03", mode: Mode) {
  mkdirSync(SHOTS, { recursive: true });
  const requests: Request[] = [];
  page.on("request", (r) => requests.push(r));
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const vp = page.viewportSize()!;
  const tag = `${scenario.toLowerCase()}-${vp.width}x${vp.height}`;
  let shotMs = 0;
  const shot = async (n: string) => {
    const s = Date.now();
    // let entrance animations (slips slide in over 300 ms) settle; counted in shotMs, not in any beat budget
    if (n !== "5-lift") await page.waitForTimeout(400);
    await page.screenshot({ path: join(SHOTS, `${tag}-${n}.png`) });
    shotMs += Date.now() - s;
  };
  const beatIs = (b: string, timeout = 20_000) =>
    page.locator(`[data-demo-beat="${b}"]`).first().waitFor({ timeout });
  const focusIs = (testId: string) =>
    page.waitForFunction(
      (id) => document.activeElement?.getAttribute("data-testid") === id,
      testId,
      { timeout: 15_000 },
    );
  const T: Partial<Record<Beat, number>> = {};

  // Warm a local dev server's compile so the first frame measures the page, not webpack.
  if (LOCAL_APP) await fetch(`${BASE_URL}/demo`).catch(() => undefined);
  const before = await stats();

  const t0 = Date.now();
  await page.goto("/demo", { waitUntil: "commit" });
  // .first(): while the streamed HTML is swapped for the hydrated tree, two copies can exist for a moment.
  await page.getByTestId("demo-tape").first().waitFor({ state: "visible", timeout: 15_000 });
  T.firstFrame = Date.now() - t0;
  await expect(
    page.getByText("SOMEONE PASSED YOU A TAPE.", { exact: false }).first(),
  ).toBeVisible();
  // One progress system (spec decision #65): the sleeve's chapter list on a laptop, the tape counter on a phone.
  if (vp.width >= 1024) {
    await expect(page.getByTestId("demo-chapters")).toBeVisible();
    await expect(page.getByTestId("demo-chapters").locator('[aria-current="step"]')).toContainText("Cold open");
  } else await expect(page.getByTestId("demo-progress")).toContainText("Chapter 1 of 8");
  await shot("1-cold");

  // Insert the tape (no timer runs before the tap), let the counter roll, then SKIP to the rules.
  const insert = page.getByRole("button", { name: "INSERT TAPE" });
  if (mode === "keyboard") {
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "INSERT TAPE", null, {
      timeout: 10_000,
    });
    await page.keyboard.press("Enter");
  } else await insert.click();
  await page.locator('[data-testid="demo-tape"] [data-phase="playing"]').waitFor({ timeout: 5_000 });
  await page.locator('[data-testid="tape-odometer"][data-value="1"]').waitFor({ timeout: 5_000 });
  if (mode === "keyboard") {
    // Focus moved to the player region on INSERT TAPE; SKIP is the next stop.
    await page.keyboard.press("Tab");
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Skip", null, {
      timeout: 5_000,
    });
    await page.keyboard.press("Enter");
  } else await page.getByRole("button", { name: "Skip" }).click();

  await beatIs("rules", 10_000);
  T.cold = Date.now() - t0;
  await shot("2-rules");
  let s = Date.now();
  if (mode === "keyboard") await page.keyboard.press("Enter");
  else await page.getByRole("button", { name: "Accept the tape" }).click();
  await beatIs("ghost");
  T.rules = Date.now() - s;
  await expect(page.getByRole("textbox").first()).toHaveValue("Riya");
  await shot("3-ghost");

  // Your ghost → Draft.
  s = Date.now();
  if (mode === "keyboard") await page.keyboard.press("Enter");
  else await page.getByRole("button", { name: "Draft", exact: true }).click();
  await beatIs("drafts");
  T.ghost = Date.now() - s;
  // AI openers: three drafts and the payload preview.
  s = Date.now();
  await expect(page.getByTestId("draft-card")).toHaveCount(3, { timeout: 15_000 });
  await expect(page.getByTestId("payload-preview")).toBeVisible();
  T.drafts = Date.now() - s;
  const preview = await page.getByTestId("payload-preview").innerText();
  const cachedBadge = await page.getByTestId("cached-badge").isVisible();
  await shot("4-drafts");

  // Send and lift.
  s = Date.now();
  if (mode === "keyboard") await page.keyboard.press("Enter");
  else await page.getByRole("button", { name: "Use this one" }).first().click();
  await beatIs("send");
  if (mode === "keyboard") await page.keyboard.press("Enter");
  else await page.getByRole("button", { name: "Send (demo)" }).click();
  await page.getByTestId("wa-sim").waitFor({ state: "visible", timeout: 10_000 });
  const sent = page.getByRole("button", { name: "I sent it" });
  await sent.waitFor({ state: "visible", timeout: 10_000 });
  if (mode === "keyboard") {
    await page.waitForFunction(
      () => document.activeElement?.textContent?.includes("I sent it"),
      null,
      { timeout: 10_000 },
    );
    await page.keyboard.press("Enter");
  } else await sent.click();
  // Mid-lift (H2): the warm world has opened (900 ms); the shot lands in the 1.3–1.9 s window.
  await page.locator('[data-lift="warm"], [data-lift="lifted"]').first().waitFor({ timeout: 5_000 });
  await page.waitForTimeout(400);
  const liftShotFrom = shotMs;
  await shot("5-lift");
  await beatIs("game");
  T.send = Date.now() - s - (shotMs - liftShotFrom);

  // A game vs Kavya (DEMO GHOST · bot): pick the fib, the reveal, "Tell me more".
  s = Date.now();
  await expect(page.getByText("Which one is Kavya's fib?")).toBeVisible({ timeout: 15_000 });
  await shot("5-game");
  if (mode === "keyboard") await page.keyboard.press("1");
  else await page.locator('[data-demo-beat="game"] ol button').first().click();
  await expect(page.getByRole("link", { name: /Tell me more/ }).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId("kavya-fib")).toBeVisible();
  T.game = Date.now() - s;
  await expect(page.getByText(/DEMO GHOST/).first()).toBeVisible();
  await shot("6-reveal");

  // The Spread.
  s = Date.now();
  if (mode === "keyboard") {
    await focusIs("demo-next");
    await page.keyboard.press("Enter");
  } else await page.getByTestId("demo-next").click();
  await beatIs("spread");
  await page.locator('[data-flown="1"]').waitFor({ timeout: 15_000 });
  T.spread = Date.now() - s;
  await expect(page.getByText(/as of \d\d:\d\d/).first()).toBeVisible();
  await shot("7-spread");

  // The Haunt peek and the final card.
  s = Date.now();
  if (mode === "keyboard") {
    await focusIs("demo-next");
    await page.keyboard.press("Enter");
  } else await page.getByTestId("demo-next").click();
  await beatIs("haunt");
  const cta = page.getByRole("button", { name: "Curse a real friend" }).filter({ visible: true });
  await cta.first().waitFor({ state: "visible", timeout: 10_000 });
  T.haunt = Date.now() - s;
  T.total = Date.now() - t0 - shotMs;
  await expect(page.getByTestId("haunt-peek")).toBeVisible();
  await shot("8-haunt");
  if (mode === "keyboard") {
    // The CTA is reachable from the keyboard: Next ▶ moves focus to it.
    await focusIs("demo-next").catch(() => undefined);
    await page.getByTestId("demo-next").focus();
    await page.keyboard.press("Enter");
    await expect(cta.first()).toBeFocused();
  }
  await page
    .getByTestId("demo-final")
    .filter({ visible: true })
    .getByRole("button", { name: "Behind the tape" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shot("9-behind");
  await page.keyboard.press("Escape");

  // ---- record (before asserting, so a slow run is still on file) ----------------------------------------------------
  const over = (Object.keys(BUDGET) as Beat[]).filter(
    (k) => T[k] !== undefined && T[k]! > BUDGET[k],
  );
  const line = {
    at: new Date().toISOString(),
    scenario,
    project: info.project.name,
    viewport: `${vp.width}x${vp.height}`,
    mode,
    baseURL: BASE_URL,
    timingsMs: T,
    budgetsMs: BUDGET,
    screenshotMs: shotMs,
    overBudget: over,
    cachedDrafts: cachedBadge,
    ok: over.length === 0,
  };
  mkdirSync(join(ROOT, "docs"), { recursive: true });
  appendFileSync(JSONL, JSON.stringify(line) + "\n");
  await info.attach("demo-timings.json", {
    body: JSON.stringify(line, null, 2),
    contentType: "application/json",
  });

  // ---- assertions ---------------------------------------------------------------------------------------------------
  for (const k of Object.keys(BUDGET) as Beat[])
    expect.soft(T[k], `${k} ≤ ${BUDGET[k]} ms`).toBeLessThanOrEqual(BUDGET[k]);
  // Privacy: the draft request and the preview carry {friend}; "Riya" never leaves the browser.
  expect(preview).toContain("{friend}");
  expect(preview).not.toMatch(/riya/i);
  const drafts = requests.filter(
    (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/draft",
  );
  expect(drafts.length).toBeLessThanOrEqual(1);
  for (const d of drafts) expect(d.postData() ?? "").toContain("{friend}");
  const leaks = requests
    .filter((r) => /riya/i.test(`${r.url()}\n${r.postData() ?? ""}`))
    .map((r) => r.url());
  expect(leaks).toEqual([]);
  // The Demo Ghost game is client-only.
  expect(
    requests.filter((r) => new URL(r.url()).pathname.startsWith("/api/rooms")).map((r) => r.url()),
  ).toEqual([]);
  expect(errors).toEqual([]);
  // Demo data never enters public counts (exact only when nothing else runs in parallel).
  if (info.config.workers === 1) {
    const after = await stats();
    for (const k of ["cursed", "reachedOut", "lifted"] as const)
      expect(after[k], `${k} unchanged by the demo`).toBe(before[k]);
  }
  return line;
}

test.describe("E2E-02 demo path at 1280×800 (keyboard)", () => {
  test.skip(({ isMobile }) => isMobile, "laptop scenario: runs on the Desktop Chrome project");
  test.use({ viewport: { width: 1280, height: 800 } });
  test("the 60-second demo, beat by beat, within budget", async ({ page }, info) => {
    await runDemo(page, info, "E2E-02", "keyboard");
  });
});

test.describe("E2E-03 demo path at 390×844 (taps)", () => {
  test.skip(
    ({ isMobile }) => !isMobile,
    "phone scenario: runs on the Pixel 7 / iPhone 14 projects",
  );
  test.use({ viewport: { width: 390, height: 844 } });
  test("the 60-second demo on a phone, within budget", async ({ page }, info) => {
    await runDemo(page, info, "E2E-03", "taps");
  });
});

test.describe("FR-DEMO-005 Curse a real friend (laptop)", () => {
  test.skip(({ isMobile }) => isMobile, "laptop scenario: runs on the Desktop Chrome project");
  test.use({ viewport: { width: 1280, height: 800 } });
  test("the end card starts a real root tape, not a demo node, and opens it", async ({ page }) => {
    const errors = pageErrors(page);
    const isPost = (path: string) => (r: { request(): Request; url(): string }) =>
      r.request().method() === "POST" && new URL(r.url()).pathname === path;
    const beatIs = (b: string) => page.locator(`[data-demo-beat="${b}"]`).first().waitFor({ timeout: 20_000 });

    await page.goto("/demo");
    await page.getByTestId("demo-next").first().click();
    await beatIs("rules");
    const demoRes = page.waitForResponse(isPost("/api/curse/demo"));
    await page.getByRole("button", { name: "Accept the tape" }).click();
    await beatIs("ghost");
    const demoNode = (await (await demoRes).json()).node as { id: string; isDemo: boolean };
    expect(demoNode.isDemo).toBe(true);
    // Straight through the beats with Next ▶ (each beat has one).
    for (const b of ["drafts", "send", "game", "spread", "haunt"]) {
      await page.getByTestId("demo-next").first().click();
      await beatIs(b);
    }

    const rootRes = page.waitForResponse(isPost("/api/curse/root"));
    await page.getByTestId("demo-real-tape").filter({ visible: true }).click();
    // 18+ once per device: a fresh browser is asked here (the demo's own acceptance never counts for a real tape).
    await checkAge(page);
    await page.getByRole("button", { name: "Start the tape" }).filter({ visible: true }).click();
    const root = await rootRes;
    expect(root.status()).toBe(200);
    const node = (await root.json()).node as { id: string; edge: string; isDemo: boolean; parentId: string | null };
    expect(node).toMatchObject({ edge: "root", isDemo: false, parentId: null });
    await page.waitForURL(/\/curse$/, { timeout: 15_000 });

    // In the database: a normal root, and this run's demo node is no longer running (lifted by "Next", or retired).
    const { data } = await admin().from("nodes").select("id, edge, is_demo, state").in("id", [node.id, demoNode.id]);
    const rows = new Map((data ?? []).map((r) => [r.id as string, r]));
    expect(rows.get(node.id)).toMatchObject({ edge: "root", is_demo: false, state: "received" });
    expect(rows.get(demoNode.id)?.is_demo).toBe(true);
    expect(["lifted", "broken"]).toContain(rows.get(demoNode.id)?.state);
    expect(errors).toEqual([]);
  });
});

const BEATS = ["cold", "rules", "ghost", "drafts", "send", "game", "spread", "haunt"] as const;
const beatReady = (page: Page, b: string) =>
  page.locator(`[data-demo-beat="${b}"]`).first().waitFor({ timeout: 20_000 });

/**
 * Every visible label that names the bot (a text node that is just "Kavya" / "@kavya_demo") and whether a visible
 * DEMO GHOST · bot badge sits right next to it (in the label's element, the small block that holds it, or the same
 * spine label on a Haunt shelf row).
 */
function kavyaLabels(page: Page, scope: string) {
  return page.evaluate((sel) => {
    const out: { text: string; badged: boolean }[] = [];
    for (const root of document.querySelectorAll(sel)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent?.trim() ?? "";
        const parent = n.parentElement;
        if (!/^@?kavya(_demo)?$/i.test(text) || !parent || parent.getClientRects().length === 0)
          continue;
        // the label's element, the small block that holds it, or (a Haunt shelf row) the same spine label paper
        const near = [parent, parent.parentElement, parent.closest<HTMLElement>("[data-spine] .paper")].filter(
          (el): el is HTMLElement => Boolean(el),
        );
        const badge = near
          .flatMap((el) => [...el.querySelectorAll("span")])
          .find((el) => /^DEMO GHOST/.test(el.textContent ?? ""));
        const r = badge?.getBoundingClientRect();
        out.push({ text, badged: Boolean(badge && r && r.width > 20 && r.height > 5) });
      }
    }
    return out;
  }, scope);
}

test.describe("FR-DEMO-003 every bot and demo element is badged", () => {
  // Changed on purpose by spec decision #63: one SCREENER COPY sticker per demo object instead of a DEMO badge on every
  // element; the Kavya-label check is unchanged.
  test("/demo: one SCREENER COPY per demo object on every chapter, DEMO GHOST · bot on every Kavya label", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await page.goto("/demo");
    const laptop = (page.viewportSize()?.width ?? 0) >= 1024;
    const stage = page.getByTestId("demo-stage");
    for (const [i, beat] of BEATS.entries()) {
      await beatReady(page, beat);
      // the single progress system names the chapter
      if (laptop)
        await expect(page.getByTestId("demo-chapters").locator("li").nth(i)).toHaveAttribute("aria-current", "step");
      else await expect(page.getByTestId("demo-progress")).toContainText(`Chapter ${i + 1} of 8`);
      // the demo tape: exactly one visible SCREENER COPY on the stage outside the Haunt peek
      const tapeStickers = stage.locator("header").getByTestId("screener-copy");
      await expect(tapeStickers, `SCREENER COPY on chapter ${beat}`).toHaveCount(1);
      await expect(tapeStickers).toBeVisible();
      await expect(tapeStickers).toHaveText("SCREENER COPY");
      // no per-element DEMO badges anywhere
      await expect(page.getByText("DEMO", { exact: true })).toHaveCount(0);

      if (beat === "game") {
        await expect(page.getByText("Which one is Kavya's fib?")).toBeVisible({ timeout: 15_000 });
        const labels = await kavyaLabels(page, '[data-demo-beat="game"]');
        expect(labels.length, "Kavya is named in the game beat").toBeGreaterThanOrEqual(2);
        expect(
          labels.filter((l) => !l.badged),
          JSON.stringify(labels),
        ).toEqual([]);
      }
      if (beat === "haunt") {
        const peek = page.getByTestId("haunt-peek");
        await expect(peek).toBeVisible();
        // the demo Haunt's three objects: the shelf, the wall, the summon, one sticker each
        const objects = peek.locator("[data-demo-object]");
        await expect(objects).toHaveCount(3);
        for (const obj of await objects.all()) {
          const sticker = obj.getByTestId("screener-copy");
          await expect(sticker, (await obj.getAttribute("data-demo-object")) ?? "").toHaveCount(1);
          await expect(sticker).toBeVisible();
        }
        const rows = peek.locator('section[aria-labelledby="demo-bonds-title"] li');
        await expect(rows).toHaveCount(5);
        // Kavya's row carries the bot text word for word (no stray punctuation, no CSS upper-casing of "bot")
        const kavyaRow = rows.filter({ hasText: "Kavya" });
        await expect(kavyaRow).toHaveCount(1);
        expect((await kavyaRow.innerText()).replace(/\s+/g, " ")).toContain("DEMO GHOST · bot");
        const labels = await kavyaLabels(page, '[data-testid="haunt-peek"]');
        expect(
          labels.filter((l) => !l.badged),
          JSON.stringify(labels),
        ).toEqual([]);
      }
      if (beat === "cold") {
        // no timer before the tap: still the cold open after 6 s untouched
        await page.waitForTimeout(6_000);
        await expect(page.locator('[data-demo-beat="cold"]')).toHaveCount(1);
      }
      if (i < BEATS.length - 1) await page.getByTestId("demo-next").click();
    }
    expect(errors).toEqual([]);
  });

  test("the Kavya arcade room: DEMO GHOST · bot on the room and on every Kavya label", async ({
    page,
  }) => {
    for (const kind of ["coffin_drop", "since_we_last_spoke"]) {
      await page.goto(`/arcade/kavya/${kind}`);
      await expect(page.getByText("DEMO GHOST").first()).toBeVisible({ timeout: T_LONG });
      expect(await page.title()).toMatch(/Kavya \(DEMO GHOST · bot\)/);
      const labels = await kavyaLabels(page, "body");
      expect(labels.length, `Kavya is named in ${kind}`).toBeGreaterThan(0);
      expect(
        labels.filter((l) => !l.badged),
        `${kind}: ${JSON.stringify(labels)}`,
      ).toEqual([]);
    }
  });
});

test.describe("FR-DEMO-006 the demo path with AI off and Realtime off", () => {
  test("offline drafts, a snapshot Spread, and the path still reaches the end card", async ({
    page,
    context,
  }) => {
    const errors = pageErrors(page);
    // AI off: the drafting endpoint can't be reached at all.
    await context.route("**/api/draft", (route) => route.abort("failed"));
    // Realtime off: every WebSocket to the Realtime server is closed at once.
    await context.routeWebSocket(/\/realtime\/v1\//, (ws) => ws.close());
    const gets: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "GET") gets.push(new URL(r.url()).pathname);
    });

    await page.goto("/demo");
    for (const beat of BEATS) {
      await beatReady(page, beat);
      if (beat === "drafts") {
        await expect(page.getByTestId("draft-card")).toHaveCount(3, { timeout: 15_000 });
        // spec decision #64: the receipt's OFFLINE DRAFTS header, only when the drafts are offline.
        await expect(page.getByTestId("cached-badge")).toHaveText(/OFFLINE DRAFTS/);
        await expect(page.getByTestId("payload-preview")).toContainText("{friend}");
      }
      if (beat === "game")
        await expect(page.getByText("Which one is Kavya's fib?")).toBeVisible({ timeout: 15_000 });
      if (beat === "spread") {
        await page.locator('[data-flown="1"]').waitFor({ timeout: 15_000 });
        await expect(page.getByText(/as of \d\d:\d\d/).first()).toBeVisible();
      }
      if (beat === "haunt") {
        await expect(page.getByTestId("haunt-peek")).toBeVisible();
        await expect(
          page
            .getByRole("button", { name: "Curse a real friend" })
            .filter({ visible: true })
            .first(),
        ).toBeVisible();
        break;
      }
      await page.getByTestId("demo-next").first().click();
    }
    // The Spread beat read its data over plain HTTP (no live channel needed).
    expect(gets).toContain("/api/chain");
    expect(gets).toContain("/api/stats");
    expect(errors).toEqual([]);
  });
});
