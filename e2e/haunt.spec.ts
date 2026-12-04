// Validates: FR-BOND-014, FR-CANDLE-008, FR-BOND-002, FR-BOND-003, FR-BOND-011, FR-BOND-013, FR-SAFE-004, FR-PROF-008, FR-PRIV-009 | E2E-09, E2E-16, E2E-23
// The Haunt between two people: exact-handle search → request → accept (and nothing for prefixes, 6th search in a
// minute limited); Block (bond ends, both profiles read "No one by that name haunts here", rooms abandoned, no
// re-request); Delete my Haunt (everything gone server-side, the curse node anonymised, the other side's Haunt clean).
import type { Page } from "@playwright/test";
import { candleBands, T } from "./flows";
import { postPolaroid, makeJpeg } from "./media";
import {
  admin,
  bondPlayers,
  cei,
  expect,
  hauntPlayer,
  liftedNode,
  newContext,
  phoneOnly,
  sleep,
  test,
} from "./fixtures";

phoneOnly();

async function search(page: Page, q: string) {
  await page.getByLabel("Their @handle").fill(q);
  await page.getByRole("button", { name: "Search", exact: true }).click();
}

/** Fixed one-minute windows are aligned to the clock: make sure a burst of searches fits in one. */
async function roomInThisMinute(seconds: number) {
  const left = 60 - ((Date.now() / 1000) % 60);
  if (left < seconds) await sleep(left * 1000 + 300);
}

test.describe("E2E-09 exact handle search", () => {
  test("a non-bond sees the minimal card → request → accept → bond active; a prefix finds nothing", async ({
    browser,
  }) => {
    const a = await hauntPlayer("srcha", { displayName: "Searcherghost" });
    const b = await hauntPlayer("srchb", { displayName: "Foundghost" });
    const pa = await (await newContext(browser, { player: a })).newPage();
    const pb = await (await newContext(browser, { player: b })).newPage();

    // B waits on /haunt for the live whisper.
    await pb.goto("/haunt");
    await expect(pb.getByText("Your Haunt is quiet.", { exact: false })).toBeVisible({
      timeout: T.long,
    });

    await pa.goto("/haunt/search");
    await expect(pa.getByRole("heading", { name: "Find a friend" })).toBeVisible({
      timeout: T.long,
    });
    await expect(pa.getByText("Type their exact @handle. We don't show strangers.")).toBeVisible();
    await expect(pa.getByLabel("Their @handle")).toHaveAttribute("autocomplete", "off");
    // Case and a leading @ are normalised; the result is one minimal card.
    await search(pa, `@${b.handle!.toUpperCase()}`);
    await expect(pa.getByRole("heading", { name: "Foundghost" })).toBeVisible({ timeout: T.short });
    await expect(pa.getByText(`@${b.handle}`)).toBeVisible();
    await expect(pa.locator("article")).toHaveCount(1);
    await pa.getByRole("button", { name: "Request to bond" }).click();
    await expect(pa.getByText("A bond request is waiting.")).toBeVisible({ timeout: T.short });

    // B: live whisper → Accept → CP-HAUNT-04.
    await expect(pb.getByText("Searcherghost wants to bond with you.").first()).toBeVisible({
      timeout: 30_000,
    });
    await pb.locator("#requests").getByRole("button", { name: "Accept" }).click();
    await expect(
      pb.getByText("You and Searcherghost are bonded. A candle is lit.").first(),
    ).toBeVisible({ timeout: T.short });
    await expect(pb.getByText("Candle with Searcherghost: lit, 100 of 100").first()).toBeAttached();

    // A: one active, lit candle.
    await pa.goto("/haunt");
    await expect(pa.getByRole("heading", { name: "Your candles" })).toBeVisible({
      timeout: T.long,
    });
    expect(await candleBands(pa)).toEqual(["lit"]);
    // A lit row, not a "Lit 100" card: no visible digits on the row (the number lives only in the screen-reader
    // sentence), one primary action (Play) and an overflow that opens the friend's sheet (ui-brief §6 /haunt).
    const row = pa.locator("li[data-band]").first();
    const visible = await row.evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll(".sr-only, [data-placeholder]").forEach((n) => n.remove());
      return c.textContent ?? "";
    });
    expect(visible).not.toMatch(/\d/);
    await expect(row.getByRole("link", { name: "Play a game with Foundghost" })).toBeVisible();
    await row.getByRole("button", { name: "More with Foundghost" }).click();
    const sheet = pa.getByRole("dialog");
    await expect(sheet.getByRole("link", { name: "Summon Foundghost" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: /Relight your candle with Foundghost/ })).toBeVisible();
    await pa.keyboard.press("Escape");
    const bonds = await a.call("GET", "/api/bonds");
    expect(
      bonds.body.bonds.find((x: { other: { handle: string } }) => x.other.handle === b.handle)
        ?.status,
    ).toBe("active");

    // A prefix of a real handle finds nothing (and shows no card).
    await pa.goto("/haunt/search");
    await search(pa, b.handle!.slice(0, 5));
    await expect(pa.getByText("No one by that name haunts here.")).toBeVisible({
      timeout: T.short,
    });
    await expect(pa.locator("article")).toHaveCount(0);
    const api = await a.call("GET", `/api/search?handle=${b.handle!.slice(0, 5)}`);
    expect(api.status).toBe(404);
    await pa.context().close();
    await pb.context().close();
  });

  test("the 6th search in a minute is rate-limited", async ({ browser }) => {
    const a = await hauntPlayer("srchr");
    const page = await (await newContext(browser, { player: a })).newPage();
    await page.goto("/haunt/search");
    await expect(page.getByRole("heading", { name: "Find a friend" })).toBeVisible({
      timeout: T.long,
    });
    await roomInThisMinute(25);
    for (let i = 1; i <= 5; i++) {
      await search(page, `zz${i}nobody${Date.now().toString(36).slice(-3)}`);
      await expect(page.getByText("No one by that name haunts here.")).toBeVisible({
        timeout: T.short,
      });
    }
    await search(page, "zz6nobody");
    await expect(page.getByText("Too many séances. Try again in a few minutes.")).toBeVisible({
      timeout: T.short,
    });
    const limited = await a.call("GET", "/api/search?handle=zz7nobody");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    // Invalid input is caught on the device (no request).
    await search(page, "1bad");
    await expect(
      page.getByText("That doesn't look like a handle.", { exact: false }),
    ).toBeVisible();
    await page.context().close();
  });
});

