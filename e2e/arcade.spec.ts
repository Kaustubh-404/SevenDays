// Validates: FR-G-COFFIN-002, FR-G-COFFIN-003, FR-ENGINE-013, FR-CANDLE-003, FR-ENGINE-010, FR-ENGINE-007, FR-G-SWLS-004, FR-ENGINE-008, FR-ENGINE-009, FR-G-TOT-001, FR-G-TOT-003 | E2E-10, E2E-11, E2E-12, E2E-13, E2E-19
// The Arcade: a Coffin Drop win between bonds (column_full, game_finished whispers, candle +25 on both sides); the
// Demo Ghost (Kavya) never touching /api/rooms; Since We Last Spoke end-to-end encrypted between two people (#k= in the
// link, ciphertext in the DB, reveal, "Tell me more"); the key-less device; Trick or Treat scored per the §9.6 table.
import type { Page } from "@playwright/test";
import { T } from "./flows";
import {
  admin,
  bondPlayers,
  desktopOnly,
  expect,
  hauntPlayer,
  newContext,
  pageErrors,
  pathOf,
  phoneOnly,
  test,
  type Player,
} from "./fixtures";

const flameOf = async (p: Player, otherHandle: string): Promise<number> => {
  const r = await p.call("GET", "/api/bonds");
  return r.body.bonds.find((x: { other: { handle: string } }) => x.other.handle === otherHandle)
    .flame as number;
};

/** My turn → press the column key and Enter (Coffin Drop keyboard play, §17.9) → wait until the turn passes. */
async function drop(page: Page, column: number) {
  await page
    .locator('[data-coffin-board] button[aria-disabled="false"]')
    .first()
    .waitFor({ timeout: 30_000 });
  await page.keyboard.press(String(column));
  await page.keyboard.press("Enter");
  await page
    .locator('[data-coffin-board] button[aria-disabled="true"]')
    .first()
    .waitFor({ timeout: 30_000 });
  // A person can't play 10 moves a second; the production build answers fast enough that a scripted game can, and
  // the room's 10 moves/s limit (§15.6) would then refuse a move with 429. Pace the script like a fast human.
  await page.waitForTimeout(150);
}

/** Start a game from the Arcade tile with the first bond in the picker. */
async function startWithBond(page: Page, kind: string): Promise<void> {
  await page.goto("/arcade");
  await page
    .getByTestId(`tile-${kind}`)
    .getByRole("button", { name: "Play with a bond" })
    .click({ timeout: T.long });
  await page.getByTestId("bond-picker").getByRole("button").first().click();
}

