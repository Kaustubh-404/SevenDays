// Validates: FR-GHOST-003, FR-GHOST-004, FR-GHOST-005, FR-GHOST-006, FR-GHOST-007, FR-GHOST-008, FR-GHOST-009, FR-BOND-002, FR-BOND-003, FR-BOND-006, FR-BOND-007, FR-BOND-008, FR-BOND-011, FR-BOND-013, FR-PROF-002, FR-PROF-008, FR-CANDLE-006, FR-SAFE-004, FR-PRIV-009 | Property: P-BOND-a, P-BOND-b, P-BOND-c, P-BOND-f, P-CANDLE-d, P-CANDLE-e, P-STATS-a
import { beforeAll, describe, expect, it } from "vitest";
import { admin, bondPlayers, cei, liftedNode, newPlayer, resetRateLimits, tokenOf, withHaunt } from "./helpers";

beforeAll(resetRateLimits);

async function dbStats() {
  return (await admin().from("stats").select("*").single()).data as Record<string, number>;
}

describe("remembered link (ghost) flow", () => {
  it("verify → heart → join (sender has a Haunt): L1, L2b, active bond, strongest response wins", async () => {
    const before = await dbStats();
    const sender = await newPlayer();
    const senderHandle = await withHaunt(sender);
    const nodeId = await liftedNode(sender);
    const gl = await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
    expect(gl.status).toBe(200);
    const token = tokenOf(gl.body.url);

    const ghost = await newPlayer();
    const own = await sender.call("POST", "/api/ghost-link/verify", { token, response: "none", clientEventId: cei() });
    expect(own.body.error.code).toBe("self_claim");

    const v = await ghost.call("POST", "/api/ghost-link/verify", { token, response: "none", clientEventId: cei() });
    expect(v.body.response).toBe("none");
    const h = await ghost.call("POST", "/api/ghost-link/verify", { token, response: "heart", clientEventId: cei() });
    expect(h.body.response).toBe("heart");
    // not_now never overwrites heart (FR-GHOST-009)
    const nn = await ghost.call("POST", "/api/ghost-link/verify", { token, response: "not_now", clientEventId: cei() });
    expect(nn.body.response).toBe("heart");
    // joined needs a Haunt
    const noHaunt = await ghost.call("POST", "/api/ghost-link/verify", { token, response: "joined", ageOk: true, clientEventId: cei() });
    expect(noHaunt.body.error.code).toBe("handle_required");
    await withHaunt(ghost);
    const j = await ghost.call("POST", "/api/ghost-link/verify", { token, response: "joined", ageOk: true, startCurse: true, clientEventId: cei() });
    expect(j.status).toBe(200);
    expect(j.body.bondStatus).toBe("active");
    expect(j.body.node.edge).toBe("ghost");

    const after = await dbStats();
    expect(after.verified - before.verified).toBe(1);
    expect(after.replies_verified - before.replies_verified).toBe(1);
    expect(after.ghosts_joined - before.ghosts_joined).toBe(1);
    expect(after.bonds - before.bonds).toBe(1);

    // the sender got a ghost_lit whisper (in-app only)
    const w = await sender.call("GET", "/api/whispers");
    expect(w.body.items.some((x: { kind: string }) => x.kind === "ghost_lit")).toBe(true);
    // both see each other
    const bonds = await sender.call("GET", "/api/bonds");
    expect(bonds.body.bonds.some((b: { status: string }) => b.status === "active")).toBe(true);
    expect(senderHandle).toBeTruthy();
  });

  it("join while the sender has no Haunt → pending auto_accept, activated when the sender claims (FR-BOND-007)", async () => {
    const sender = await newPlayer();
    const nodeId = await liftedNode(sender);
    const token = tokenOf((await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() })).body.url);
    const ghost = await newPlayer();
    await withHaunt(ghost);
    const j = await ghost.call("POST", "/api/ghost-link/verify", { token, response: "joined", ageOk: true, clientEventId: cei() });
    expect(j.body.bondStatus).toBe("pending");
    await withHaunt(sender);
    const { data } = await admin().from("bonds").select("status, stored_flame").eq("id", j.body.bondId).single();
    expect(data!.status).toBe("active");
    expect(Number(data!.stored_flame)).toBe(100);
  });

  it("two unwanted_contact reports disable ghost-link creation (FR-GHOST-008)", async () => {
    const sender = await newPlayer();
    const nodeId = await liftedNode(sender);
    const t1 = tokenOf((await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() })).body.url);
    for (let i = 0; i < 2; i++) {
      const g = await newPlayer();
      expect((await g.call("POST", "/api/ghost-link/report", { token: t1 })).status).toBe(200);
    }
    const again = await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
    expect(again.body.error.code).toBe("ghost_links_disabled");
  });
});

