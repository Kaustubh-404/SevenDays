// Validates: FR-CURSE-002, FR-CURSE-003, FR-CURSE-004, FR-CURSE-005, FR-CURSE-006, FR-CURSE-008, FR-CURSE-009, FR-CURSE-010, FR-CURSE-011, FR-CURSE-012, FR-CURSE-020, FR-LINK-002 | Property: P-CORE-j, P-STATS-a, P-LINK-a
import { describe, expect, it } from "vitest";
import { admin, BASE, cei, newPlayer, tokenOf } from "./helpers";

async function stats() {
  return (await (await fetch(BASE + "/api/stats", { cache: "no-store" })).json()) as Record<string, number>;
}
async function dbStats() {
  const { data } = await admin().from("stats").select("*").single();
  return data as Record<string, number>;
}

describe("curse loop over HTTP", () => {
  it("root → pass → claim → warm → summon → lift → passes 2–3, with idempotent replays", async () => {
    const before = await dbStats();
    const a = await newPlayer();
    const root = await a.call("POST", "/api/curse/root", { ageOk: true, cityOptIn: false, fromUsedInvite: false, clientEventId: cei() });
    expect(root.status).toBe(200);
    const nodeA = root.body.node;
    expect(nodeA.edge).toBe("root");
    expect(nodeA.depth).toBe(0);

    // a second root within 24 h with an active curse is refused
    const again = await a.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(again.body.error.code).toBe("already_cursed");

    // ghost step locked until pass 1
    const early = await a.call("POST", "/api/curse/advance", { nodeId: nodeA.id, event: "summon", clientEventId: cei() });
    expect(early.status).toBe(422);

    const passId = cei();
    const pass1 = await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: passId });
    expect(pass1.status).toBe(200);
    expect(pass1.body.passNumber).toBe(1);
    // idempotent replay returns the same URL
    const replay = await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: passId });
    expect(replay.headers.get("idempotent-replay")).toBe("true");
    expect(replay.body.url).toBe(pass1.body.url);
    const token = tokenOf(pass1.body.url);

    // crawler GETs of the tape page don't consume the invite (FR-LINK-002)
    for (const ua of ["WhatsApp/2.23.20 A", "facebookexternalhit/1.1", "Twitterbot/1.0", "Slackbot-LinkExpanding 1.0", "TelegramBot (like TwitterBot)"]) {
      // Own documentation-range IP so the 60/min link-page limiter (§15.6) is not shared with other test files.
      const r = await fetch(`${BASE}/t/${token}`, { headers: { "User-Agent": ua, "X-Forwarded-For": "198.51.100.7" } });
      expect(r.status).toBe(200);
      const html = await r.text();
      expect(html).toContain('property="og:image"');
      expect(html).toContain("YOU&#x27;VE BEEN CURSED");
    }
    const { data: inv } = await admin().from("invites").select("status, claims").eq("from_node_id", nodeA.id).single();
    expect(inv).toEqual({ status: "open", claims: 0 });

    // self-claim refused
    const self = await a.call("POST", "/api/curse/claim", { token, ageOk: true, cityOptIn: false, clientEventId: cei() });
    expect(self.body.error.code).toBe("self_claim");

    // age gate
    const b = await newPlayer();
    const noAge = await b.call("POST", "/api/curse/claim", { token, ageOk: false, cityOptIn: false, clientEventId: cei() });
    expect(noAge.body.error.code).toBe("age_required");

    // concurrent claims: exactly one winner (P-CORE-j)
    const c = await newPlayer();
    const [rb, rc] = await Promise.all([
      b.call("POST", "/api/curse/claim", { token, ageOk: true, cityOptIn: false, clientEventId: cei() }),
      c.call("POST", "/api/curse/claim", { token, ageOk: true, cityOptIn: false, clientEventId: cei() }),
    ]);
    const statuses = [rb.status, rc.status].sort();
    expect(statuses).toEqual([200, 409]);
    const winner = rb.status === 200 ? rb : rc;
    expect(winner.body.node.depth).toBe(1);
    expect(winner.body.node.edge).toBe("pass");
    const loser = rb.status === 200 ? rc : rb;
    expect(loser.body.error.code).toBe("already_claimed");

    // the curse moves on: warm → summon → reached_out (lift)
    for (const event of ["warm", "summon", "reached_out"]) {
      const r = await a.call("POST", "/api/curse/advance", { nodeId: nodeA.id, event, clientEventId: cei() });
      expect(r.status, event).toBe(200);
    }
    const me = await a.call("GET", "/api/me");
    expect(me.body.latestNode.state).toBe("lifted");
    expect(me.body.activeNode).toBeNull();

    // passes 2 and 3 after the lift; a 4th is refused
    expect((await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: cei() })).body.passNumber).toBe(2);
    expect((await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: cei() })).body.passNumber).toBe(3);
    const fourth = await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: cei() });
    expect(fourth.body.error.code).toBe("pass_limit");

    // reply self-report
    const yes = await a.call("POST", "/api/curse/advance", { nodeId: nodeA.id, event: "ghost_replied", value: "yes", clientEventId: cei() });
    expect(yes.body.node.replyLevel).toBe(1);

    // counters equal their definitions (P-STATS-a) — the triggers keep `stats` exact
    const after = await dbStats();
    expect(after.cursed - before.cursed).toBe(2);
    expect(after.passed - before.passed).toBe(1);
    expect(after.reached_out - before.reached_out).toBe(1);
    expect(after.lifted - before.lifted).toBe(1);
    expect(after.replies_self - before.replies_self).toBe(1);
    const { data: rec } = await admin().rpc("recompute_stats");
    expect((rec as { drift: boolean }).drift).toBe(false);
    const pub = await stats();
    expect(typeof pub.cursed).toBe("number");
  });

  it("a player with an active curse can't claim another invite, and the invite stays open", async () => {
    const a = await newPlayer();
    const nodeA = (await a.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body.node;
    const pass = await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: cei() });
    const b = await newPlayer();
    await b.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    const res = await b.call("POST", "/api/curse/claim", { token: tokenOf(pass.body.url), ageOk: true, clientEventId: cei() });
    expect(res.body.error.code).toBe("already_cursed");
    const { data } = await admin().from("invites").select("status").eq("from_node_id", nodeA.id).single();
    expect(data!.status).toBe("open");
  });

  it("break revokes open invites; the dead link reads as expired", async () => {
    const a = await newPlayer();
    const nodeA = (await a.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body.node;
    const pass = await a.call("POST", "/api/curse/pass", { nodeId: nodeA.id, clientEventId: cei() });
    const br = await a.call("POST", "/api/curse/advance", { nodeId: nodeA.id, event: "break", clientEventId: cei() });
    expect(br.body.node.state).toBe("broken");
    const b = await newPlayer();
    const res = await b.call("POST", "/api/curse/claim", { token: tokenOf(pass.body.url), ageOk: true, clientEventId: cei() });
    expect(res.body.error.code).toBe("invite_expired");
  });
});
