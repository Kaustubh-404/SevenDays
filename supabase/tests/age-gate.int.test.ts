// Validates: FR-SAFE-001
// The 18+ gate on the server (§15.10, §10.5.1): every route that claims or starts a tape (POST /api/curse/root, /claim,
// /demo, and /api/ghost-link/verify with response "joined" + startCurse) and the Haunt claim (POST /api/haunt/claim)
// refuses a request without the self-declared confirmation: `ageOk: false` → 403 age_required, a missing or
// non-boolean `ageOk` → 422 invalid_request. A refused request changes nothing (no node, no profile, no bond, the
// invite stays open, the player is not recorded as 18+). The same request with `ageOk: true` succeeds (control). The UI
// half (the rules card blocks "Accept the tape" until the box is ticked) is e2e/tape.spec.ts.
import { beforeAll, describe, expect, it } from "vitest";
import {
  admin,
  cei,
  liftedNode,
  newPlayer,
  resetRateLimits,
  testIp,
  tokenOf,
  uniqueHandle,
  withHaunt,
  type Player,
} from "./helpers";

beforeAll(resetRateLimits);

const player = () => newPlayer({ ip: testIp() });

async function nodesOf(p: Player) {
  const { data } = await admin().from("nodes").select("id, edge, state").eq("player_id", p.id);
  return data ?? [];
}
async function ageOkOf(p: Player): Promise<boolean | null> {
  const { data } = await admin().from("players").select("age_ok").eq("id", p.id).maybeSingle();
  return (data as { age_ok: boolean } | null)?.age_ok ?? null;
}
const refusedAge = (r: { status: number; body: { error?: { code?: string } } }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(403);
  expect(r.body.error?.code).toBe("age_required");
};
const refusedShape = (r: { status: number; body: { error?: { code?: string } } }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(422);
  expect(r.body.error?.code).toBe("invalid_request");
};

async function rootWithPass() {
  const owner = await player();
  const root = await owner.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
  expect(root.status, JSON.stringify(root.body)).toBe(200);
  const pass = await owner.call("POST", "/api/curse/pass", {
    nodeId: root.body.node.id,
    clientEventId: cei(),
  });
  expect(pass.status, JSON.stringify(pass.body)).toBe(200);
  return { nodeId: root.body.node.id as string, token: tokenOf(pass.body.url) };
}

