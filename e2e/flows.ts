// Reusable UI flows for the E2E specs (not a spec itself). Selectors are roles and visible copy from §17.12 /
// feature strings, plus the data-testids the curse feature ships.
import { expect, type Page } from "@playwright/test";
import { pathOf, stubbed } from "./fixtures";

export const T = { short: 15_000, long: 60_000 };

/** Tick the 18+ box if this device hasn't remembered it yet. */
export async function checkAge(page: Page): Promise<void> {
  const box = page.getByRole("checkbox", { name: /18 or older/ });
  if ((await box.count()) && (await box.first().isVisible()) && !(await box.first().isChecked()))
    await box.first().check();
}

/** Open a /t/ link (optionally with #f=<name>), insert the tape, skip the captions, land on the rules card. */
export async function openTape(page: Page, url: string, from?: string): Promise<void> {
  const path = pathOf(url).split("#")[0]!;
  await page.goto(from ? `${path}#f=${encodeURIComponent(from)}` : path);
  await page.getByRole("button", { name: "INSERT TAPE" }).click({ timeout: T.long });
  await expect(page.getByText("SOMEONE PASSED YOU A TAPE.", { exact: true }).first()).toBeVisible({
    timeout: T.short,
  });
  await page.getByRole("button", { name: /Skip/ }).click({ timeout: T.short });
  await expect(page.getByRole("heading", { name: "The rules" })).toBeVisible({ timeout: T.short });
}

/**
 * On the rules slip: 18+ and "Accept the tape" (the RENTED stamp), then the slip's one follow-up question, the city
 * opt-in, answered "Not now" (brief §6 /t: one decision at a time; the claim is sent with that answer).
 */
export async function acceptTape(page: Page, city: "Not now" | "Yes, show my city" = "Not now"): Promise<void> {
  await checkAge(page);
  await page.getByRole("button", { name: "Accept the tape" }).click();
  await page.getByRole("button", { name: city }).click({ timeout: T.short });
}

/**
 * "Make my copy" → the app shares it straight away (Web Share, stubbed) once the link exists; "I passed it" is only
 * accepted after that share, so wait for it (and tap "Share…" if the automatic share didn't happen). Returns the text.
 */
export async function makePass(page: Page, copy?: number): Promise<string> {
  const count = async () => (await stubbed(page)).shared.length;
  const before = await count();
  await page.getByTestId("pass-make").click();
  await expect(page.getByRole("button", { name: "WhatsApp" })).toBeVisible({ timeout: T.short });
  const auto = await expect
    .poll(count, { timeout: 5_000 })
    .toBeGreaterThan(before)
    .then(() => true)
    .catch(() => false);
  if (!auto) {
    await page.getByRole("button", { name: "Share…" }).click();
    await expect.poll(count, { timeout: T.short }).toBeGreaterThan(before);
  }
  // The step only counts the pass once the tape view has refreshed ("Copy n: passed"); tapping "I passed it" before
  // that answers "Pass the tape first" (see the report: a slow refresh makes that reachable for people too).
  if (copy)
    await expect(page.getByText(`Copy ${copy}: passed`, { exact: true }).first()).toBeAttached({
      timeout: T.short,
    });
  return (await stubbed(page)).shared.at(-1)?.text ?? "";
}

export type LoopOpts = {
  ghostName: string;
  phone: string;
  memory: string;
  ownName: string;
  label: string;
  /** Prefilled from sessionStorage (sd.pendingGhost) — skip typing the name. */
  prefilledGhost?: boolean;
  /** Called right after "I sent it", while the lift sequence is on screen. */
  onLift?: (page: Page) => Promise<void>;
};
export type LoopResult = {
  passText: string;
  waUrl: string;
  candleToken: string | null;
  passTokens: string[];
  payloadPreview: string;
};

const PASS_LINK = /\/t\/([A-Za-z0-9_-]{22})/;

