// Validates: E2E-21
// Offline shell (§17.2 offline states, §10.1 C3): after a first visit, /haunt opens without a network, shows the
// candles this phone remembers with the offline banner, and every write action is disabled with a message.
//
// Two ways to be offline, picked at run time:
//  • production build (a Vercel preview / `next start`): the service worker is registered, so the context really goes
//    offline and /haunt is served from the SW cache;
//  • `next dev` (no service worker by design): the page shell still comes from the server, every /api/* request fails
//    as it would offline, and the browser is then switched offline so the banner shows.
import { candleBands, T } from "./flows";
import { bondPlayers, expect, hauntPlayer, newContext, phoneOnly, sleep, test } from "./fixtures";

phoneOnly();
test.use({ serviceWorkers: "allow" });

test("E2E-21 /haunt loads offline with cached candles, the offline banner and writes disabled", async ({
  browser,
}) => {
  const a = await hauntPlayer("offa", { displayName: "Offlineghost" });
  const b = await hauntPlayer("offb", { displayName: "Cachedone" });
  const c = await hauntPlayer("offc", { displayName: "Cachedtwo" });
  await bondPlayers(a, b);
  await bondPlayers(a, c);

  const ctx = await newContext(browser, { player: a, serviceWorkers: "allow" });
  const page = await ctx.newPage();
  // First visit, online: the candles are fetched and remembered on this phone (IndexedDB).
  await page.goto("/haunt");
  await expect(page.getByRole("heading", { name: "Your candles" })).toBeVisible({
    timeout: T.long,
  });
  expect(await candleBands(page)).toHaveLength(2);
  await expect(page.getByRole("button", { name: "Make my link" })).toBeEnabled();
  await sleep(1000);

  const hasSw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const reg = await Promise.race([
      navigator.serviceWorker.getRegistration(),
      new Promise<undefined>((r) => setTimeout(() => r(undefined), 3000)),
    ]);
    return Boolean(reg);
  });
  test
    .info()
    .annotations.push({
      type: "offline mode",
      description: hasSw ? "service worker" : "dev server (API unreachable)",
    });

  if (hasSw) {
    // A second online visit goes through the worker, which caches the page and its assets.
    await page
      .waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30_000 })
      .catch(() => page.reload());
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your candles" })).toBeVisible({
      timeout: T.long,
    });
    await sleep(1000);
    await ctx.setOffline(true);
    await page.reload();
  } else {
    await ctx.route("**/api/**", (r) => r.abort("internetdisconnected"));
    await page.reload();
    await expect(page.getByText("Showing what this phone remembers")).toBeVisible({
      timeout: T.long,
    });
    await ctx.setOffline(true);
  }

  await expect(page.getByText("Showing what this phone remembers")).toBeVisible({
    timeout: T.long,
  });
  await expect(
    page.getByText("Relight, play and replies come back when you're online."),
  ).toBeVisible();
  await expect(
    page.getByText(
      "You're offline. The tape still plays; anything that needs the internet waits until you're back.",
    ),
  ).toBeVisible();
  // Cached candles, by name.
  expect(await candleBands(page)).toHaveLength(2);
  await expect(page.getByText(/Candle with Cachedone: /).first()).toBeAttached();
  await expect(page.getByText(/Candle with Cachedtwo: /).first()).toBeAttached();
  // Writes are disabled.
  await expect(page.getByRole("button", { name: "Make my link" })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: /Relight your candle with Cachedone/ }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: /Relight your candle with Cachedtwo/ }),
  ).toBeDisabled();

  // Back online: the banner goes and actions come back.
  await ctx.setOffline(false);
  await ctx.unroute("**/api/**").catch(() => undefined);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your candles" })).toBeVisible({
    timeout: T.long,
  });
  await expect(page.getByText("Showing what this phone remembers")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Make my link" })).toBeEnabled();
  await ctx.close();
});
