// Validates: FR-CURSE-015, FR-CURSE-016, FR-CURSE-017, FR-TAPE-011, FR-SAFE-006 | E2E-17
// Day-7 lapse with an injected clock: the service-role client moves the node's deadline into the past and runs the
// sweep (`sweep_run`, what the 5-minute cron calls) → the forgiven screen → Rewind works once (7 more days) → a second
// lapse shows "Tape returned. Be kind, rewind." with no second rewind.
import { T } from "./flows";
import { admin, cei, expect, newContext, newPlayer, phoneOnly, sleep, test } from "./fixtures";

phoneOnly();

/** Make the node overdue and run the sweep under its lease (as POST /api/cron/sweep does). */
async function lapseNow(nodeId: string) {
  const db = admin();
  const now = Date.now();
  const { error: upd } = await db
    .from("nodes")
    .update({
      cursed_at: new Date(now - 8 * 86_400_000).toISOString(),
      deadline_at: new Date(now - 60_000).toISOString(),
    })
    .eq("id", nodeId);
  expect(upd).toBeNull();
  let leased = false;
  for (let i = 0; i < 20 && !leased; i++) {
    const { data } = await db.rpc("take_sweep_lease", { p_seconds: 60 });
    leased = data === true;
    if (!leased) await sleep(1000);
  }
  expect(leased, "sweep lease (another sweep was running)").toBe(true);
  try {
    const { data, error } = await db.rpc("sweep_run", { p_now: new Date().toISOString() });
    expect(error).toBeNull();
    // The cron route also removes the storage objects the sweep hands back; do the same.
    const paths = ((data as { paths?: string[] } | null)?.paths ?? []).filter(Boolean);
    if (paths.length) await db.storage.from("polaroids").remove(paths);
  } finally {
    await db.rpc("release_sweep_lease");
  }
  const { data: node } = await db
    .from("nodes")
    .select("state, lapsed_at")
    .eq("id", nodeId)
    .single();
  expect(node!.state).toBe("lapsed");
}

test("E2E-17 lapse → forgiven screen → Rewind once → second lapse: Tape returned. Be kind, rewind.", async ({
  browser,
}) => {
  const p = await newPlayer();
  const root = await p.call("POST", "/api/curse/root", {
    ageOk: true,
    cityOptIn: false,
    fromUsedInvite: false,
    clientEventId: cei(),
  });
  expect(root.status).toBe(200);
  const nodeId = root.body.node.id as string;

  await lapseNow(nodeId);
  const page = await (await newContext(browser, { player: p })).newPage();
  await page.goto("/curse");
  await expect(
    page.getByRole("heading", { name: "SEVEN DAYS. THE TAPE FORGIVES YOU." }),
  ).toBeVisible({ timeout: T.long });
  await expect(
    page.getByText(
      "Nothing happened. Except you still haven't texted them. Your draft is still here.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Nothing bad happens. Promise.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Find a helpline" })).toBeVisible();
  const rewind = page.getByTestId("rewind");
  await expect(rewind).toHaveText(/REWIND ◀◀ 7 more days \(once\)/);

  // Rewind: back to the tape with 7 more days.
  await rewind.click();
  await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
    timeout: T.long,
  });
  const { data: rewound } = await admin()
    .from("nodes")
    .select("state, rewinds_used, deadline_at")
    .eq("id", nodeId)
    .single();
  expect(rewound).toMatchObject({ state: "rewound", rewinds_used: 1 });
  const left = Date.parse(rewound!.deadline_at) - Date.now();
  expect(left).toBeGreaterThan(6.9 * 86_400_000);
  expect(left).toBeLessThan(7.1 * 86_400_000);

  // Second lapse: no second rewind.
  await lapseNow(nodeId);
  await page.goto("/curse");
  await expect(
    page.getByRole("heading", { name: "SEVEN DAYS. THE TAPE FORGIVES YOU." }),
  ).toBeVisible({ timeout: T.long });
  await expect(page.getByText("Tape returned. Be kind, rewind.")).toBeVisible();
  await expect(page.getByTestId("rewind")).toHaveCount(0);
  const again = await p.call("POST", "/api/curse/rewind", { nodeId, clientEventId: cei() });
  expect(again.status).toBe(422);
  expect(again.body.error.code).toBe("illegal_transition");

  // FR-SAFE-006: the forgiven screen links to the crisis resources (Tele-MANAS 14416, 988).
  await page.getByRole("link", { name: "Find a helpline" }).click();
  await page.waitForURL(/\/about#safety$/, { timeout: T.long });
  await expect(page.locator('a[href="tel:14416"]')).toHaveCount(1);
  await expect(page.locator('a[href="tel:988"]')).toHaveCount(1);
  await page.context().close();
});
