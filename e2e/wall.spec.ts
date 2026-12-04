// Validates: FR-WALL-001, FR-WALL-002, FR-WALL-005, FR-WALL-006, FR-WALL-011, FR-SAFE-005 | E2E-14, E2E-20
// The Memory Wall: a Polaroid posted from a JPEG that carries EXIF GPS is seen by a bond, never by a non-bond (no
// listing, no storage read), is stored without EXIF, and anything over 2 MB is refused; and moderation: a report hides
// it for the reporter at once, three distinct reporters hide it for everyone, while the author still sees it marked.
import { T } from "./flows";
import { hasExif, makeJpeg, postPolaroid } from "./media";
import {
  bondPlayers,
  cei,
  expect,
  hauntPlayer,
  newContext,
  phoneOnly,
  SUPABASE_URL,
  test,
} from "./fixtures";

phoneOnly();

test("E2E-14 Polaroid upload: EXIF GPS stripped, bond sees it, non-bond can't read it, > 2 MB refused", async ({
  browser,
}) => {
  const a = await hauntPlayer("wala", { displayName: "Wallauthor" });
  const b = await hauntPlayer("walb", { displayName: "Wallbond" });
  const c = await hauntPlayer("walc", { displayName: "Wallstranger" });
  await bondPlayers(a, b);

  const pa = await (await newContext(browser, { player: a })).newPage();
  const jpg = await makeJpeg(pa, 1200, 900, true);
  expect(hasExif(jpg), "the fixture really carries EXIF").toBe(true);

  // A posts through /wall/new.
  await pa.goto("/wall/new");
  await expect(pa.getByRole("heading", { name: "Post a Polaroid" })).toBeVisible({
    timeout: T.long,
  });
  await expect(pa.getByRole("button", { name: `@${b.handle}` })).toBeVisible({ timeout: T.long });
  await pa
    .getByTestId("pick-gallery")
    .setInputFiles({ name: "gps.jpg", mimeType: "image/jpeg", buffer: jpg });
  await expect(pa.getByText("Location and camera details were removed on this phone.")).toBeVisible(
    { timeout: T.short },
  );
  await pa.getByLabel("Caption").fill("see www.example.com");
  await expect(pa.getByText("Captions can't contain links.").first()).toBeVisible();
  await pa.getByLabel("Caption").fill("first chai after three years");
  await pa
    .getByLabel(/Describe the photo/)
    .fill("An orange and blue gradient with the words first chai");
  await pa.getByRole("button", { name: `@${b.handle}` }).click();
  await expect(pa.getByText("Who can see this: your bonds only")).toBeVisible();
  await pa.getByRole("button", { name: "Post Polaroid" }).click();
  await pa.waitForURL(/\/wall#[0-9a-f-]{36}$/, { timeout: T.long });
  const id = pa.url().split("#")[1]!;
  await expect(
    pa.locator(`li[id="${id}"] img[alt="An orange and blue gradient with the words first chai"]`),
  ).toBeVisible({ timeout: T.long });

  // B (bond) sees it with caption and tag.
  const pb = await (await newContext(browser, { player: b })).newPage();
  await pb.goto("/wall");
  const card = pb.locator(`li[id="${id}"]`);
  await expect(card).toBeVisible({ timeout: T.long });
  await expect(card.getByText("first chai after three years")).toBeVisible();
  await expect(card.getByRole("link", { name: `@${b.handle}` })).toBeVisible();
  // No sideways scrolling on a 390 px phone once the photo has loaded (the grid used to grow to the image's width).
  await expect(card.locator("img")).toBeVisible();
  await expect
    .poll(() =>
      pb.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(0);

  // The stored object (downloaded through the bond's signed URL) has no EXIF and is ≤ 1600 px.
  const wallB = await b.call("GET", "/api/wall");
  const item = wallB.body.items.find((x: { id: string }) => x.id === id);
  expect(item?.imageUrl).toBeTruthy();
  const stored = new Uint8Array(await (await fetch(item.imageUrl)).arrayBuffer());
  expect(stored.length).toBeGreaterThan(1000);
  expect(hasExif(stored), "stored bytes carry no EXIF").toBe(false);
  expect(Buffer.from(stored).includes(Buffer.from("TestC"))).toBe(false);
  expect(Math.max(item.width, item.height)).toBeLessThanOrEqual(1600);

  // C (not a bond): not listed, not by author, and storage refuses a direct read or a signed URL with C's session.
  const wallC = await c.call("GET", "/api/wall");
  expect(wallC.body.items.some((x: { id: string }) => x.id === id)).toBe(false);
  expect((await c.call("GET", `/api/wall?author=${a.handle}`)).body.items).toEqual([]);
  const path = new URL(item.imageUrl).pathname.replace(
    /^\/storage\/v1\/object\/sign\/polaroids\//,
    "",
  );
  const asC = {
    Authorization: `Bearer ${c.token}`,
    apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  };
  const direct = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/polaroids/${path}`, {
    headers: asC,
  });
  expect(direct.ok, `direct read as a non-bond → ${direct.status}`).toBe(false);
  expect([400, 403, 404]).toContain(direct.status);
  const sign = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/polaroids/${path}`, {
    method: "POST",
    headers: { ...asC, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 60 }),
  });
  expect(sign.ok, `signing as a non-bond → ${sign.status}`).toBe(false);
  expect([400, 403, 404]).toContain(sign.status);
  const pc = await (await newContext(browser, { player: c })).newPage();
  await pc.goto("/wall");
  await expect(
    pc.getByText("No Polaroids yet. Post a memory with someone you reconnected with."),
  ).toBeVisible({ timeout: T.long });

  // > 2 MB is refused: by the API before upload, and by the bucket on a direct PUT.
  const big = await a.call("POST", "/api/polaroids/upload-url", {
    ext: "webp",
    bytes: 2_097_153,
    width: 1600,
    height: 1600,
  });
  expect(big.status).toBe(413);
  expect(big.body.error.code).toBe("payload_too_large");
  const ok = await a.call("POST", "/api/polaroids/upload-url", {
    ext: "jpg",
    bytes: 1000,
    width: 10,
    height: 10,
  });
  expect(ok.status).toBe(200);
  const put = await fetch(ok.body.signedUploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: new Uint8Array(2_200_000),
  });
  expect(put.ok, `bucket accepted a 2.2 MB object (${put.status})`).toBe(false);
  const orphan = await a.call("POST", "/api/polaroids", {
    path: ok.body.path,
    caption: "",
    alt: "x",
    tagHandles: [],
    width: 10,
    height: 10,
    clientRef: cei(),
  });
  expect(orphan.status).toBe(404);
  // An undecodable type is refused on the phone (CP-ERR-06).
  await pa.goto("/wall/new");
  await pa.getByTestId("pick-gallery").setInputFiles({
    name: "x.heic",
    mimeType: "image/heic",
    buffer: Buffer.from("not really a heic"),
  });
  await expect(pa.getByText("That photo type won't develop. Try a JPG or PNG.")).toBeVisible({
    timeout: T.short,
  });
  for (const p of [pa, pb, pc]) await p.context().close();
});

