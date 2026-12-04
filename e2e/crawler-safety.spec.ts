// Validates: FR-LINK-002, FR-LINK-003, FR-LINK-004 | E2E-05
// Crawler-safe GETs (§13.9): link previews from WhatsApp, Facebook, X, Slack and Telegram fetch /t /r /h /s /g and their
// OG images with GET and HEAD. None of that may claim, verify, join, vote or count anything: every invite stays open and
// the tracked rows are byte-for-byte unchanged (read with the service-role client). Along the way it checks what the
// previews get: server-rendered OG/Twitter tags on /t and /r (FR-LINK-003) and 1200×630 PNG/JPEG cards ≤ 300 KB served
// immutable (FR-LINK-004).
import {
  admin,
  api,
  bondPlayers,
  BASE_URL,
  cei,
  expect,
  hauntPlayer,
  liftedNode,
  newPlayer,
  rootWithPass,
  test,
  tokenHash,
  tokenOf,
} from "./fixtures";

test.skip(
  ({ isMobile }) => !isMobile,
  "HTTP-only scenario (no viewport): runs once, with the phone projects",
);

const CRAWLERS: Record<string, string> = {
  WhatsApp: "WhatsApp/2.23.20.0 A",
  facebookexternalhit: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  Twitterbot: "Twitterbot/1.0",
  Slackbot: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  TelegramBot: "TelegramBot (like TwitterBot)",
};

async function crawl(path: string, ua: string, method: "GET" | "HEAD", ip: string) {
  const res = await fetch(BASE_URL + path, {
    method,
    redirect: "follow",
    headers: {
      "User-Agent": ua,
      Accept: "text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.8",
      ...(process.env.VERCEL_AUTOMATION_BYPASS_SECRET
        ? { "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET }
        : {}),
      ...(/localhost|127\.0\.0\.1/.test(BASE_URL) ? { "x-forwarded-for": ip } : {}),
    },
  });
  const body = method === "GET" ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
  return {
    status: res.status,
    type: res.headers.get("content-type") ?? "",
    cache: res.headers.get("cache-control") ?? "",
    body,
  };
}

/** <meta property|name="key" content="…"> from server-rendered HTML. */
const metaOf = (html: string, key: string): string | null => {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)="${key.replace(/[:]/g, "\\$&")}"[^>]+content="([^"]*)"`,
  );
  return (
    re
      .exec(html)?.[1]
      ?.replace(/&amp;/g, "&")
      .replace(/&#x27;/g, "'") ?? null
  );
};
/** Width × height of a PNG (IHDR) or JPEG (SOF0/2). */
function imageSize(b: Buffer): [number, number] | null {
  if (b.subarray(1, 4).toString("latin1") === "PNG")
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      const marker = b[i + 1]!;
      if (marker === 0xc0 || marker === 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

const ogImageOf = (html: string): string | null => {
  const m =
    /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/.exec(html) ??
    /<meta[^>]+content="([^"]+)"[^>]+property="og:image"/.exec(html);
  return m
    ? new URL(m[1]!.replace(/&amp;/g, "&"), BASE_URL).pathname +
        (new URL(m[1]!.replace(/&amp;/g, "&"), BASE_URL).search ?? "")
    : null;
};