/** From /curse step 1 to lifted, then passes 2–3 (E2E-01 steps 2–4). */
export async function runCurseLoop(page: Page, o: LoopOpts): Promise<LoopResult> {
  // Pass 1
  await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
    timeout: T.long,
  });
  await page.getByLabel(/Your first name/).fill(o.ownName);
  await page.getByLabel(/Who are you passing it to/).fill(o.label);
  const passText = await makePass(page, 1);
  await page.getByTestId("i-passed-it").click();

  // Ghost
  await expect(page.getByRole("heading", { name: "Who's your ghost?" })).toBeVisible({
    timeout: T.short,
  });
  await page.getByRole("checkbox", { name: "They haven't asked me to stay away." }).check();
  if (!o.prefilledGhost) await page.getByLabel("Their first name").fill(o.ghostName);
  await page.getByLabel(/Their number/).fill(o.phone);
  await page.getByRole("button", { name: "late-night chai" }).click();
  await page.getByLabel(/Or in your own words/).fill(o.memory);
  await page.getByTestId("ghost-next").click();

  // Draft (DRAFT_MODE=mock or live: three cards either way; templates when AI is off)
  await expect(page.getByRole("heading", { name: "Three ways to start" })).toBeVisible({
    timeout: T.short,
  });
  const payloadPreview = (await page.getByTestId("payload-preview").textContent()) ?? "";
  await page.getByTestId("draft-write").click();
  await expect(page.getByTestId("draft-card")).toHaveCount(3, { timeout: 30_000 });
  // The slips are a radiogroup (brief §6 /curse 3); "Use this one" is one pinned key for the chosen slip.
  await page.getByTestId("draft-card").first().click();
  await expect(page.getByTestId("draft-card").first().getByRole("radio")).toBeChecked();
  await page.getByRole("button", { name: "Use this one" }).click();

  // Send it yourself → wa.me (stubbed) → "I sent it" → lifted
  await expect(page.getByRole("heading", { name: "Send it yourself" })).toBeVisible({
    timeout: T.short,
  });
  const toggle = page.getByTestId("candle-toggle");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true", { timeout: T.short });
  await page.locator('[data-channel="whatsapp"]').click();
  const waUrl = (await stubbed(page)).opened.at(-1) ?? "";
  const decoded = decodeURIComponent(waUrl.split("?text=")[1] ?? "");
  const candleToken = /\/r\/([A-Za-z0-9_-]{22})/.exec(decoded)?.[1] ?? null;
  await page.getByTestId("sheet-i-sent-it").click();
  if (o.onLift) await o.onLift(page);
  await expect(page.getByRole("heading", { name: "LIFTED." })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Curse lifted.").first()).toBeAttached({ timeout: T.short });

  // Passes 2–3
  await makePass(page);
  await page.getByRole("button", { name: "Pass another copy" }).click({ timeout: T.short });
  await makePass(page);
  await expect(page.getByText("All three copies are out.")).toBeVisible({ timeout: T.short });
  const passTokens = (await stubbed(page)).shared
    .map((s) => PASS_LINK.exec(s.text ?? "")?.[1])
    .filter((x): x is string => Boolean(x));
  return { passText, waUrl, candleToken, passTokens, payloadPreview };
}

/** True when no visible canvas changes over ~700 ms (no animated noise). */
export async function canvasesStatic(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll("canvas")].filter((c) => c.width > 0 && c.height > 0);
    const read = () =>
      all.map((c) => {
        try {
          const g = c.getContext("2d");
          return g ? g.getImageData(0, 0, c.width, c.height).data.join(",") : "webgl";
        } catch {
          return "tainted";
        }
      });
    const a = read();
    await new Promise((r) => setTimeout(r, 700));
    const b = read();
    return a.every((x, i) => x === b[i]);
  });
}

/** /haunt/claim through the UI: handle → costume → name + 18+ → "Enter the Haunt". */
export async function claimHauntUI(
  page: Page,
  o: { handle: string; displayName: string; costume?: string },
): Promise<void> {
  const input = page.getByLabel("Pick your @handle");
  await input.waitFor({ timeout: T.long });
  await input.fill(o.handle);
  await expect(page.getByText(`@${o.handle} is free.`)).toBeVisible({ timeout: T.short });
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Step 2 of 3")).toBeVisible();
  if (o.costume) await page.getByText(o.costume, { exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Step 3 of 3")).toBeVisible();
  await page.getByLabel("Display name").fill(o.displayName);
  await checkAge(page);
  await page.getByRole("button", { name: "Enter the Haunt" }).click();
}

/** The candle cards on /haunt, as "<band>" per card in display order. */
export async function candleBands(page: Page): Promise<string[]> {
  return page
    .locator("li[data-band]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-band") ?? ""));
}

/**
 * Run `action` and return the outbound URL it tried to open: through the window.open stub, or a popup (an anchor with
 * target=_blank, answered locally by the share-host stub).
 */
export async function outboundUrl(page: Page, action: () => Promise<void>): Promise<string> {
  const before = (await stubbed(page)).opened.length;
  const popup = page
    .context()
    .waitForEvent("page", { timeout: 4_000 })
    .catch(() => null);
  await action();
  const deadline = Date.now() + 4_000;
  while (Date.now() < deadline) {
    const opened = (await stubbed(page)).opened;
    if (opened.length > before) return opened.at(-1)!;
    await page.waitForTimeout(100);
  }
  const p = await popup;
  if (p) {
    await p.waitForLoadState("domcontentloaded").catch(() => undefined);
    const u = p.url();
    await p.close().catch(() => undefined);
    return u;
  }
  return "";
}