test.describe("phone scenarios", () => {
  phoneOnly();

  test("E2E-10 Coffin Drop: scripted vertical win, column_full, game_finished whispers, candle +25 on both sides", async ({
    browser,
  }) => {
    const a = await hauntPlayer("cofa", { displayName: "Coffinone" });
    const b = await hauntPlayer("cofb", { displayName: "Coffintwo" });
    const bondId = await bondPlayers(a, b);
    await admin()
      .from("bonds")
      .update({ stored_flame: 50, last_event_at: new Date().toISOString() })
      .eq("id", bondId);
    const before = await flameOf(a, b.handle!);
    expect(Math.round(before)).toBe(50);

    const pa = await (await newContext(browser, { player: a })).newPage();
    const pb = await (await newContext(browser, { player: b })).newPage();
    const errors = [...pageErrors(pa), ...pageErrors(pb)];
    await startWithBond(pa, "coffin_drop");
    await pa.waitForURL(/\/arcade\?room=/, { timeout: T.long });
    const roomId = new URL(pa.url()).searchParams.get("room")!;
    await pa.locator("[data-coffin-board]").waitFor({ timeout: T.long });

    await pb.goto("/arcade");
    await pb.getByTestId("your-games").getByRole("link").first().click({ timeout: T.long });
    await pb.locator("[data-coffin-board]").waitFor({ timeout: T.long });

    // Fill column 7: A, B, A, B, A, B.
    for (let i = 0; i < 6; i++) await drop(i % 2 === 0 ? pa : pb, 7);
    // A tries the full column → column_full, still A's turn.
    await pa
      .locator('[data-coffin-board] button[aria-disabled="false"]')
      .first()
      .waitFor({ timeout: 30_000 });
    await pa.keyboard.press("7");
    await pa.keyboard.press("Enter");
    await expect(pa.getByTestId("coffin-error")).not.toBeEmpty({ timeout: T.short });
    // The server says the same.
    const room = await a.call("GET", `/api/rooms/${roomId}`);
    const full = await a.call("POST", `/api/rooms/${roomId}/move`, {
      version: room.body.version,
      move: { type: "drop", column: 6 },
    });
    expect(full.status).toBe(422);
    expect(full.body.error.code).toBe("column_full");

    // A vertical win in column 1.
    for (const [p, col] of [
      [pa, 1],
      [pb, 2],
      [pa, 1],
      [pb, 2],
      [pa, 1],
      [pb, 2],
    ] as const)
      await drop(p, col);
    await pa
      .locator('[data-coffin-board] button[aria-disabled="false"]')
      .first()
      .waitFor({ timeout: 30_000 });
    await pa.keyboard.press("1");
    await pa.keyboard.press("Enter");
    await expect(pa.getByText("FOUR IN A GRAVE. YOU WIN.")).toBeVisible({ timeout: 30_000 });
    await expect(pb.getByText(/rises from the grave/).first()).toBeVisible({ timeout: 30_000 });

    const { data: rm } = await admin()
      .from("rooms")
      .select("status, winner_seat")
      .eq("id", roomId)
      .single();
    expect(rm).toMatchObject({ status: "finished", winner_seat: 0 });
    // game_finished whispers for both players.
    await expect
      .poll(async () => {
        const { data } = await admin()
          .from("whispers")
          .select("recipient_id")
          .eq("ref_id", roomId)
          .eq("kind", "game_finished");
        return (data ?? []).map((w) => w.recipient_id).sort();
      })
      .toEqual([a.id, b.id].sort());
    // The finished game relit the candle by +25 (once, keyed on the room), on top of the capped game_move relight;
    // both members see the same flame (FR-CANDLE-002).
    const { data: ev } = await admin()
      .from("bond_events")
      .select("kind, delta_applied")
      .eq("bond_id", bondId)
      .eq("kind", "game_finished");
    expect(ev).toEqual([{ kind: "game_finished", delta_applied: 25 }]);
    const fa = await flameOf(a, b.handle!);
    const fb = await flameOf(b, a.handle!);
    expect(Math.round(fa)).toBe(Math.round(fb));
    expect(fa).toBeGreaterThanOrEqual(before + 25 - 0.5);
    await pb.goto("/haunt");
    await expect(
      pb.getByText(new RegExp(`Candle with Coffinone: \\w+, ${Math.round(fb)} of 100`)).first(),
    ).toBeAttached({ timeout: T.long });
    await expect(pb.getByText(/Coffin Drop with .* is over/).first()).toBeVisible({
      timeout: T.long,
    });
    expect(errors).toEqual([]);
    await pa.context().close();
    await pb.context().close();
  });

  test("E2E-12 + E2E-13 Since We Last Spoke between two people: #k= link, ciphertext only, reveal, Tell me more; no key → CP-GAME-07", async ({
    browser,
  }) => {
    const a = await hauntPlayer("swla", { displayName: "Swlsone" });
    const b = await hauntPlayer("swlb", { displayName: "Swlstwo" });
    await bondPlayers(a, b);
    const pa = await (await newContext(browser, { player: a })).newPage();
    const pb = await (await newContext(browser, { player: b })).newPage();
    const errors = [...pageErrors(pa), ...pageErrors(pb)];

    await startWithBond(pa, "since_we_last_spoke");
    const linkEl = pa.getByTestId("room-link");
    await linkEl.waitFor({ timeout: T.long });
    const url = ((await linkEl.textContent()) ?? "").trim();
    // E2E-12.1: the room link carries the key in the fragment.
    expect(url).toMatch(/\/g\/[A-Za-z0-9_-]{22}#k=[A-Za-z0-9_-]{43}$/);
    const wa = decodeURIComponent(
      (await pa.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href")) ?? "",
    );
    expect(wa).toContain("#k=");
    await pa.getByTestId("open-room").click();
    await pa.waitForURL(/\/arcade\?room=/, { timeout: T.long });
    const roomId = new URL(pa.url()).searchParams.get("room")!;
    const token = new URL(url).pathname.split("/g/")[1]!;

    await pb.goto(pathOf(url));
    await pb.getByTestId("join-room").click({ timeout: T.long });
    await pb.getByTestId("swls-statement-0").waitFor({ timeout: T.long });
    await pa.getByTestId("swls-statement-0").waitFor({ timeout: T.long });

    // Distinctive words so any plaintext in the DB would be found.
    const SA = [
      "learned zorblax pottery at night",
      "moved flats near the qwimble market",
      "adopted a cat called Vexterine",
    ];
    const SB = [
      "ran a slow plindor half marathon",
      "started learning the krumhorn",
      "met a juggler named Oswaldine on a train",
    ];
    for (const [p, ss, fib] of [
      [pa, SA, 2],
      [pb, SB, 1],
    ] as const) {
      for (let i = 0; i < 3; i++) await p.getByTestId(`swls-statement-${i}`).fill(ss[i]!);
      await p.getByTestId(`swls-fib-${fib}`).check();
      await p.getByTestId("swls-seal").click();
    }
    await pa.getByTestId("swls-guess-0").waitFor({ timeout: 30_000 });
    await pb.getByTestId("swls-guess-0").waitFor({ timeout: 30_000 });
    await expect(pa.getByTestId("swls-guess-0")).toContainText("plindor");
    await pa.getByTestId("swls-guess-1").click(); // right: B's fib is #2 (index 1)
    await pa.getByTestId("swls-seal-guess").click();
    await pb.getByTestId("swls-guess-0").click(); // wrong: A's fib is #3 (index 2)
    await pb.getByTestId("swls-seal-guess").click();
    // E2E-12.3: the reveal.
    await expect(pa.getByTestId("swls-score")).toBeVisible({ timeout: 30_000 });
    await expect(pb.getByTestId("swls-score")).toBeVisible({ timeout: 30_000 });
    await expect(pa.getByText("krumhorn").first()).toBeVisible();
    const tell = decodeURIComponent(
      (await pa.getByRole("link", { name: "Tell me more" }).first().getAttribute("href")) ?? "",
    );
    expect(tell.startsWith("https://wa.me/")).toBe(true);
    expect(tell).toMatch(/plindor|krumhorn|Oswaldine/);

    // E2E-12.2: in the DB the room state and moves are ciphertext only.
    const db = admin();
    const { data: roomRow } = await db.from("rooms").select("state, e2e").eq("id", roomId).single();
    const { data: moves } = await db.from("room_moves").select("payload").eq("room_id", roomId);
    expect(roomRow!.e2e).toBe(true);
    expect(moves!.length).toBeGreaterThanOrEqual(4);
    const blob = (JSON.stringify(roomRow) + JSON.stringify(moves)).toLowerCase();
    for (const w of [
      "zorblax",
      "qwimble",
      "vexterine",
      "plindor",
      "krumhorn",
      "oswaldine",
      "pottery",
      "juggler",
      "marathon",
    ])
      expect(blob, w).not.toContain(w);

    // E2E-13: the same account on a new device, link without #k= → CP-GAME-07, no crash.
    const fresh = await (await newContext(browser, { player: b })).newPage();
    const freshErrors = pageErrors(fresh);
    await fresh.goto(`/g/${token}`);
    await expect(fresh.getByTestId("key-missing")).toBeVisible({ timeout: T.long });
    await expect(
      fresh.getByText("This game is locked to the link you were sent. Open it from that message."),
    ).toBeVisible();
    await fresh.goto(`/arcade?room=${roomId}`);
    await expect(fresh.getByTestId("key-missing")).toBeVisible({ timeout: T.long });
    expect(freshErrors).toEqual([]);
    // …while the returning device uses the key it kept in IndexedDB.
    await pa.goto(`/arcade?room=${roomId}`);
    await expect(pa.getByText("krumhorn").first()).toBeVisible({ timeout: T.long });
    await expect(pa.getByTestId("key-missing")).toHaveCount(0);
    await pb.goto(`/g/${token}`);
    await expect(pb.getByText("zorblax").first()).toBeVisible({ timeout: T.long });
    await expect(pb.getByTestId("key-missing")).toHaveCount(0);
    expect(errors).toEqual([]);
    for (const p of [pa, pb, fresh]) await p.context().close();
  });

  test("E2E-19 Trick or Treat: 5 rounds scored per the table; trust meter, verdict and a share line", async ({
    browser,
  }) => {
    const a = await hauntPlayer("tota", { displayName: "Totone" });
    const b = await hauntPlayer("totb", { displayName: "Tottwo" });
    await bondPlayers(a, b);
    const pa = await (await newContext(browser, { player: a })).newPage();
    const pb = await (await newContext(browser, { player: b })).newPage();
    await startWithBond(pa, "trick_or_treat");
    await pa.waitForURL(/\/arcade\?room=/, { timeout: T.long });
    const roomId = new URL(pa.url()).searchParams.get("room")!;
    await pb.goto(`/arcade?room=${roomId}`);

    // A (seat 0) vs B (seat 1). Payoffs (§9.6): TT 3/3, trick vs treat 5/0, both trick 1/1.
    // Trust: 50 → +20 → −25 → −25 → −10 → +20 = 30 → "Frenemies". Scores: A 3+5+5+1+3 = 17, B 3+0+0+1+3 = 7.
    const plan: [string, string][] = [
      ["Treat", "Treat"],
      ["Trick", "Treat"],
      ["Trick", "Treat"],
      ["Trick", "Trick"],
      ["Treat", "Treat"],
    ];
    for (const [r, [ca, cb]] of plan.entries()) {
      for (const [p, c] of [
        [pa, ca],
        [pb, cb],
      ] as const) {
        await expect(
          p.getByRole("heading", { name: `Trick or Treat? Round ${r + 1} of 5` }),
        ).toBeVisible({ timeout: 30_000 });
        await p.getByRole("radio", { name: new RegExp(`^${c}\\b`) }).click();
        await p.getByRole("button", { name: "Seal my choice" }).click();
      }
    }
    for (const [p, mine, theirs, other] of [
      [pa, 17, 7, `@${b.handle}`],
      [pb, 7, 17, `@${a.handle}`],
    ] as const) {
      // the verdict lost its emoji (brief §8.9: no emoji as icons)
      await expect(p.getByText("Frenemies", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
      await expect(p.getByText("Trust meter 30%").first()).toBeAttached();
      await expect(p.getByRole("meter").first()).toHaveAttribute("aria-valuenow", "30");
      await expect(p.getByText(`You ${mine} · ${other} ${theirs}`).first()).toBeAttached();
      const share = p.getByRole("link", { name: "Share on WhatsApp" });
      await expect(share).toBeVisible();
      const text = decodeURIComponent((await share.getAttribute("href")) ?? "");
      expect(text.startsWith("https://wa.me/")).toBe(true);
      expect(text).toContain("30%");
    }
    const { data: rm } = await admin()
      .from("rooms")
      .select("status, state")
      .eq("id", roomId)
      .single();
    expect(rm!.status).toBe("finished");
    await pa.context().close();
    await pb.context().close();
  });
});

test.describe("touch devices", () => {
  phoneOnly();

  test("E2E-11 key hints like \"Keys 1–7\" are hidden under (pointer: coarse)", async ({ page }) => {
    await page.goto("/arcade/kavya/coffin_drop");
    await page.locator("[data-coffin-board]").waitFor({ timeout: T.long });
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    await expect(page.getByTestId("key-hint").first()).toBeHidden();
  });
});

test.describe("laptop scenarios", () => {
  desktopOnly();

  test("E2E-11 games vs Kavya (DEMO GHOST · bot) make no /api/rooms requests", async ({ page }) => {
    const rooms: string[] = [];
    page.on("request", (r) => {
      if (/\/api\/rooms/.test(new URL(r.url()).pathname)) rooms.push(`${r.method()} ${r.url()}`);
    });
    const errors = pageErrors(page);

    // Coffin Drop vs Kavya: a few moves.
    await page.goto("/arcade/kavya/coffin_drop");
    await expect(page.getByText("DEMO GHOST").first()).toBeVisible({ timeout: T.long });
    for (let i = 0; i < 3; i++) {
      await page
        .locator('[data-coffin-board] button[aria-disabled="false"]')
        .first()
        .waitFor({ timeout: 30_000 });
      await page.keyboard.press(String(i + 3));
      await page.keyboard.press("Enter");
      await page
        .locator('[data-coffin-board] button[aria-disabled="true"]')
        .first()
        .waitFor({ timeout: 30_000 });
    }
    await expect(page.getByTestId("coffin-announce")).not.toBeEmpty();
    // Keyboard hints show with a fine pointer (brief §6: hidden on touch devices).
    await expect(page.getByTestId("key-hint").first()).toBeVisible();

    // Since We Last Spoke vs Kavya: one round to the reveal.
    await page.goto("/arcade/kavya/since_we_last_spoke");
    await expect(page.getByText("DEMO GHOST").first()).toBeVisible({ timeout: T.long });
    await page.getByTestId("swls-statement-0").fill("learned to bake bread badly");
    await page.getByTestId("swls-statement-1").fill("ran a very slow half marathon");
    await page.getByTestId("swls-statement-2").fill("adopted a cat called Biscuitron");
    await page.getByTestId("swls-fib-1").check();
    await page.getByTestId("swls-seal").click();
    await page.getByTestId("swls-guess-2").click({ timeout: 30_000 });
    await page.getByTestId("swls-seal-guess").click();
    await expect(page.getByTestId("swls-score")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Tell me more" }).first()).toBeVisible();

    // Trick or Treat vs Kavya: five rounds to the verdict.
    await page.goto("/arcade/kavya/trick_or_treat");
    for (let r = 1; r <= 5; r++) {
      await expect(
        page.getByRole("heading", { name: `Trick or Treat? Round ${r} of 5` }),
      ).toBeVisible({ timeout: 30_000 });
      await page.getByRole("radio", { name: r % 2 ? /^Treat\b/ : /^Trick\b/ }).click();
      await page.getByRole("button", { name: "Seal my choice" }).click();
    }
    await expect(
      page.getByText(/Partners in candy|Mostly trust|Frenemies|Never trust a ghost/).first(),
    ).toBeVisible({ timeout: 30_000 });

    expect(rooms, "no room requests in demo mode").toEqual([]);
    expect(errors).toEqual([]);
  });
});
