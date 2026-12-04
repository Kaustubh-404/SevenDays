// Validates: FR-SAFE-003, FR-GHOST-002
// No free text from one person reaches someone who isn't their bond (§15.2 T4, §15.9). The sender below writes free text
// the server does know (a Haunt display name and epitaph) plus a canary they try to attach to the tape:
//   - the curse paths have no field for sender text at all: pass, candle-link and reach-out requests that carry one are
//     refused (strict schemas), and the stored invite / ghost-link rows hold none of it;
//   - the person who opens the pass link (/t) and the ghost who opens the candle link (/r) get fixed copy only: the
//     server-rendered pages and every API answer they receive (claim, /api/me, verify) contain none of the sender's text;
//   - in The Haunt, a non-bond looking the sender up gets the minimal card (no epitaph), a bond gets the epitaph
//     (control), and a plan's text can't be addressed to a non-bond.
// The first name in `#f=` is the one exception the spec allows: typed by the sender into their own link, read on the
// recipient's device, never sent to the server (FR-LINK-007; e2e/tape.spec.ts).
import { beforeAll, describe, expect, it } from "vitest";
import {
  admin,
  BASE,
  bondPlayers,
  cei,
  newPlayer,
  resetRateLimits,
  testIp,
  tokenOf,
  uniqueHandle,
  withHaunt,
  type Player,
} from "./helpers";

beforeAll(resetRateLimits);

const DISPLAY = "Qzfreetext Sendername";
const EPITAPH = "Still owes me a samosa from the canteen";
const CANARY = "Qzcanary note for my ghost";
const player = () => newPlayer({ ip: testIp() });

type Sender = { p: Player; handle: string; nodeId: string; passToken: string; candleToken: string };

async function sender(): Promise<Sender> {
  const p = await player();
  const handle = uniqueHandle("ftx");
  const claim = await p.call("POST", "/api/haunt/claim", {
    handle,
    displayName: DISPLAY,
    epitaph: EPITAPH,
    costumeId: "pumpkin",
    ageOk: true,
    tz: "Asia/Kolkata",
  });
  expect(claim.status, JSON.stringify(claim.body)).toBe(200);
  const root = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
  expect(root.status, JSON.stringify(root.body)).toBe(200);
  const nodeId = root.body.node.id as string;

  // There is nowhere to put a message: the pass request with one is refused, the plain one works.
  const withNote = await p.call("POST", "/api/curse/pass", {
    nodeId,
    clientEventId: cei(),
    message: CANARY,
  });
  expect(withNote.status).toBe(422);
  expect(withNote.body.error.code).toBe("invalid_request");
  const pass = await p.call("POST", "/api/curse/pass", { nodeId, clientEventId: cei() });
  expect(pass.status, JSON.stringify(pass.body)).toBe(200);
  for (const event of ["warm", "summon"]) {
    const adv = await p.call("POST", "/api/curse/advance", { nodeId, event, clientEventId: cei() });
    expect(adv.status, JSON.stringify(adv.body)).toBe(200);
  }
  // Same for the candle link and the reach-out itself.
  const glNote = await p.call("POST", "/api/ghost-link", {
    nodeId,
    clientEventId: cei(),
    message: CANARY,
  });
  expect(glNote.status).toBe(422);
  const gl = await p.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
  expect(gl.status, JSON.stringify(gl.body)).toBe(200);
  const outNote = await p.call("POST", "/api/curse/advance", {
    nodeId,
    event: "reached_out",
    clientEventId: cei(),
    text: CANARY,
  });
  expect(outNote.status).toBe(422);
  const out = await p.call("POST", "/api/curse/advance", {
    nodeId,
    event: "reached_out",
    clientEventId: cei(),
  });
  expect(out.status, JSON.stringify(out.body)).toBe(200);
  return {
    p,
    handle,
    nodeId,
    passToken: tokenOf(pass.body.url),
    candleToken: tokenOf(gl.body.url),
  };
}

/** Every piece of the sender's own text, as it could appear raw or HTML/JSON-escaped. */
function leaks(hay: string, s: Pick<Sender, "handle">): string[] {
  const needles = [
    DISPLAY,
    "Qzfreetext",
    "Sendername",
    EPITAPH,
    "samosa",
    CANARY,
    "Qzcanary",
    s.handle,
  ];
  const low = hay.toLowerCase();
  return needles.filter((n) => low.includes(n.toLowerCase()));
}