test("E2E-16 Block ends the bond, hides both profiles, abandons open rooms and prevents a re-request", async ({
  browser,
}) => {
  const a = await hauntPlayer("blka", { displayName: "Blockerghost" });
  const b = await hauntPlayer("blkb", { displayName: "Blockedghost" });
  const bondId = await bondPlayers(a, b);
  const room = await a.call("POST", "/api/rooms", {
    kind: "coffin_drop",
    bondId,
    clientRef: cei(),
  });
  expect(room.status).toBe(200);
  const roomId = room.body.roomId as string;

  const pa = await (await newContext(browser, { player: a })).newPage();
  await pa.goto(`/u/${b.handle}`);
  await expect(pa.getByRole("heading", { name: "Blockedghost", level: 1 })).toBeVisible({
    timeout: T.long,
  });
  await expect(pa.getByText(/together since/)).toBeVisible();
  await pa.getByRole("button", { name: `More for @${b.handle}` }).click();
  await pa.getByRole("dialog").getByRole("button", { name: "Block", exact: true }).click();
  await expect(
    pa.getByText(
      `Block @${b.handle}? They won't see you, your posts or your games. They won't be told.`,
    ),
  ).toBeVisible();
  await pa.getByRole("dialog").getByRole("button", { name: "Block", exact: true }).click();
  await expect(pa.getByRole("heading", { name: "No one by that name haunts here." })).toBeVisible({
    timeout: T.short,
  });

  // The bond ended and the open room was abandoned (service-role read).
  const { data: bond } = await admin()
    .from("bonds")
    .select("status")
    .eq("id", bondId)
    .maybeSingle();
  expect(bond?.status ?? "gone").not.toBe("active");
  const { data: r } = await admin().from("rooms").select("status").eq("id", roomId).single();
  expect(r!.status).toBe("abandoned");

  // B: no candle with A, A's profile reads as not found, search finds nothing.
  const pb = await (await newContext(browser, { player: b })).newPage();
  await pb.goto("/haunt");
  await expect(pb.getByRole("heading", { name: "The Haunt" })).toBeVisible({ timeout: T.long });
  await expect(pb.locator("li[data-band]")).toHaveCount(0);
  await pb.goto(`/u/${a.handle}`);
  await expect(pb.getByRole("heading", { name: "No one by that name haunts here." })).toBeVisible({
    timeout: T.long,
  });
  expect((await b.call("GET", `/api/search?handle=${a.handle}`)).status).toBe(404);

  // Neither side can ask again.
  const again = await b.call("POST", "/api/bonds/request", { handle: a.handle });
  expect(again.status).toBeGreaterThanOrEqual(400);
  const mine = await a.call("POST", "/api/bonds/request", { handle: b.handle });
  expect(mine.status).toBeGreaterThanOrEqual(400);
  const { count } = await admin()
    .from("bonds")
    .select("id", { count: "exact", head: true })
    .eq("status", "active")
    .or(`player_lo.eq.${a.id},player_hi.eq.${a.id}`);
  expect(count ?? 0).toBe(0);
  await pa.context().close();
  await pb.context().close();
});