describe("FR-SAFE-001 starting a tape needs the 18+ confirmation", () => {
  it("POST /api/curse/root: refused without it, nothing created; accepted with it", async () => {
    const p = await player();
    refusedAge(await p.call("POST", "/api/curse/root", { ageOk: false, clientEventId: cei() }));
    refusedShape(await p.call("POST", "/api/curse/root", { clientEventId: cei() }));
    refusedShape(await p.call("POST", "/api/curse/root", { ageOk: "yes", clientEventId: cei() }));
    expect(await nodesOf(p)).toEqual([]);
    expect(await ageOkOf(p)).not.toBe(true);

    const ok = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await nodesOf(p)).map((n) => n.edge)).toEqual(["root"]);
    expect(await ageOkOf(p)).toBe(true);
  });

  it("POST /api/curse/claim: refused without it, the invite stays open; accepted with it", async () => {
    const link = await rootWithPass();
    const p = await player();
    refusedAge(
      await p.call("POST", "/api/curse/claim", {
        token: link.token,
        ageOk: false,
        cityOptIn: false,
        clientEventId: cei(),
      }),
    );
    refusedShape(
      await p.call("POST", "/api/curse/claim", {
        token: link.token,
        cityOptIn: false,
        clientEventId: cei(),
      }),
    );
    expect(await nodesOf(p)).toEqual([]);
    expect(await ageOkOf(p)).not.toBe(true);
    const { data: inv } = await admin()
      .from("invites")
      .select("status, claims")
      .eq("from_node_id", link.nodeId)
      .eq("kind", "pass")
      .single();
    expect(inv).toEqual({ status: "open", claims: 0 });

    const ok = await p.call("POST", "/api/curse/claim", {
      token: link.token,
      ageOk: true,
      cityOptIn: false,
      clientEventId: cei(),
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await nodesOf(p)).map((n) => n.edge)).toEqual(["pass"]);
    expect(await ageOkOf(p)).toBe(true);
  });

  it("POST /api/curse/demo: refused without it; accepted with it", async () => {
    const p = await player();
    refusedAge(await p.call("POST", "/api/curse/demo", { ageOk: false, clientEventId: cei() }));
    refusedShape(await p.call("POST", "/api/curse/demo", { clientEventId: cei() }));
    expect(await nodesOf(p)).toEqual([]);
    expect(await ageOkOf(p)).not.toBe(true);

    const ok = await p.call("POST", "/api/curse/demo", { ageOk: true, clientEventId: cei() });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await nodesOf(p)).map((n) => n.edge)).toEqual(["demo"]);
  });

  it("joining from a candle link and starting a tape there: refused without it, nothing joined", async () => {
    const sender = await player();
    await withHaunt(sender);
    const nodeId = await liftedNode(sender);
    const gl = await sender.call("POST", "/api/ghost-link", { nodeId, clientEventId: cei() });
    expect(gl.status, JSON.stringify(gl.body)).toBe(200);
    const token = tokenOf(gl.body.url);

    // A ghost without a Haunt: the age check comes first.
    const fresh = await player();
    refusedAge(
      await fresh.call("POST", "/api/ghost-link/verify", {
        token,
        response: "joined",
        ageOk: false,
        startCurse: true,
        clientEventId: cei(),
      }),
    );
    refusedAge(
      await fresh.call("POST", "/api/ghost-link/verify", {
        token,
        response: "joined",
        startCurse: true,
        clientEventId: cei(),
      }),
    );
    expect(await nodesOf(fresh)).toEqual([]);

    // A ghost with a Haunt still has to confirm for this join.
    const ghost = await player();
    await withHaunt(ghost);
    refusedAge(
      await ghost.call("POST", "/api/ghost-link/verify", {
        token,
        response: "joined",
        ageOk: false,
        startCurse: true,
        clientEventId: cei(),
      }),
    );
    expect(await nodesOf(ghost)).toEqual([]);
    const { data: link } = await admin()
      .from("ghost_links")
      .select("response, joined_player_id, joined_node_id")
      .eq("node_id", nodeId)
      .single();
    expect(link).toEqual({ response: "none", joined_player_id: null, joined_node_id: null });
    const { count: bonds } = await admin()
      .from("bonds")
      .select("id", { count: "exact", head: true })
      .or(
        `and(player_lo.eq.${sender.id},player_hi.eq.${ghost.id}),and(player_lo.eq.${ghost.id},player_hi.eq.${sender.id})`,
      );
    expect(bonds).toBe(0);

    const ok = await ghost.call("POST", "/api/ghost-link/verify", {
      token,
      response: "joined",
      ageOk: true,
      startCurse: true,
      clientEventId: cei(),
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.node?.edge).toBe("ghost");
    expect((await nodesOf(ghost)).map((n) => n.edge)).toEqual(["ghost"]);
  });
});

describe("FR-SAFE-001 claiming a Haunt needs the 18+ confirmation", () => {
  it("POST /api/haunt/claim: refused without it, no profile; accepted with it", async () => {
    const p = await player();
    const handle = uniqueHandle("age");
    const body = {
      handle,
      displayName: "Agegate Testghost",
      costumeId: "pumpkin",
      tz: "Asia/Kolkata",
    };
    refusedAge(await p.call("POST", "/api/haunt/claim", { ...body, ageOk: false }));
    refusedShape(await p.call("POST", "/api/haunt/claim", body));
    const none = await admin().from("profiles").select("player_id").eq("player_id", p.id);
    expect(none.data).toEqual([]);
    expect(await ageOkOf(p)).not.toBe(true);
    expect((await p.call("GET", `/api/haunt/available?handle=${handle}`)).body).toMatchObject({
      available: true,
    });

    const ok = await p.call("POST", "/api/haunt/claim", { ...body, ageOk: true });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.profile.handle).toBe(handle);
    expect(await ageOkOf(p)).toBe(true);
  });
});