describe("The Haunt", () => {
  it("handles: pattern, reserved, taken; exact search only; identical 404 for blocked", async () => {
    const a = await newPlayer();
    const bad = await a.call("POST", "/api/haunt/claim", { handle: "admin", displayName: "Ann", costumeId: "bat", ageOk: true });
    expect(bad.body.error.code).toBe("handle_invalid");
    const ha = await withHaunt(a);
    const b = await newPlayer();
    const taken = await b.call("POST", "/api/haunt/claim", { handle: ha, displayName: "Ben", costumeId: "bat", ageOk: true });
    expect(taken.body.error.code).toBe("handle_taken");
    const hb = await withHaunt(b);
    const found = await a.call("GET", `/api/search?handle=${encodeURIComponent("@" + hb.toUpperCase())}`);
    expect(found.status).toBe(200);
    expect(found.body.result.handle).toBe(hb);
    expect(Object.keys(found.body.result.avatar)).toEqual(["kind", "costumeId"]);
    const prefix = await a.call("GET", `/api/search?handle=${hb.slice(0, -2)}`);
    expect(prefix.status).toBe(404);
    // blocked looks exactly like not found
    await b.call("POST", "/api/blocks", { handle: ha });
    const blocked = await a.call("GET", `/api/search?handle=${hb}`);
    expect(blocked.status).toBe(404);
    expect(blocked.body).toEqual(prefix.body);
    const prof = await a.call("GET", `/api/profile/${hb}`);
    expect(prof.status).toBe(404);
  });

  it("search is rate-limited at 5 per minute (FR-BOND-013)", async () => {
    const a = await newPlayer();
    await withHaunt(a);
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await a.call("GET", `/api/search?handle=nobody${i}xx`)).status);
    expect(codes.slice(0, 5).every((c) => c === 404)).toBe(true);
    expect(codes[5]).toBe(429);
  });

  it("request → accept: one row per pair, flame 100, bond_formed to both; relight +15 once per day", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    await withHaunt(a);
    const hb = await withHaunt(b);
    const req = await a.call("POST", "/api/bonds/request", { handle: hb });
    expect(req.body.bond.status).toBe("pending");
    const dup = await a.call("POST", "/api/bonds/request", { handle: hb });
    expect(dup.body.error.code).toBe("bond_exists");
    const acc = await b.call("POST", "/api/bonds/respond", { bondId: req.body.bond.id, accept: true });
    expect(acc.body.bond.status).toBe("active");
    const { count } = await admin().from("bonds").select("id", { count: "exact", head: true }).eq("id", req.body.bond.id);
    expect(count).toBe(1);
    // age the candle so a relight shows, then relight twice in one UTC day: the second is capped (P-CANDLE-e)
    await admin().from("bonds").update({ stored_flame: 60, last_event_at: new Date(Date.now() - 86400_000).toISOString() }).eq("id", req.body.bond.id);
    const r1 = await a.call("POST", `/api/bonds/${req.body.bond.id}/relight`);
    expect(r1.body.capped).toBe(false);
    expect(Math.round(r1.body.flame)).toBe(75);
    const r2 = await b.call("POST", `/api/bonds/${req.body.bond.id}/relight`);
    expect(r2.body.capped).toBe(true);
    expect(Math.round(r2.body.flame)).toBe(75);
    const wa = await a.call("GET", "/api/whispers");
    expect(wa.body.items.some((x: { kind: string }) => x.kind === "bond_formed")).toBe(true);
  });

  it("block cascade ends the bond, abandons shared rooms and leaves no active/pending bond (P-BOND-c)", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    await withHaunt(a);
    const hb = await withHaunt(b);
    const bondId = await bondPlayers(a, b);
    const room = await a.call("POST", "/api/rooms", { kind: "coffin_drop", bondId, clientRef: cei() });
    expect(room.body.status).toBe("active");
    await a.call("POST", "/api/blocks", { handle: hb });
    const { data: bond } = await admin().from("bonds").select("status, ended_reason").eq("id", bondId).single();
    expect(bond).toEqual({ status: "ended", ended_reason: "blocked" });
    const { data: r } = await admin().from("rooms").select("status").eq("id", room.body.roomId).single();
    expect(r!.status).toBe("abandoned");
    const again = await b.call("POST", "/api/bonds/request", { handle: (await a.call("GET", "/api/me")).body.profile.handle });
    expect(again.status).toBe(404);
  });

  it("Delete my Haunt removes server data and keeps the Spread intact (FR-PRIV-009)", async () => {
    const before = await dbStats();
    const a = await newPlayer();
    const b = await newPlayer();
    await withHaunt(a);
    await withHaunt(b);
    const nodeId = await liftedNode(a);
    const bondId = await bondPlayers(a, b);
    const del = await a.call("DELETE", "/api/profile", { confirm: "DELETE" });
    expect(del.status).toBe(200);
    const { data: node } = await admin().from("nodes").select("player_id, state").eq("id", nodeId).single();
    expect(node!.player_id).toBe("00000000-0000-4000-8000-0000000000d0");
    const { count: bonds } = await admin().from("bonds").select("id", { count: "exact", head: true }).eq("id", bondId);
    expect(bonds).toBe(0);
    const { count: prof } = await admin().from("profiles").select("player_id", { count: "exact", head: true }).eq("player_id", a.id);
    expect(prof).toBe(0);
    const { data: user } = await admin().auth.admin.getUserById(a.id);
    expect(user.user).toBeNull();
    const after = await dbStats();
    expect(after.cursed - before.cursed).toBe(1); // the anonymised node still counts
    const bView = await b.call("GET", "/api/bonds");
    expect(bView.body.bonds.length).toBe(0);
  });
});
