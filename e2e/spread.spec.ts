// Validates: FR-SPREAD-008, FR-SPREAD-009 | E2E-24
// The Spread on a 1440×900 screen: TV mode (?tv=1) drops all chrome and controls and shows a QR code to the 60-second
// demo; with the Realtime websocket failing, the page falls back to polling and says so ("live-ish" + the banner).
// TV mode follows the newest growing tip: the stage exposes the key the camera last flew to as `data-focus-key`.
import { T } from "./flows";
import { BASE_URL, cei, desktopOnly, expect, hauntPlayer, newContext, newPlayer, test } from "./fixtures";

desktopOnly({ width: 1440, height: 900 });

test("E2E-24 TV mode hides the chrome and shows the QR to /demo", async ({ browser }) => {
  // A Haunt holder normally gets the app chrome (left rail / tab bar), so its absence in TV mode means something.
  const p = await hauntPlayer("sprtv");
  const page = await (await newContext(browser, { player: p })).newPage();

  await page.goto("/spread");
  await expect(page.locator("canvas[role=img]")).toBeVisible({ timeout: T.long });
  await expect(page.getByRole("navigation", { name: "Main" }).first()).toBeAttached({
    timeout: T.long,
  });
  await expect(page.getByRole("link", { name: /TV mode/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /REWIND/ })).toBeVisible();

  await page.goto("/spread?tv=1");
  const qr = page.getByTestId("tv-qr");
  await expect(qr).toBeVisible({ timeout: T.long });
  expect(await qr.getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
  const alt = (await qr.getAttribute("alt")) ?? "";
  expect(alt).toMatch(/^QR code: /);
  expect(new URL(alt.replace(/^QR code: /, ""), BASE_URL).pathname).toBe("/demo");
  await expect(page.getByText("Try the 60-second demo")).toBeVisible();
  // No chrome and no controls; only a quiet way out.
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /REWIND/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /List view/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Exit TV mode" })).toBeAttached();
  await expect(page.locator("canvas[role=img]")).toBeVisible();
  // The canvas fills the screen.
  const box = await page.locator("canvas[role=img]").boundingBox();
  expect(box!.height).toBeGreaterThan(800);
  await page.context().close();
});

test("E2E-24 TV mode follows the newest tip", async ({ browser }) => {
  // Make sure there is a real (non-demo) tip before the page opens.
  const first = await newPlayer();
  expect((await first.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).status).toBe(200);

  const page = await (await newContext(browser)).newPage();
  await page.goto("/spread?tv=1");
  const stage = page.getByTestId("spread-stage");
  await expect(stage).toHaveAttribute("data-focus-key", /\S/, { timeout: T.long });
  const before = await stage.getAttribute("data-focus-key");

  // A newer curse anywhere becomes the tip; the camera moves on. (Other workers may add newer ones too, so the
  // assertion is "the focus moved", not "the focus is exactly this node".)
  const later = await newPlayer();
  expect((await later.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).status).toBe(200);
  await expect
    .poll(async () => stage.getAttribute("data-focus-key"), { timeout: T.long })
    .not.toBe(before);
  await page.context().close();
});

test("E2E-24 Realtime off → polling with 'live-ish' and the banner", async ({ browser }) => {
  const ctx = await newContext(browser);
  // Every Realtime socket is refused.
  await ctx.routeWebSocket(/realtime/, (ws) => ws.close());
  const page = await ctx.newPage();
  const polls: number[] = [];
  page.on("request", (r) => {
    if (/\/api\/chain\?since=/.test(r.url())) polls.push(Date.now());
  });
  await page.goto("/spread");
  await expect(page.getByTestId("live-lost")).toHaveText(
    "Live feed lost — refreshing every few seconds",
    { timeout: 30_000 },
  );
  await expect(page.getByTestId("live-badge").filter({ visible: true }).first()).toHaveText(
    /live-ish/i,
  );
  // It keeps polling (every ~5 s).
  await expect
    .poll(() => polls.length, { timeout: 20_000, intervals: [1000] })
    .toBeGreaterThanOrEqual(2);
  const gaps = polls.slice(1).map((t, i) => t - polls[i]!);
  expect(Math.min(...gaps)).toBeGreaterThan(2500);
  // The counters still show a time stamp.
  await expect(
    page
      .getByText(/as of \d\d:\d\d/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await ctx.close();
});
