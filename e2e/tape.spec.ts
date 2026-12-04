// Validates: FR-TAPE-001, FR-TAPE-002, FR-TAPE-003, FR-TAPE-004, FR-TAPE-007, FR-TAPE-010, FR-LINK-007, FR-SAFE-001
// The tape landing (/t/[token], §17.2.2) and the tape's later life on /curse (§6.4):
//   - the muted `autoplay playsinline loop` preview over its poster, and the served files' real length/size in the
//     browser (the container-level checks are apps/web/src/components/tape/media.test.ts);
//   - INSERT TAPE restarts the video from 0 with sound, and the Web Audio context is created/resumed inside that tap;
//   - the DOM overlay over the video: tape counter = chain depth (an odometer rolling 0000 → n after the tap, UI-H1-02),
//     "DAY 1 OF 7", "from {name}" only with `#f=`;
//   - captions on by default for every caption card, toggleable; Skip visible for the whole sequence from the tap
//     (FR-TAPE-007 as changed by spec decision #66 / UI-H1-03);
//   - the D1/D3/D6 reminder line on return, once per day, for an unlifted tape only (clock moved with the service role);
//   - `#f=<name>` on a pass link only when the sender typed a name, and that name never reaches the server;
//   - the rules card won't claim until 18+ is ticked (the server-side gate is supabase/tests/age-gate.int.test.ts).
// Video internals (playback position, sound) are asserted on Chromium; other engines skip those two tests.
import type { Page, Request } from "@playwright/test";
import { checkAge, makePass, openTape, T } from "./flows";
import {
  admin,
  cei,
  expect,
  liftedNode,
  newContext,
  newPlayer,
  pathOf,
  rootWithPass,
  test,
  tokenOf,
  type Player,
} from "./fixtures";

const DAY = 86_400_000;
const CAPTIONS = [
  "SOMEONE PASSED YOU A TAPE.",
  "YOU HAVE 7 DAYS.",
  "THE ONLY CURE IS KINDNESS.",
  "NOTHING BAD HAPPENS. PROMISE.",
] as const;

type VideoState = {
  t: number;
  paused: boolean;
  muted: boolean;
  loop: boolean;
  autoplay: boolean;
  playsInline: boolean;
  attrs: string[];
  poster: string | null;
  sources: { src: string; type: string }[];
  currentSrc: string;
  readyState: number;
};

const tape = (page: Page) => page.getByRole("region", { name: "The tape" });

function videoState(page: Page): Promise<VideoState | null> {
  return page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>('[aria-label="The tape"] video');
    if (!v) return null;
    return {
      t: v.currentTime,
      paused: v.paused,
      muted: v.muted,
      loop: v.loop,
      autoplay: v.autoplay,
      playsInline: v.playsInline,
      attrs: ["autoplay", "playsinline", "loop", "poster"].filter((a) => v.hasAttribute(a)),
      poster: v.getAttribute("poster"),
      sources: [...v.querySelectorAll("source")].map((s) => ({
        src: s.getAttribute("src") ?? "",
        type: s.type,
      })),
      currentSrc: v.currentSrc,
      readyState: v.readyState,
    };
  });
}

/** Is this caption card drawn on screen (not just in the screen-reader copy)? */
function captionDrawn(page: Page, text: string): Promise<boolean> {
  return page.evaluate((want) => {
    const ps = [...document.querySelectorAll<HTMLElement>('[aria-label="The tape"] p')].filter(
      (p) => p.textContent?.trim() === want,
    );
    return ps.some((p) => !p.classList.contains("sr-only") && p.getBoundingClientRect().width > 40);
  }, text);
}
/** Is the caption in the tape's screen-reader live region (announced whether or not it is drawn)? */
function captionAnnounced(page: Page, text: string): Promise<boolean> {
  return page.evaluate(
    (want) =>
      [...document.querySelectorAll('[aria-label="The tape"] [aria-live="polite"]')].some(
        (el) => el.textContent?.trim() === want,
      ),
    text,
  );
}

