// Validates: FR-GHOST-002, FR-GHOST-003, FR-GHOST-004, FR-GHOST-005, FR-BOND-006, FR-BOND-007, FR-PROF-001, FR-GHOST-007, FR-GHOST-008 | E2E-07, E2E-08, E2E-25
// The "remembered" candle link (/r/[token]) from the ghost's side: light it (verified), "It made my day" (verified
// reply) and the sender's candle turning green; joining The Haunt from the link; and "This was unwanted" → after two
// distinct reports the sender can't make candle links for 30 days.
import { T, candleBands, checkAge, claimHauntUI } from "./flows";
import {
  admin,
  cei,
  expect,
  hauntPlayer,
  liftedNode,
  newContext,
  newPlayer,
  pathOf,
  phoneOnly,
  rootWithPass,
  stats,
  test,
  tokenHash,
  tokenOf,
  uniqueHandle,
  type Player,
} from "./fixtures";

phoneOnly();

async function candleLink(sender: Player): Promise<{ url: string; token: string; nodeId: string }> {
  const nodeId = await liftedNode(sender);
  const gl = await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
  expect(gl.status, JSON.stringify(gl.body)).toBe(200);
  return { url: gl.body.url, token: tokenOf(gl.body.url), nodeId };
}

const delta = (a: number, b: number) => b - a;
const expectDelta = (d: number, label: string) => {
  if (test.info().config.workers === 1) expect(d, label).toBe(1);
  else expect(d, label).toBeGreaterThanOrEqual(1);
};

test("E2E-07 /r → Light the candle (verified +1) → It made my day (replies_verified +1); the sender's candle turns green", async ({
  page,
  browser,
}) => {
  const sender = await newPlayer();
  const link = await candleLink(sender);

  const s0 = await stats();
  await page.goto(`${pathOf(link.url).split("#")[0]}#f=Remembersender`);
  await expect(page.getByRole("heading", { name: "Someone remembered you." })).toBeVisible({
    timeout: T.long,
  });
  await expect(page.getByText("From Remembersender")).toBeVisible();
  // A calm page: no tape static on /r, no sender text beyond the fragment name, and nothing asks for the ghost's data.
  expect(await page.locator("canvas").count()).toBe(0);
  // Warm only (ui-brief §1, §8.7): no static, scanline or cold-world layer anywhere on /r.
  expect(
    await page.locator('[class*="scanlines"], [data-static], [data-world="cold"], [data-world="twilight"]').count(),
  ).toBe(0);
  await expect(page.getByTestId("ghost-candle")).toHaveAttribute("data-lit", "false");
  await expect(page.locator("input, textarea, select")).toHaveCount(0);
  // Opening the link verified nothing yet (crawler-safe GET).
  const { data: pre } = await admin()
    .from("ghost_links")
    .select("verified_at, response")
    .eq("token_hash", tokenHash(link.token))
    .single();
  expect(pre).toMatchObject({ verified_at: null, response: "none" });

  await page.getByTestId("light-candle").click();
  await expect(page.getByTestId("ghost-heart")).toBeVisible({ timeout: T.short });
  await expect(page.getByTestId("ghost-candle")).toHaveAttribute("data-lit", "true");
  const s1 = await stats();
  expectDelta(delta(s0.verified, s1.verified), "verified");

  await page.getByTestId("ghost-heart").click();
  await expect(page.getByText("Thank you. They'll see their candle glow.")).toBeVisible({
    timeout: T.short,
  });
  await expect(page.getByTestId("ghost-heart")).toBeDisabled();
  const s2 = await stats();
  expectDelta(delta(s1.repliesVerified, s2.repliesVerified), "repliesVerified");
  const { data: post } = await admin()
    .from("ghost_links")
    .select("verified_at, response")
    .eq("token_hash", tokenHash(link.token))
    .single();
  expect(post!.verified_at).not.toBeNull();
  expect(post!.response).toBe("heart");

  // A reload remembers the answer.
  await page.reload();
  await expect(page.getByTestId("ghost-heart")).toContainText("Thank you", { timeout: T.long });

  // The sender sees a green candle on their tape.
  const senderCtx = await newContext(browser, { player: sender });
  const sp = await senderCtx.newPage();
  await sp.goto("/curse");
  const lantern = sp.getByTestId("ghost-lantern");
  await expect(lantern).toBeVisible({ timeout: T.long });
  await expect(lantern).toHaveAttribute("data-level", "green");
  await expect(sp.getByText("They lit your candle")).toBeVisible();
  await senderCtx.close();

  // Unknown tokens look like a burned-down candle, never an error page.
  await page.goto(`/r/${"A".repeat(22)}`);
  await expect(
    page.getByText("This light has gone out, but they still remembered you."),
  ).toBeVisible({ timeout: T.long });
});