test("E2E-20 a report hides a Polaroid for the reporter at once; three distinct reports hide it for everyone", async ({
  browser,
}) => {
  const author = await hauntPlayer("rpta", { displayName: "Reportedauthor" });
  const bonds = await Promise.all(["rptb", "rptd", "rpte", "rptf"].map((p) => hauntPlayer(p)));
  for (const p of bonds) await bondPlayers(author, p);
  const [r1, r2, r3, viewer] = bonds as [
    typeof author,
    typeof author,
    typeof author,
    typeof author,
  ];

  const jpgPage = await (await newContext(browser)).newPage();
  const jpg = await makeJpeg(jpgPage, 400, 300, false);
  await jpgPage.context().close();
  const id = await postPolaroid(author, jpg, "the reported one", [], { width: 400, height: 300 });
  const other = await postPolaroid(author, jpg, "the untouched one", [], {
    width: 400,
    height: 300,
  });

  // Three reporters, each in their own context, through the card's menu.
  for (const [i, rep] of [r1, r2, r3].entries()) {
    const page = await (await newContext(browser, { player: rep })).newPage();
    await page.goto("/wall");
    const card = page.locator(`li[id="${id}"]`);
    await expect(card).toBeVisible({ timeout: T.long });
    // Center the card first: near the bottom edge the floating "Post a Polaroid" button sits over its ⋯ button.
    await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await card.getByRole("button", { name: /^Options for @/ }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "Report" }).click();
    await dlg.getByLabel(i === 0 ? "Inappropriate photo" : "Harassment", { exact: true }).check();
    await dlg.getByRole("button", { name: "Send report" }).click();
    // Hidden for the reporter immediately (CP-SAFE-04)…
    await expect(card.getByText("Thanks. We'll look at it. It's hidden for you now.")).toBeVisible({
      timeout: T.short,
    });
    await page.reload();
    await expect(page.locator(`li[id="${other}"]`)).toBeVisible({ timeout: T.long });
    await expect(page.locator(`li[id="${id}"]`)).toHaveCount(0);
    // …while, before the third report, the next bond still sees it.
    if (i < 2)
      expect(
        (await viewer.call("GET", "/api/wall")).body.items.some((x: { id: string }) => x.id === id),
      ).toBe(true);
    await page.context().close();
  }

  // After three distinct reports: hidden for a fourth bond (UI and API); other Polaroids unaffected.
  const pv = await (await newContext(browser, { player: viewer })).newPage();
  await pv.goto("/wall");
  await expect(pv.locator(`li[id="${other}"]`)).toBeVisible({ timeout: T.long });
  await expect(pv.locator(`li[id="${id}"]`)).toHaveCount(0);
  const wallV = await viewer.call("GET", "/api/wall");
  expect(wallV.body.items.some((x: { id: string }) => x.id === id)).toBe(false);
  // The author still sees it, marked hidden (spec-decisions #42).
  const own = (await author.call("GET", "/api/wall")).body.items.find(
    (x: { id: string }) => x.id === id,
  );
  expect(own?.hidden).toBe(true);
  const pa = await (await newContext(browser, { player: author })).newPage();
  await pa.goto(`/wall#${id}`);
  await expect(
    pa.locator(`li[id="${id}"]`).getByText("Hidden from others while the team takes a look."),
  ).toBeVisible({ timeout: T.long });
  await pv.context().close();
  await pa.context().close();
});
