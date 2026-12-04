// Validates: FR-TAPE-005, FR-A11Y-004 | E2E-18
// Calm tape / prefers-reduced-motion across the whole loop: no animated noise canvas and no tape video, captions are
// present (in a live region), and the lift is a crossfade (opacity only, no eject/scale transforms). Also the explicit
// Calm tape preference without OS reduced motion, and a control showing the noise does animate otherwise.
import type { Page } from "@playwright/test";
import { acceptTape, canvasesStatic, runCurseLoop, T } from "./flows";
import { expect, newContext, newPlayer, phoneOnly, rootWithPass, test } from "./fixtures";

phoneOnly();

const isCalm = (page: Page) =>
  page.evaluate(() => document.documentElement.classList.contains("calm"));

/** The lift container (parent of the "Curse lifted." live region) uses opacity transitions only. */
async function liftIsCrossfade(page: Page): Promise<{ fades: number; transforms: string[] }> {
  return page.evaluate(() => {
    const live = [...document.querySelectorAll("p.sr-only[aria-live]")].find((p) =>
      p.parentElement?.querySelector("svg, canvas"),
    );
    const box = live?.parentElement;
    if (!box) return { fades: -1, transforms: ["no lift container"] };
    const els = [...box.querySelectorAll<HTMLElement>("*")];
    return {
      fades: els.filter((e) => /transition-opacity/.test(e.className.toString())).length,
      // identity transforms (e.g. a resting flame at scale(1, 1)) and the fixed seeded tilt of a paper object or
      // stamp (`rotate(var(--r))`, `rotate(1.2deg)`, brief §2.3) are not motion
      transforms: els
        .map((e) => e.style.transform)
        .filter(
          (t) =>
            t &&
            !/^(none|scale\(1(, ?1)?\)|translate(Y|X)?\(0(px)?(, ?0(px)?)?\)|rotate\((var\(--r\)|-?[\d.]+deg)\))$/.test(t),
        ),
    };
  });
}

test("E2E-18 prefers-reduced-motion: static noise, no video, captions on, crossfade lift", async ({
  browser,
}) => {
  const a = await newPlayer();
  const link = await rootWithPass(a);
  const ctx = await newContext(browser, { reducedMotion: "reduce" });
  const page = await ctx.newPage();

  await page.goto(`/t/${link.token}#f=Calmsender`);
  const insert = page.getByRole("button", { name: "INSERT TAPE" });
  await expect(insert).toBeVisible({ timeout: T.long });
  await expect.poll(() => isCalm(page), { timeout: T.short }).toBe(true);
  await expect(page.locator("video")).toHaveCount(0);
  expect(await canvasesStatic(page), "tape landing noise is a still frame").toBe(true);

  await insert.click();
  // Captions are the content: the caption card is shown and announced politely.
  await expect(page.getByText("SOMEONE PASSED YOU A TAPE.", { exact: true }).first()).toBeVisible({
    timeout: T.short,
  });
  expect(await page.locator('[aria-live="polite"]').count()).toBeGreaterThan(0);
  expect(await canvasesStatic(page)).toBe(true);
  // Calm H1 (UI-H1-05): the captions as a list and the rules slip at once, so there is nothing to skip.
  for (const c of ["YOU HAVE 7 DAYS.", "NOTHING BAD HAPPENS. PROMISE."])
    await expect(page.getByText(c, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "The rules" })).toBeVisible();
  await acceptTape(page);
  await page.waitForURL("**/curse", { timeout: T.long });
  await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
    timeout: T.long,
  });
  expect(await canvasesStatic(page), "/curse dread static is a still frame").toBe(true);

  let lift: { fades: number; transforms: string[] } | null = null;
  let liftStatic = false;
  await runCurseLoop(page, {
    ghostName: "Calmghost Testperson",
    phone: "+91 99999 12345",
    memory: "we walked home after the late show",
    ownName: "Calmsender",
    label: "Calmlabel",
    onLift: async (p) => {
      await expect(p.getByText("Curse lifted.").first()).toBeAttached({ timeout: T.short });
      lift = await liftIsCrossfade(p);
      liftStatic = await canvasesStatic(p);
    },
  });
  expect(lift).not.toBeNull();
  expect(lift!.fades, "crossfade wrappers in the lift").toBeGreaterThanOrEqual(2);
  expect(lift!.transforms, "no eject/scale transforms in calm").toEqual([]);
  expect(liftStatic, "lift noise is a still frame").toBe(true);
  await ctx.close();
});

test("E2E-18 the Calm tape preference works without OS reduced motion; the control animates", async ({
  browser,
}) => {
  const a = await newPlayer();
  const link = await rootWithPass(a);

  const calmCtx = await newContext(browser, { reducedMotion: "no-preference" });
  await calmCtx.addInitScript(() => localStorage.setItem("sd.pref.calm", "on"));
  const calm = await calmCtx.newPage();
  await calm.goto(`/t/${link.token}`);
  await expect(calm.getByRole("button", { name: "INSERT TAPE" })).toBeVisible({ timeout: T.long });
  await expect.poll(() => isCalm(calm), { timeout: T.short }).toBe(true);
  await expect(calm.locator("video")).toHaveCount(0);
  expect(await canvasesStatic(calm)).toBe(true);
  await calmCtx.close();

  // Control: same page, no reduced motion, no preference → the noise animates (so the checks above mean something).
  const liveCtx = await newContext(browser, { reducedMotion: "no-preference" });
  const live = await liveCtx.newPage();
  await live.goto("/");
  await expect(live.getByRole("button", { name: "Start a tape for a friend" })).toBeVisible({
    timeout: T.long,
  });
  expect(await isCalm(live)).toBe(false);
  await expect.poll(() => canvasesStatic(live), { timeout: T.short }).toBe(false);
  await liveCtx.close();
});