/** Wrap AudioContext so the test can see when (inside which event) it is created and resumed. */
async function instrumentAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Entry = { kind: string; event: string | null; trusted: boolean | null };
    const w = window as unknown as {
      __audioLog: Entry[];
      __audioCtxs: AudioContext[];
      event?: Event;
    };
    w.__audioLog = [];
    w.__audioCtxs = [];
    const Native = window.AudioContext;
    if (!Native) return;
    const note = (kind: string) => {
      const e = w.event;
      w.__audioLog.push({ kind, event: e?.type ?? null, trusted: e?.isTrusted ?? null });
    };
    class Tracked extends Native {
      constructor(opts?: AudioContextOptions) {
        super(opts);
        w.__audioCtxs.push(this);
        note("new");
      }
      override resume(): Promise<void> {
        note("resume");
        return super.resume();
      }
    }
    window.AudioContext = Tracked;
  });
}
const audioLog = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as {
      __audioLog?: { kind: string; event: string | null; trusted: boolean | null }[];
      __audioCtxs?: AudioContext[];
    };
    return { log: w.__audioLog ?? [], states: (w.__audioCtxs ?? []).map((c) => c.state) };
  });

/** A pass link one hand deeper: A's root → pass → B claims → B passes. The landing's counter is then 2. */
async function depthTwoLink(): Promise<{ url: string; token: string }> {
  const first = await rootWithPass(await newPlayer());
  const b = await newPlayer();
  const claimed = await b.call("POST", "/api/curse/claim", {
    token: first.token,
    ageOk: true,
    cityOptIn: false,
    clientEventId: cei(),
  });
  expect(claimed.status, JSON.stringify(claimed.body)).toBe(200);
  expect(claimed.body.node.depth).toBe(1);
  const pass = await b.call("POST", "/api/curse/pass", {
    nodeId: claimed.body.node.id,
    clientEventId: cei(),
  });
  expect(pass.status, JSON.stringify(pass.body)).toBe(200);
  return { url: pass.body.url, token: tokenOf(pass.body.url) };
}