test("E2E-05 link previews (GET + HEAD, five crawlers) change nothing", async () => {
  test.setTimeout(180_000);
  // --- one live link of each kind ---------------------------------------------------------------------------------
  const curser = await newPlayer();
  const t = await rootWithPass(curser);

  const sender = await newPlayer();
  const sentNode = await liftedNode(sender);
  const gl = await sender.call("POST", "/api/ghost-link", {
    nodeId: sentNode,
    clientEventId: cei(),
  });
  expect(gl.status).toBe(200);
  const r = tokenOf(gl.body.url);

  const a = await hauntPlayer("crwa");
  const b = await hauntPlayer("crwb");
  await bondPlayers(a, b);
  const inv = await a.call("POST", "/api/bonds/invite", { clientRef: cei() });
  expect(inv.status).toBe(200);
  const h = tokenOf(inv.body.url);
  const soon = (hrs: number) => new Date(Date.now() + hrs * 3_600_000).toISOString();
  const sm = await a.call("POST", "/api/summons", {
    kind: "call",
    title: "Crawler check",
    inviteeHandles: [b.handle],
    options: [{ startsAt: soon(30) }, { startsAt: soon(54) }],
    tz: "Asia/Kolkata",
    clientRef: cei(),
  });
  expect(sm.status).toBe(200);
  const s = tokenOf(sm.body.summon.url);
  const room = await a.call("POST", "/api/rooms", { kind: "coffin_drop", clientRef: cei() });
  expect(room.status).toBe(200);
  const g = tokenOf(room.body.url);

  // --- what must not change ---------------------------------------------------------------------------------------
  const db = admin();
  const snapshot = async () => {
    const [
      inviteRow,
      ghostRow,
      bondInv,
      summon,
      summonMembers,
      summonVotes,
      roomRow,
      roomMembers,
      nodeCount,
      events,
    ] = await Promise.all([
      db
        .from("invites")
        .select("status, claims, claimed_node_id")
        .eq("token_hash", tokenHash(t.token))
        .single(),
      db
        .from("ghost_links")
        .select("verified_at, response, joined_player_id, joined_node_id, revoked_at")
        .eq("token_hash", tokenHash(r))
        .single(),
      db.from("bond_invites").select("status, claimed_by").eq("token_hash", tokenHash(h)).single(),
      db
        .from("summons")
        .select("id, status, confirmed_option_id")
        .eq("token_hash", tokenHash(s))
        .single(),
      db
        .from("summon_members")
        .select("player_id", { count: "exact", head: true })
        .eq("summon_id", sm.body.summon.id),
      db
        .from("summon_votes")
        .select("option_id", { count: "exact", head: true })
        .in(
          "option_id",
          sm.body.summon.options.map((o: { id: string }) => o.id),
        ),
      db
        .from("rooms")
        .select("status, version, state")
        .eq("invite_token_hash", tokenHash(g))
        .single(),
      db
        .from("room_members")
        .select("player_id", { count: "exact", head: true })
        .eq("room_id", room.body.roomId),
      db
        .from("nodes")
        .select("id", { count: "exact", head: true })
        .in("root_id", [t.nodeId, sentNode]),
      db
        .from("events")
        .select("id", { count: "exact", head: true })
        .in("node_id", [t.nodeId, sentNode]),
    ]);
    for (const q of [inviteRow, ghostRow, bondInv, summon, roomRow])
      expect(q.error, JSON.stringify(q.error)).toBeNull();
    return {
      invite: inviteRow.data,
      ghostLink: ghostRow.data,
      bondInvite: bondInv.data,
      summon: summon.data,
      summonMembers: summonMembers.count,
      summonVotes: summonVotes.count,
      room: roomRow.data,
      roomMembers: roomMembers.count,
      nodesUnderRoots: nodeCount.count,
      eventsOnNodes: events.count,
    };
  };
  const before = await snapshot();
  expect(before.invite).toMatchObject({ status: "open", claims: 0 });
  expect(before.ghostLink).toMatchObject({ verified_at: null, response: "none" });
  expect(before.bondInvite).toMatchObject({ status: "open", claimed_by: null });
  expect(before.room).toMatchObject({ status: "waiting" });

  // --- crawl everything --------------------------------------------------------------------------------------------
  const pages = [`/t/${t.token}`, `/r/${r}`, `/h/${h}`, `/s/${s}`, `/g/${g}`];
  const images = new Set<string>();
  let n = 0;
  for (const [name, ua] of Object.entries(CRAWLERS)) {
    const ip = `198.51.100.${10 + n++}`;
    for (const path of pages) {
      const got = await crawl(path, ua, "GET", ip);
      expect(got.status, `${name} GET ${path}`).toBe(200);
      expect(got.type).toContain("text/html");
      const html = got.body.toString("utf8");
      expect(html, `${name} GET ${path} has og:title`).toMatch(/property="og:title"/);
      if (path.startsWith("/t/") || path.startsWith("/r/")) {
        // FR-LINK-003: the full set of tags, server-rendered, with an absolute image URL and no personal data.
        for (const k of ["og:title", "og:description", "og:url", "og:image", "og:type"])
          expect(metaOf(html, k), `${path} ${k}`).toBeTruthy();
        expect(metaOf(html, "twitter:card")).toBe("summary_large_image");
        expect(metaOf(html, "og:image")).toMatch(/^https?:\/\//);
        expect(metaOf(html, "og:title")).toBe(
          path.startsWith("/t/") ? "YOU'VE BEEN CURSED" : "Someone remembered you",
        );
      }
      const og = ogImageOf(html);
      expect(og, `${name} GET ${path} has og:image`).not.toBeNull();
      images.add(og!);
      const head = await crawl(path, ua, "HEAD", ip);
      expect(head.status, `${name} HEAD ${path}`).toBe(200);
    }
  }
  // /t and /r have their own generated cards; /h /s /g use static cards.
  expect([...images].some((u) => u.startsWith(`/t/${t.token}/opengraph-image`))).toBe(true);
  expect([...images].some((u) => u.startsWith(`/r/${r}/opengraph-image`))).toBe(true);
  n = 0;
  for (const [name, ua] of Object.entries(CRAWLERS)) {
    const ip = `198.51.101.${10 + n++}`;
    for (const img of images) {
      const got = await crawl(img, ua, "GET", ip);
      expect(got.status, `${name} GET ${img}`).toBe(200);
      expect(got.type, `${name} GET ${img}`).toMatch(/^image\//);
      expect(got.body.length).toBeGreaterThan(1000);
      // FR-LINK-004: 1200×630, PNG or JPEG, ≤ 300 KB, cached immutably.
      expect(got.type, img).toMatch(/^image\/(png|jpeg)/);
      expect(imageSize(got.body), img).toEqual([1200, 630]);
      expect(got.body.length, `${img} ≤ 300 KB`).toBeLessThanOrEqual(300 * 1024);
      expect(got.cache, img).toMatch(/public.*max-age=31536000.*immutable/);
      const head = await crawl(img, ua, "HEAD", ip);
      expect(head.status, `${name} HEAD ${img}`).toBe(200);
    }
  }

  // --- nothing moved -------------------------------------------------------------------------------------------------
  const after = await snapshot();
  expect(after).toEqual(before);

  // …and the links still work for their real recipients: the /t invite is claimable after all that.
  const human = await newPlayer();
  const claim = await human.call("POST", "/api/curse/claim", {
    token: t.token,
    ageOk: true,
    cityOptIn: false,
    clientEventId: cei(),
  });
  expect(claim.status).toBe(200);
  const stillGood = await api("GET", `/api/stats?e2e=${Date.now()}`);
  expect(stillGood.status).toBe(200);
});