async function page(path: string): Promise<string> {
  const res = await fetch(BASE + path, {
    headers: { "X-Forwarded-For": testIp(), Accept: "text/html" },
  });
  expect(res.status, path).toBe(200);
  return res.text();
}

describe("FR-SAFE-003 the curse carries no sender text", () => {
  let s: Sender;
  beforeAll(async () => {
    s = await sender();
  });

  it("the stored invite and candle-link rows hold none of the sender's text", async () => {
    const { data: inv } = await admin().from("invites").select("*").eq("from_node_id", s.nodeId);
    const { data: gl } = await admin().from("ghost_links").select("*").eq("node_id", s.nodeId);
    expect(inv!.length).toBeGreaterThan(0);
    expect(gl!.length).toBe(1);
    expect(leaks(JSON.stringify(inv), s)).toEqual([]);
    expect(leaks(JSON.stringify(gl), s)).toEqual([]);
  });

  it("the pass recipient sees fixed tape copy only: /t page, claim answer, /api/me", async () => {
    const html = await page(`/t/${s.passToken}`);
    expect(html).toMatch(/YOU(&#x27;|')VE BEEN CURSED/); // the fixed tape copy rendered…
    expect(leaks(html, s)).toEqual([]); // …and nothing the sender wrote
    const r = await player();
    const claim = await r.call("POST", "/api/curse/claim", {
      token: s.passToken,
      ageOk: true,
      cityOptIn: false,
      clientEventId: cei(),
    });
    expect(claim.status, JSON.stringify(claim.body)).toBe(200);
    expect(leaks(JSON.stringify(claim.body), s)).toEqual([]);
    const me = await r.call("GET", "/api/me");
    expect(me.status).toBe(200);
    expect(leaks(JSON.stringify(me.body), s)).toEqual([]);
  });

  it("the ghost sees a candle page with no sender text, and their answers carry none either", async () => {
    const html = await page(`/r/${s.candleToken}`);
    expect(html).toContain("Someone remembered you");
    expect(leaks(html, s)).toEqual([]);
    const g = await player();
    for (const response of ["none", "heart"] as const) {
      const v = await g.call("POST", "/api/ghost-link/verify", {
        token: s.candleToken,
        response,
        clientEventId: cei(),
      });
      expect(v.status, JSON.stringify(v.body)).toBe(200);
      expect(leaks(JSON.stringify(v.body), s)).toEqual([]);
    }
    expect(leaks(JSON.stringify((await g.call("GET", "/api/me")).body), s)).toEqual([]);
  });
});

describe("FR-SAFE-003 Haunt text reaches bonds only", () => {
  it("a non-bond gets the minimal card without the epitaph; a bond gets the epitaph", async () => {
    const s = await sender();
    const stranger = await player();
    await withHaunt(stranger);
    const asStranger = await stranger.call("GET", `/api/profile/${s.handle}`);
    expect(asStranger.status, JSON.stringify(asStranger.body)).toBe(200);
    expect(asStranger.body.kind).toBe("minimal");
    expect(JSON.stringify(asStranger.body)).not.toContain(EPITAPH);
    expect(Object.keys(asStranger.body.profile).sort()).toEqual([
      "avatar",
      "displayName",
      "handle",
    ]);

    const friend = await player();
    await withHaunt(friend);
    await bondPlayers(s.p, friend);
    const asBond = await friend.call("GET", `/api/profile/${s.handle}`);
    expect(asBond.body.kind).toBe("bonded");
    expect(asBond.body.profile.epitaph).toBe(EPITAPH);
  });

  it("a plan (summon) can't be addressed to a non-bond, so its text is never delivered", async () => {
    const s = await sender();
    const stranger = await player();
    const strangerHandle = await withHaunt(stranger);
    const at = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    const r = await s.p.call("POST", "/api/summons", {
      kind: "call",
      title: "Qzcanary plan",
      inviteeHandles: [strangerHandle],
      options: [{ startsAt: at(48) }, { startsAt: at(72) }],
      tz: "Asia/Kolkata",
      clientRef: cei(),
    });
    expect(r.status, JSON.stringify(r.body)).toBeGreaterThanOrEqual(400);
    expect(r.body.error.code).toBe("not_bonded");
    const { data } = await admin().from("summons").select("id").eq("title", "Qzcanary plan");
    expect(data).toEqual([]);
    const theirs = await stranger.call("GET", "/api/summons");
    expect(JSON.stringify(theirs.body)).not.toContain("Qzcanary");
  });
});