test.describe("the tape player", () => {
  test("FR-TAPE-001 before any tap: the baked video loops muted (autoplay, playsinline, loop) over its poster", async ({
    page,
    browserName,
  }) => {
    const link = await rootWithPass(await newPlayer());
    await page.goto(`/t/${link.token}`);
    await expect(page.getByRole("button", { name: "INSERT TAPE" })).toBeVisible({
      timeout: T.long,
    });

    // The video's sources attach after the load event + idle (brief §7: the poster, the LCP, never competes with the
    // video), so wait for them before reading the element.
    await expect
      .poll(async () => (await videoState(page))?.sources.length ?? 0, { timeout: T.long })
      .toBe(2);
    const v = await videoState(page);
    expect(v, "the tape <video> is rendered").not.toBeNull();
    expect(v!.attrs.sort()).toEqual(["autoplay", "loop", "playsinline", "poster"]);
    expect(v).toMatchObject({ muted: true, autoplay: true, playsInline: true, loop: true });
    expect(v!.poster).toBe("/tape/tape-poster.jpg");
    // MP4 (H.264) first, then WebM.
    expect(v!.sources.map((s) => s.type)).toEqual(["video/mp4", "video/webm"]);
    expect(v!.sources.map((s) => s.src)).toEqual([
      "/tape/tape-720x1280.mp4",
      "/tape/tape-720x1280.webm",
    ]);
    // The poster frame sits underneath, so a slow network shows a frame (plus the first caption) straight away.
    const poster = tape(page).locator('img[src="/tape/tape-poster.jpg"]');
    await expect(poster).toHaveCount(1);
    // The poster ships at the tape's VHS resolution (360×640, the video's aspect ratio): it is the LCP image (brief §7).
    expect(await poster.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(
      360,
    );
    expect(await captionDrawn(page, CAPTIONS[0])).toBe(true);

    // Each served file, as this browser decodes it: ≤ 15 s, 720×1280 (at least one must be playable here).
    const files = await page.evaluate(async () => {
      const probe = (src: string, type: string) =>
        new Promise<{
          src: string;
          playable: boolean;
          d?: number;
          w?: number;
          h?: number;
          error?: string;
        }>((res) => {
          const el = document.createElement("video");
          if (!el.canPlayType(type)) return res({ src, playable: false });
          el.muted = true;
          el.preload = "metadata";
          el.onloadedmetadata = () =>
            res({ src, playable: true, d: el.duration, w: el.videoWidth, h: el.videoHeight });
          el.onerror = () => res({ src, playable: true, error: String(el.error?.code) });
          setTimeout(() => res({ src, playable: true, error: "timeout" }), 15_000);
          el.src = src;
        });
      return [
        await probe("/tape/tape-720x1280.mp4", 'video/mp4; codecs="avc1.640032"'),
        await probe("/tape/tape-720x1280.webm", 'video/webm; codecs="vp9"'),
      ];
    });
    const playable = files.filter((f) => f.playable);
    expect(playable.length, JSON.stringify(files)).toBeGreaterThan(0);
    for (const f of playable) {
      expect(f.error, `${f.src} loads`).toBeUndefined();
      expect(f.d!, `${f.src} duration`).toBeGreaterThan(10);
      expect(f.d!, `${f.src} duration`).toBeLessThanOrEqual(15);
      expect([f.w, f.h]).toEqual([720, 1280]);
    }
    for (const src of ["/tape/tape-720x1280.mp4", "/tape/tape-720x1280.webm"]) {
      const res = await page.request.get(src);
      expect(res.status()).toBe(200);
      expect((await res.body()).length, `${src} bytes`).toBeLessThanOrEqual(2_500_000);
    }

    // Autoplay: the muted preview is actually running (and looping) before anyone taps.
    test.skip(browserName !== "chromium", "playback position is checked on Chromium");
    await expect
      .poll(async () => (await videoState(page))?.t ?? 0, { timeout: T.short })
      .toBeGreaterThan(0.5);
    const playing = (await videoState(page))!;
    expect(playing).toMatchObject({ paused: false, muted: true, loop: true });
    expect(playing.currentSrc).toMatch(/\/tape\/tape-720x1280\.(mp4|webm)$/);
  });

  test("FR-TAPE-002 INSERT TAPE restarts the video from 0 with sound; the AudioContext starts inside the tap", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "video position and Web Audio state are checked on Chromium",
    );
    await instrumentAudio(page);
    const link = await rootWithPass(await newPlayer());
    await page.goto(`/t/${link.token}`);
    const insert = page.getByRole("button", { name: "INSERT TAPE" });
    await expect(insert).toBeVisible({ timeout: T.long });
    // Let the muted preview run well past the start first.
    await expect
      .poll(async () => (await videoState(page))?.t ?? 0, { timeout: T.short })
      .toBeGreaterThan(1.5);
    const before = await audioLog(page);
    expect(
      before.states.filter((s) => s === "running"),
      "no sound before the tap",
    ).toEqual([]);

    await insert.click();
    const after = (await videoState(page))!;
    expect(after.t, "restarted from 0").toBeLessThan(1);
    expect(after).toMatchObject({ muted: false, loop: false, paused: false });
    await expect
      .poll(async () => (await videoState(page))!.t, { timeout: T.short })
      .toBeGreaterThan(after.t);
    expect((await videoState(page))!.muted, "still playing with sound").toBe(false);

    // Web Audio was unlocked by that click: created or resumed while the trusted click was being handled…
    const audio = await audioLog(page);
    const inTap = audio.log.filter(
      (e) => (e.kind === "new" || e.kind === "resume") && e.event === "click",
    );
    expect(inTap.length, JSON.stringify(audio.log)).toBeGreaterThan(0);
    expect(inTap.every((e) => e.trusted)).toBe(true);
    // …and it runs.
    await expect
      .poll(async () => (await audioLog(page)).states, { timeout: T.short })
      .toContain("running");
  });

  test("FR-TAPE-003 the overlay is DOM over the video: counter = chain depth, DAY 1 OF 7, from {name} only with #f=", async ({
    page,
    browser,
  }) => {
    const link = await depthTwoLink();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${pathOf(link.url).split("#")[0]}#f=${encodeURIComponent("Qx Oversender")}`);
    await expect(page.getByRole("button", { name: "INSERT TAPE" })).toBeVisible({
      timeout: T.long,
    });

    const frame = tape(page).locator('img[src="/tape/tape-poster.jpg"]');
    // The counter is an odometer (brief §5 H1): 0000 before the tap, rolling to the chain depth after it.
    const counter = tape(page).getByTestId("tape-odometer");
    const day = tape(page).getByText("DAY 1 OF 7", { exact: true });
    const from = tape(page).getByText("from Qx Oversender", { exact: true });
    for (const el of [counter, day, from]) await expect(el).toBeVisible();
    await expect(counter).toHaveAttribute("data-value", "0");
    await expect(tape(page).getByText("Tape counter 2.", { exact: false })).toBeAttached();
    await expect(page.getByText("This tape has passed through 2 hands.")).toBeAttached();

    // Real text laid over the picture (inside the video frame's box), not pixels in the video.
    const box = (await frame.boundingBox())!;
    for (const el of [counter, day, from]) {
      const b = (await el.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(b.y).toBeGreaterThanOrEqual(box.y - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 1);
    }
    // The overlay stays through playback (OSD switches to PLAY, the counter and day remain).
    await page.getByRole("button", { name: "INSERT TAPE" }).click();
    await expect(counter).toBeVisible();
    await expect(counter).toHaveAttribute("data-value", "2", { timeout: T.short });
    await expect(counter).toContainText("PASSED");
    await expect(counter).toContainText("TIMES");
    await expect(day).toBeVisible();
    await expect(from).toBeVisible();

    // Without #f= there is no "from" line, on the tape or on the rules card.
    const ctx = await newContext(browser);
    const plain = await ctx.newPage();
    await openTape(plain, link.url);
    await expect(tape(plain).getByText("DAY 1 OF 7", { exact: true })).toBeVisible();
    await expect(tape(plain).getByText(/^from /)).toHaveCount(0);
    await expect(plain.getByText(/^Passed to you by/)).toHaveCount(0);
    await ctx.close();
    expect(errors).toEqual([]);
  });

  test("FR-TAPE-004 captions: on by default for every caption card, and toggleable", async ({
    page,
  }) => {
    const link = await rootWithPass(await newPlayer());
    await page.goto(`/t/${link.token}`);
    const toggle = tape(page).getByRole("button", { name: "Captions" });
    await expect(toggle).toBeVisible({ timeout: T.long });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await captionDrawn(page, CAPTIONS[0])).toBe(true);

    await page.getByRole("button", { name: "INSERT TAPE" }).click();
    const drawn = (text: string) =>
      expect
        .poll(() => captionDrawn(page, text), { timeout: T.short, message: `"${text}" drawn` })
        .toBe(true);
    await drawn(CAPTIONS[0]);
    await drawn(CAPTIONS[1]);
    expect(await captionAnnounced(page, CAPTIONS[1])).toBe(true);

    // Off: the card is no longer drawn, but the text stays for screen readers (and the next card arrives undrawn).
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await captionDrawn(page, CAPTIONS[1])).toBe(false);
    expect(await captionAnnounced(page, CAPTIONS[1])).toBe(true);
    await expect.poll(() => captionAnnounced(page, CAPTIONS[2]), { timeout: T.short }).toBe(true);
    expect(await captionDrawn(page, CAPTIONS[2])).toBe(false);

    // On again: drawn again, through to the last card.
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await drawn(CAPTIONS[2]);
    await drawn(CAPTIONS[3]);
  });

  test("FR-TAPE-007 Skip is visible from the tap for the whole sequence and ends the tape", async ({
    page,
  }) => {
    // Changed on purpose (spec decision #66, UI-H1-03): SKIP ▶▶ is always visible once the tape plays, instead of
    // appearing after 5 s. Before the tap there is nothing to skip.
    const link = await rootWithPass(await newPlayer());
    await page.goto(`/t/${link.token}`);
    const insert = page.getByRole("button", { name: "INSERT TAPE" });
    await expect(insert).toBeVisible({ timeout: T.long });
    const skip = page.getByRole("button", { name: /Skip/ });
    await expect(skip).toHaveCount(0);

    await insert.click();
    await expect(skip).toBeVisible({ timeout: 1_000 });
    // It stays visible through the captions (sampled until the third caption, ~6 s in).
    const t0 = Date.now();
    while (Date.now() - t0 < 6_000) {
      expect(await skip.isVisible(), `Skip visible at ${Date.now() - t0} ms`).toBe(true);
      await page.waitForTimeout(500);
    }

    await skip.click();
    await expect(page.getByRole("heading", { name: "The rules" })).toBeVisible({
      timeout: T.short,
    });
    const stopped = await videoState(page);
    if (stopped) expect(stopped.paused).toBe(true);
    await expect(skip).toHaveCount(0);
  });
});