test("E2E-08 the ghost joins The Haunt from the candle link; both see each other", async ({
  page,
  browser,
}) => {
  const sender = await hauntPlayer("gsend", { displayName: "Lanternsender" });
  const link = await candleLink(sender);

  await page.goto(pathOf(link.url));
  await page.getByTestId("light-candle").click({ timeout: T.long });
  await page.getByTestId("ghost-join").click({ timeout: T.short });
  // No Haunt yet → claim first, then back to the link with #join.
  await page.waitForURL(/\/haunt\/claim\?next=/, { timeout: T.long });
  const handle = uniqueHandle("ghst");
  await claimHauntUI(page, { handle, displayName: "Joinedghost", costume: "Lantern Wisp" });
  await page.waitForURL(new RegExp(`/r/${link.token}`), { timeout: T.long });
  await expect(page.getByRole("heading", { name: "Keep in touch" })).toBeVisible({
    timeout: T.long,
  });
  // The join form asks for 18+ on this device (the Haunt claim doesn't remember it for /r; see the report).
  await checkAge(page);
  await page.getByTestId("ghost-join-confirm").click();
  await expect(
    page.getByText(
      /You're in\. (A candle is lit between you two\.|Your candle lights up as soon as they open their Haunt\.)/,
    ),
  ).toBeVisible({
    timeout: T.short,
  });
  await expect(page.getByText("You're in. A candle is lit between you two.")).toBeVisible();

  // The bond is active on the server (the sender already has a Haunt).
  const bonds = await sender.call("GET", "/api/bonds");
  const bond = bonds.body.bonds.find(
    (b: { other: { handle: string } }) => b.other.handle === handle,
  );
  expect(bond, JSON.stringify(bonds.body)).toBeTruthy();
  expect(bond.status).toBe("active");
  const { data: gl } = await admin()
    .from("ghost_links")
    .select("response, joined_player_id")
    .eq("token_hash", tokenHash(link.token))
    .single();
  expect(gl!.response).toBe("joined");
  expect(gl!.joined_player_id).not.toBeNull();

  // The ghost's Haunt shows the sender…
  await page.getByRole("link", { name: "Open The Haunt" }).click();
  await page.waitForURL(/\/haunt$/, { timeout: T.long });
  await expect(page.getByRole("heading", { name: "Your candles" })).toBeVisible({
    timeout: T.long,
  });
  await expect(page.getByText(/Candle with Lanternsender: /).first()).toBeAttached();
  expect(await candleBands(page)).toHaveLength(1);

  // …and the sender's Haunt shows the ghost.
  const sp = await (await newContext(browser, { player: sender })).newPage();
  await sp.goto("/haunt");
  await expect(sp.getByRole("heading", { name: "Your candles" })).toBeVisible({ timeout: T.long });
  await expect(sp.getByText(/Candle with Joinedghost: /).first()).toBeAttached();
  await sp.context().close();
});

test("E2E-25 'This was unwanted' files a report; after two reporters the sender can't make candle links for 30 days", async ({
  page,
  browser,
}) => {
  const sender = await newPlayer();
  const nodeId = await liftedNode(sender);
  const make = (node: string) =>
    sender.call("POST", "/api/ghost-link", { nodeId: node, clientEventId: cei() });
  const l1 = await make(nodeId);
  const l2 = await make(nodeId);
  expect([l1.status, l2.status]).toEqual([200, 200]);

  // Ghost 1 reports from the page.
  await page.goto(pathOf(l1.body.url));
  await page.getByTestId("ghost-unwanted").click({ timeout: T.long });
  await expect(page.getByText("Thanks for telling us. We'll look into it.")).toBeVisible({
    timeout: T.short,
  });
  await expect(page.getByRole("link", { name: "Safety and support" })).toBeVisible();
  const reports = () =>
    admin()
      .from("reports")
      .select("id, reporter_id", { count: "exact" })
      .eq("target_type", "node")
      .eq("target_id", nodeId)
      .eq("reason", "unwanted_contact");
  expect((await reports()).count).toBe(1);
  // One report doesn't pause anything (this is the node's third and last link).
  expect((await make(nodeId)).status).toBe(200);

  // Ghost 2 (another person) reports the other link.
  const ctx2 = await newContext(browser);
  const p2 = await ctx2.newPage();
  await p2.goto(pathOf(l2.body.url));
  await p2.getByTestId("ghost-unwanted").click({ timeout: T.long });
  await expect(p2.getByText("Thanks for telling us. We'll look into it.")).toBeVisible({
    timeout: T.short,
  });
  await ctx2.close();
  const two = await reports();
  expect(two.count).toBe(2);
  expect(new Set(two.data!.map((r) => r.reporter_id)).size).toBe(2);

  // The sender's next tape (a claimed pass from someone else, ghost named) can't make candle links either.
  const other = await rootWithPass(await newPlayer());
  const claimed = await sender.call("POST", "/api/curse/claim", {
    token: other.token,
    ageOk: true,
    cityOptIn: false,
    clientEventId: cei(),
  });
  expect(claimed.status).toBe(200);
  const node2 = claimed.body.node.id as string;
  await sender.call("POST", "/api/curse/pass", { nodeId: node2, clientEventId: cei() });
  for (const event of ["warm", "summon"]) {
    const adv = await sender.call("POST", "/api/curse/advance", {
      nodeId: node2,
      event,
      clientEventId: cei(),
    });
    expect(adv.status, `${event}: ${JSON.stringify(adv.body)}`).toBe(200);
  }
  for (const n of [node2, nodeId]) {
    const blocked = await make(n);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("ghost_links_disabled");
  }

  // The pause lasts 30 days: reports older than that no longer count.
  await admin()
    .from("reports")
    .update({ created_at: new Date(Date.now() - 31 * 86_400_000).toISOString() })
    .in(
      "id",
      two.data!.map((r) => r.id),
    );
  expect((await make(node2)).status).toBe(200);
});