test("E2E-23 Delete my Haunt removes the profile, bonds, Polaroids and whispers; the curse node is anonymised", async ({
  browser,
}) => {
  const e = await hauntPlayer("dele", { displayName: "Deletingghost" });
  const f = await hauntPlayer("delf", { displayName: "Stayingghost" });
  const bondId = await bondPlayers(e, f);
  const nodeId = await liftedNode(e);
  const jpgPage = await (await newContext(browser)).newPage();
  const polaroidId = await postPolaroid(
    e,
    await makeJpeg(jpgPage, 400, 300, false),
    "a goodbye photo",
    [],
    { width: 400, height: 300 },
  );
  await jpgPage.context().close();
  const db = admin();
  const { data: pol } = await db
    .from("polaroids")
    .select("storage_path")
    .eq("id", polaroidId)
    .single();
  const storagePath = pol!.storage_path as string;
  const folder = storagePath.split("/")[0]!;
  const listed = async () =>
    ((await db.storage.from("polaroids").list(folder, { limit: 100 })).data ?? []).map(
      (o) => `${folder}/${o.name}`,
    );
  expect(await listed()).toContain(storagePath);
  const whispersFor = async (id: string) =>
    (await db.from("whispers").select("id", { count: "exact", head: true }).eq("recipient_id", id))
      .count ?? 0;
  expect(await whispersFor(e.id)).toBeGreaterThan(0);

  const pe = await (await newContext(browser, { player: e })).newPage();
  await pe.goto("/settings");
  await expect(pe.getByRole("heading", { name: "Delete my Haunt" })).toBeVisible({
    timeout: T.long,
  });
  await expect(
    pe.getByText("Delete my Haunt and everything on the server. This can't be undone."),
  ).toBeVisible();
  const del = pe.getByRole("button", { name: "Delete everything" });
  await expect(del).toBeDisabled();
  await pe.getByLabel("Type DELETE to confirm").fill("delete");
  await expect(del).toBeDisabled();
  await pe.getByLabel("Type DELETE to confirm").fill("DELETE");
  await del.click();
  await expect(
    pe.getByRole("heading", { name: "Your Haunt is gone. The tape remembers nothing." }),
  ).toBeVisible({ timeout: T.long });
  await pe.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
  expect(await pe.evaluate(() => localStorage.getItem("sd-auth"))).toBeNull();

  // Server side: profile, bond, Polaroid (row + object) and whispers are gone; the node belongs to the tombstone.
  expect((await db.from("profiles").select("player_id").eq("player_id", e.id)).data).toEqual([]);
  expect((await db.from("bonds").select("id").eq("id", bondId)).data).toEqual([]);
  expect((await db.from("polaroids").select("id").eq("id", polaroidId)).data).toEqual([]);
  expect(await listed()).not.toContain(storagePath);
  expect(await whispersFor(e.id)).toBe(0);
  const { data: node } = await db.from("nodes").select("player_id").eq("id", nodeId).single();
  expect(node!.player_id).not.toBe(e.id);
  const { data: owner } = await db
    .from("players")
    .select("is_tombstone")
    .eq("id", node!.player_id)
    .single();
  expect(owner!.is_tombstone).toBe(true);
  // The old session is dead.
  const old = await e.call("GET", "/api/whispers");
  expect([401, 403]).toContain(old.status);

  // F: the bond is gone from the API and from their Haunt; E's profile reads as not found.
  const fb = await f.call("GET", "/api/bonds");
  expect(
    fb.body.bonds.some((x: { other: { handle: string } }) => x.other.handle === e.handle),
  ).toBe(false);
  expect((await f.call("GET", `/api/profile/${e.handle}`)).status).toBe(404);
  const pf = await (await newContext(browser, { player: f })).newPage();
  await pf.goto("/haunt");
  await expect(pf.getByRole("heading", { name: "The Haunt" })).toBeVisible({ timeout: T.long });
  await expect(pf.getByText(/Candle with Deletingghost/)).toHaveCount(0);
  await pf.goto(`/u/${e.handle}`);
  await expect(pf.getByRole("heading", { name: "No one by that name haunts here." })).toBeVisible({
    timeout: T.long,
  });
  await pe.context().close();
  await pf.context().close();
});