test.describe("FR-SAFE-001 the rules card asks for 18+ before claiming", () => {
  test("Accept the tape without the box: refused on the device, nothing sent; ticked: claimed", async ({
    page,
  }) => {
    const link = await rootWithPass(await newPlayer());
    const claims: Request[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname === "/api/curse/claim") claims.push(r);
    });
    await openTape(page, link.url);
    const box = page.getByRole("checkbox", { name: /18 or older/ });
    await expect(box).not.toBeChecked();
    await page.getByRole("button", { name: "Accept the tape" }).click();
    await expect(page.getByText("Please confirm you're 18 or older.")).toBeVisible();
    await expect(box).toBeFocused();
    await page.waitForTimeout(1_000);
    expect(claims, "no claim request without 18+").toHaveLength(0);
    const { data: inv } = await admin()
      .from("invites")
      .select("status, claims")
      .eq("from_node_id", link.nodeId)
      .single();
    expect(inv).toEqual({ status: "open", claims: 0 });

    await checkAge(page);
    await page.getByRole("button", { name: "Accept the tape" }).click();
    // One decision at a time (brief §6 /t): the RENTED stamp lands, then the slip asks about the city. Nothing is
    // claimed until that answer.
    await expect(page.getByText(/^RENTED · DUE /).first()).toBeVisible({ timeout: T.short });
    expect(claims, "no claim before the city answer").toHaveLength(0);
    await page.getByRole("button", { name: "Yes, show my city" }).click();
    await page.waitForURL("**/curse", { timeout: T.long });
    expect(claims).toHaveLength(1);
    expect(JSON.parse(claims[0]!.postData() ?? "{}")).toMatchObject({ ageOk: true, cityOptIn: true });
  });
});

