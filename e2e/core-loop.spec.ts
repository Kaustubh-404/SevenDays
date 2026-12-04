// Validates: FR-CURSE-001, FR-CURSE-002, FR-CURSE-009, FR-CURSE-012, FR-CURSE-013, FR-CURSE-004, FR-CURSE-005, FR-CURSE-006, FR-CURSE-022 | E2E-01, E2E-06
// The core loop on a phone (390×844): a seeded /t/ link → accept → pass 1 → ghost → draft → send → lift → passes 2–3,
// with the public counters moving; and the three claim errors (already claimed, self-claim, second active curse).
import { acceptTape, openTape, runCurseLoop, T } from "./flows";
import {
  admin,
  cei,
  expect,
  liftedNode,
  newContext,
  newPlayer,
  phoneOnly,
  rootWithPass,
  stats,
  test,
  tokenOf,
} from "./fixtures";

phoneOnly();

test.describe("E2E-01 core loop", () => {
  test("seeded /t/ link → accept → pass → ghost → draft → send → lift → passes 2–3; stats +1", async ({
    page,
  }) => {
    const a = await newPlayer();
    const link = await rootWithPass(a);
    const before = await stats();

    // No session yet: the landing is read-only.
    await page.goto(`/t/${link.token}`);
    await expect(page.getByRole("button", { name: "INSERT TAPE" })).toBeVisible({
      timeout: T.long,
    });
    expect(await page.evaluate(() => localStorage.getItem("sd-auth"))).toBeNull();
    // FR-CURSE-001: the anonymous session exists before the first state change (the claim carries its token). The app
    // signs in lazily on "Accept the tape" rather than on INSERT TAPE itself (see the report).
    const claimAuth = page
      .waitForRequest(
        (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/curse/claim",
        { timeout: T.long },
      )
      .then((r) => r.allHeaders())
      .then((h) => h["authorization"] ?? "");
    await openTape(page, link.url, "Testfriend");
    await expect(page.getByText("Passed to you by Testfriend.")).toBeVisible();
    await acceptTape(page);
    expect(await claimAuth).toMatch(/^Bearer \S+/);
    await page.waitForURL("**/curse", { timeout: T.long });

    const loop = await runCurseLoop(page, {
      ghostName: "Qv Loopghost",
      phone: "+91 99999 12345",
      memory: "we shared notes before exams",
      ownName: "Loopsender",
      label: "Qv Passfriend",
    });

    // Pass 1 went through Web Share with the CP-WA-01 text, a /t/ link and the #f= fragment.
    expect(loop.passText).toMatch(/\/t\/[A-Za-z0-9_-]{22}#f=Loopsender/);
    expect(loop.passText).toContain("7 days");
    // The reach-out was built on the device: wa.me with the saved number, CP-WA-03 text and the candle link.
    expect(loop.waUrl.startsWith("https://wa.me/919999912345?text=")).toBe(true);
    const text = decodeURIComponent(loop.waUrl.split("?text=")[1] ?? "");
    expect(text).toContain("someone remembered you");
    expect(loop.candleToken).not.toBeNull();
    expect(loop.passTokens).toHaveLength(3);

    // The node is lifted with three passes (service-role read).
    const { data: nodes } = await admin()
      .from("nodes")
      .select("state, reached_out_at, lifted_at, passes_used")
      .eq("parent_id", link.nodeId);
    expect(nodes).toHaveLength(1);
    expect(nodes![0]).toMatchObject({ state: "lifted", passes_used: 3 });
    expect(nodes![0]!.reached_out_at).not.toBeNull();

    // /api/stats: cursed +1, reached_out +1, lifted +1. Other workers may also be cursing in parallel, so the exact
    // +1 is asserted when the suite runs on one worker and "at least +1" otherwise.
    const after = await stats();
    const exact = test.info().config.workers === 1;
    for (const k of ["cursed", "reachedOut", "lifted"] as const) {
      const delta = (after[k] as number) - (before[k] as number);
      if (exact) expect(delta, `${k} delta`).toBe(1);
      else expect(delta, `${k} delta`).toBeGreaterThanOrEqual(1);
    }
  });
});

test.describe("E2E-06 claim errors", () => {
  test("already claimed → 409 already_claimed, CP-ERR-01, and Start your own works", async ({
    page,
  }) => {
    const a = await newPlayer();
    const link = await rootWithPass(a);
    // The visitor has the rules card open…
    await openTape(page, link.url);
    // …when someone else claims the same tape first.
    const d = await newPlayer();
    const first = await d.call("POST", "/api/curse/claim", {
      token: link.token,
      ageOk: true,
      cityOptIn: false,
      clientEventId: cei(),
    });
    expect(first.status).toBe(200);
    const again = await (
      await newPlayer()
    ).call("POST", "/api/curse/claim", {
      token: link.token,
      ageOk: true,
      cityOptIn: false,
      clientEventId: cei(),
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("already_claimed");

    await acceptTape(page);
    await expect(page.getByText("This tape already found its person. Start your own.")).toBeVisible(
      { timeout: T.short },
    );
    // "Start your own" (orphan restart) → rules → a root curse → /curse step 1.
    await page.getByRole("button", { name: "Start a tape" }).click();
    await acceptStartTape(page);
    await page.waitForURL("**/curse", { timeout: T.long });
    await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
      timeout: T.long,
    });

    // A later GET of the used link shows the crumbled tape with "Start your own" (it never says why).
    await page.goto(`/t/${link.token}`);
    await expect(page.getByRole("button", { name: "Start your own" })).toBeVisible({
      timeout: T.long,
    });
  });

  test("self-claim → 422 self_claim and CP-ERR-08", async ({ browser }) => {
    const a = await newPlayer();
    await liftedNode(a);
    const me = await a.call("GET", "/api/me");
    const own = await a.call("POST", "/api/curse/pass", {
      nodeId: me.body.latestNode.id,
      clientEventId: cei(),
    });
    expect(own.status).toBe(200);
    const self = await a.call("POST", "/api/curse/claim", {
      token: tokenOf(own.body.url),
      ageOk: true,
      cityOptIn: false,
      clientEventId: cei(),
    });
    expect(self.status).toBe(422);
    expect(self.body.error.code).toBe("self_claim");

    const ctx = await newContext(browser, { player: a });
    const page = await ctx.newPage();
    await openTape(page, own.body.url);
    await acceptTape(page);
    await expect(page.getByText("You can't curse yourself. Pass it to a friend.")).toBeVisible({
      timeout: T.short,
    });
    await ctx.close();
  });

  test("a second active curse → 409 already_cursed and CP-ERR-07 with Go to my tape", async ({
    browser,
  }) => {
    const a = await newPlayer();
    const other = await rootWithPass(a);
    const c = await newPlayer();
    const mine = await c.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(mine.status).toBe(200);
    const second = await c.call("POST", "/api/curse/claim", {
      token: other.token,
      ageOk: true,
      cityOptIn: false,
      clientEventId: cei(),
    });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("already_cursed");

    const ctx = await newContext(browser, { player: c });
    const page = await ctx.newPage();
    await openTape(page, other.url);
    await acceptTape(page);
    await expect(
      page.getByText("You already have a tape running. Finish that one first."),
    ).toBeVisible({ timeout: T.short });
    await expect(page.getByRole("link", { name: "Go to my tape" })).toBeVisible();
    // The invite is still open for its real recipient.
    const { data: inv } = await admin()
      .from("invites")
      .select("status, claims")
      .eq("from_node_id", other.nodeId)
      .single();
    expect(inv).toMatchObject({ status: "open", claims: 0 });
    // FR-CURSE-022: with an active tape, a visit to / resumes /curse at the right step.
    await page.goto("/");
    await page.waitForURL("**/curse", { timeout: T.long });
    await expect(
      page.getByRole("heading", { name: /Your tape|Pass it to one friend/ }),
    ).toBeVisible({
      timeout: T.long,
    });
    await ctx.close();
  });
});

/** The "Start a tape" rules sheet: 18+ then "Start the tape". */
async function acceptStartTape(page: import("@playwright/test").Page) {
  const box = page.getByRole("checkbox", { name: /18 or older/ });
  await expect(page.getByRole("button", { name: "Start the tape" })).toBeVisible({
    timeout: T.short,
  });
  if ((await box.count()) && !(await box.first().isChecked())) await box.first().check();
  await page.getByRole("button", { name: "Start the tape" }).click();
}
