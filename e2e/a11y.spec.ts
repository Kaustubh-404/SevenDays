// Validates: FR-A11Y-001…005 | E2E-22
// axe-core on the key routes (§17.9 "Testing"): /, /t, /curse, /r, /demo, /haunt, /g, /wall must have zero serious or
// critical violations (WCAG 2.0/2.1/2.2 A + AA rules), at the phone viewport and at the laptop viewport (each project).
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { T } from "./flows";
import { makeJpeg, postPolaroid } from "./media";
import {
  bondPlayers,
  cei,
  expect,
  hauntPlayer,
  liftedNode,
  newContext,
  newPlayer,
  rootWithPass,
  test,
  tokenOf,
  type Player,
} from "./fixtures";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoSeriousViolations(page: Page, label: string) {
  // Let entrance animations settle so colour-contrast reads final colours.
  await page.waitForTimeout(800);
  const res = await new AxeBuilder({ page }).withTags(TAGS).exclude("nextjs-portal").analyze();
  const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const detail = bad.map(
    (v) =>
      `${v.id} (${v.impact}, ${v.nodes.length}): ${v.help} → ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join(" | ")}`,
  );
  expect(detail, `${label}: serious/critical axe violations`).toEqual([]);
}

async function visit(page: Page, path: string, ready: Locator, label = path) {
  await page.goto(path);
  await expect(ready).toBeVisible({ timeout: T.long });
  await expectNoSeriousViolations(page, label);
}

async function signedIn(browser: import("@playwright/test").Browser, p: Player): Promise<Page> {
  return (await newContext(browser, { player: p })).newPage();
}

test.describe("E2E-22 axe-core on the key routes", () => {
  test("/ (home)", async ({ page }) => {
    await visit(page, "/", page.getByRole("button", { name: "Start a tape for a friend" }));
  });

  test("/t/<token> (landing and rules card)", async ({ page }) => {
    const link = await rootWithPass(await newPlayer());
    await visit(
      page,
      `/t/${link.token}#f=Axesender`,
      page.getByRole("button", { name: "INSERT TAPE" }),
      "/t landing",
    );
    await page.getByRole("button", { name: "INSERT TAPE" }).click();
    await page.getByRole("button", { name: /Skip/ }).click({ timeout: T.short });
    await expect(page.getByRole("heading", { name: "The rules" })).toBeVisible({
      timeout: T.short,
    });
    await expectNoSeriousViolations(page, "/t rules card");
  });

  test("/curse (an active tape)", async ({ browser }) => {
    const p = await newPlayer();
    expect(
      (await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).status,
    ).toBe(200);
    const page = await signedIn(browser, p);
    // A device that didn't start this tape lands on the tape overview ("Your tape"), then continues to the pass step.
    await visit(
      page,
      "/curse",
      page.getByRole("heading", { name: "Your tape" }),
      "/curse overview",
    );
    await page.getByRole("button", { name: "Continue: pass it on" }).click();
    await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
      timeout: T.short,
    });
    await expectNoSeriousViolations(page, "/curse pass step");
  });

  test("/r/<token> (a candle link)", async ({ page }) => {
    const sender = await newPlayer();
    const nodeId = await liftedNode(sender);
    const gl = await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
    await visit(
      page,
      `/r/${tokenOf(gl.body.url)}#f=Axesender`,
      page.getByRole("heading", { name: "Someone remembered you." }),
    );
  });

  test("/demo (cold open)", async ({ page }) => {
    await visit(page, "/demo", page.getByTestId("demo-tape"));
  });

  test("/haunt (with a bond)", async ({ browser }) => {
    const a = await hauntPlayer("axha", { displayName: "Axehaunt" });
    const b = await hauntPlayer("axhb", { displayName: "Axebond" });
    await bondPlayers(a, b);
    const page = await signedIn(browser, a);
    await visit(page, "/haunt", page.getByRole("heading", { name: "Your candles" }));
  });

  test("/g/<token> (a game invite)", async ({ browser }) => {
    const a = await hauntPlayer("axga");
    const room = await a.call("POST", "/api/rooms", { kind: "coffin_drop", clientRef: cei() });
    expect(room.status).toBe(200);
    const page = await signedIn(browser, await hauntPlayer("axgb"));
    await visit(page, `/g/${tokenOf(room.body.url)}`, page.getByTestId("join-room"));
  });

  test("/wall (with a Polaroid)", async ({ browser }) => {
    const a = await hauntPlayer("axwa", { displayName: "Axewall" });
    const b = await hauntPlayer("axwb");
    await bondPlayers(a, b);
    const page = await signedIn(browser, b);
    const id = await postPolaroid(
      a,
      await makeJpeg(page, 400, 300, false),
      "a test photo",
      [b.handle!],
      { width: 400, height: 300 },
    );
    await visit(page, "/wall", page.locator(`li[id="${id}"] img`));
  });
});