test.describe("FR-LINK-007 the passer's name in #f=", () => {
  /** A signed-in page for `p` whose root tape is at step 1, via the VCR's "Continue: pass it on". */
  async function passStep(browser: import("@playwright/test").Browser, p: Player) {
    const root = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(root.status, JSON.stringify(root.body)).toBe(200);
    const ctx = await newContext(browser, { player: p });
    const page = await ctx.newPage();
    const sent: string[] = [];
    ctx.on("request", (r) =>
      sent.push(`${r.url()}\n${JSON.stringify(r.headers())}\n${r.postData() ?? ""}`),
    );
    await page.goto("/curse");
    await page.getByTestId("vcr-continue").click({ timeout: T.long });
    await expect(page.getByRole("heading", { name: "Pass it to one friend" })).toBeVisible({
      timeout: T.short,
    });
    return { ctx, page, sent };
  }

  test("with a name typed: the link carries #f=<encoded name>, the server never sees it, the friend's tape shows it", async ({
    browser,
  }) => {
    const NAME = "Qx Fragsender";
    const s = await passStep(browser, await newPlayer());
    await s.page.getByLabel(/Your first name/).fill(NAME);
    const text = await makePass(s.page, 1);
    const m = /\/t\/([A-Za-z0-9_-]{22})#f=([^\s]+)/.exec(text);
    expect(m, text).not.toBeNull();
    expect(m![2]).toBe(encodeURIComponent(NAME));
    expect(decodeURIComponent(m![2]!)).toBe(NAME);

    // The friend opens it: the name is read on their device…
    const friendCtx = await newContext(browser);
    const friendSent: string[] = [];
    friendCtx.on("request", (r) =>
      friendSent.push(`${r.url()}\n${JSON.stringify(r.headers())}\n${r.postData() ?? ""}`),
    );
    const friend = await friendCtx.newPage();
    await friend.goto(`/t/${m![1]}#f=${m![2]}`);
    await expect(tape(friend).getByText(`from ${NAME}`, { exact: true })).toBeVisible({
      timeout: T.long,
    });

    // …and never sent anywhere by either browser (URLs, headers, bodies).
    const leaked = [...s.sent, ...friendSent].filter(
      (x) => /Fragsender/i.test(x) || /Fragsender/i.test(safeDecode(x)),
    );
    expect(leaked.map((x) => x.split("\n")[0])).toEqual([]);
    expect(
      s.sent.some((x) => x.includes("/api/curse/pass")),
      "the pass itself went to the server",
    ).toBe(true);
    await friendCtx.close();
    await s.ctx.close();
  });

  test("without a name: the link has no #f= and the friend's tape has no 'from' line", async ({
    browser,
  }) => {
    const s = await passStep(browser, await newPlayer());
    await expect(s.page.getByLabel(/Your first name/)).toHaveValue("");
    const text = await makePass(s.page, 1);
    const m = /\/t\/([A-Za-z0-9_-]{22})(\S*)/.exec(text);
    expect(m, text).not.toBeNull();
    expect(m![2], "nothing after the token").toBe("");
    expect(text).not.toContain("#f=");

    const friend = await (await newContext(browser)).newPage();
    await friend.goto(`/t/${m![1]}`);
    await expect(tape(friend).getByText("DAY 1 OF 7", { exact: true })).toBeVisible({
      timeout: T.long,
    });
    await expect(tape(friend).getByText(/^from /)).toHaveCount(0);
    await friend.context().close();
    await s.ctx.close();
  });
});

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

test.describe("FR-TAPE-010 reminders on return (days 1, 3 and 6)", () => {
  // The browser runs in UTC so the 19:00-local reminder times are fixed. Windows (§6.4, chain-core reminderSchedule):
  //   start = now − 1 h → before D1 19:00: no line;     start = now − 2 d → D1 due, D3 not yet;
  //   start = now − 4 d → D3 due, D6 not yet;           start = now − 7 d + 1 h → D6 due, deadline still ahead.
  async function setWindow(nodeId: string, startMs: number) {
    const { error } = await admin()
      .from("nodes")
      .update({
        cursed_at: new Date(startMs).toISOString(),
        deadline_at: new Date(startMs + 7 * DAY).toISOString(),
      })
      .eq("id", nodeId);
    expect(error).toBeNull();
  }
  const REMIND = {
    1: "The tape is still in your VCR. One text lifts it.",
    3: /^Halfway\. The static's getting louder/,
    6: "Last night of the curse. Your draft is ready.",
  } as const;

  async function vcrReady(page: Page) {
    await expect(page.getByRole("heading", { name: "Your tape" })).toBeVisible({ timeout: T.long });
    await expect(page.getByTestId("countdown")).toBeVisible({ timeout: T.short });
  }
  async function reminders(page: Page): Promise<number> {
    let n = 0;
    for (const r of Object.values(REMIND)) n += await page.getByText(r).count();
    return n;
  }

  test("an unlifted tape shows that day's line once per day; none before D1; none once lifted", async ({
    browser,
  }) => {
    const p = await newPlayer();
    const root = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(root.status).toBe(200);
    const nodeId = root.body.node.id as string;
    const ctx = await newContext(browser, { player: p, timezoneId: "UTC" });
    const page = await ctx.newPage();

    await setWindow(nodeId, Date.now() - 3_600_000);
    await page.goto("/curse");
    await vcrReady(page);
    expect(await reminders(page), "no line before D1 19:00").toBe(0);

    for (const [day, start] of [
      [1, Date.now() - 2 * DAY],
      [3, Date.now() - 4 * DAY],
      [6, Date.now() - 7 * DAY + 3_600_000],
    ] as const) {
      await setWindow(nodeId, start);
      await page.reload();
      await vcrReady(page);
      const line = page.getByRole("note").filter({ hasText: REMIND[day] });
      await expect(line, `D${day} line`).toBeVisible({ timeout: T.short });
      expect(await reminders(page), `only the D${day} line`).toBe(1);
      if (day === 3)
        await expect(line.getByRole("button", { name: "Pick a different ghost" })).toBeVisible();
      // Once per day: coming back later the same day shows nothing.
      await page.reload();
      await vcrReady(page);
      expect(await reminders(page), `D${day} line already seen today`).toBe(0);
    }
    await ctx.close();

    // A lifted tape gets no reminder, whatever day it is.
    const q = await newPlayer();
    const lifted = await liftedNode(q);
    const { data: row } = await admin().from("nodes").select("state").eq("id", lifted).single();
    expect(row!.state).toBe("lifted");
    await setWindow(lifted, Date.now() - 4 * DAY);
    const qctx = await newContext(browser, { player: q, timezoneId: "UTC" });
    const qp = await qctx.newPage();
    await qp.goto("/curse");
    await expect(qp.getByRole("heading", { name: "Your tape" })).toBeVisible({ timeout: T.long });
    await qp.waitForTimeout(1_000);
    expect(await reminders(qp)).toBe(0);
    await qctx.close();
  });
});
