// Validates: FR-DEMO-005, FR-DEMO-002, FR-CURSE-008
// "Curse a real friend" from /demo: the same anonymous session that ran the demo starts a real root tape. A demo node
// that is still running never blocks it (it is retired silently); the new root is a normal node, never a demo one.
import { beforeAll, describe, expect, it } from "vitest";
import { admin, cei, newPlayer, resetRateLimits } from "./helpers";

const ACTIVE = ["received", "warmed", "summoned", "rewound"];

describe("/demo → a real tape (FR-DEMO-005)", () => {
  beforeAll(async () => {
    await resetRateLimits();
  });

  it("a running demo node is retired and a normal root node is created", async () => {
    const p = await newPlayer();
    const demo = await p.call("POST", "/api/curse/demo", { ageOk: true, clientEventId: cei() });
    expect(demo.status).toBe(200);
    expect(demo.body.node.isDemo).toBe(true);
    expect(ACTIVE).toContain(demo.body.node.state);

    const root = await p.call("POST", "/api/curse/root", { ageOk: true, cityOptIn: false, fromUsedInvite: false, clientEventId: cei() });
    expect(root.status).toBe(200);
    expect(root.body.node).toMatchObject({ edge: "root", depth: 0, parentId: null, isDemo: false, state: "received" });

    const { data: rows } = await admin().from("nodes").select("id, edge, state, is_demo").eq("player_id", p.id);
    const byId = new Map((rows ?? []).map((r) => [r.id as string, r]));
    expect(byId.get(demo.body.node.id)).toMatchObject({ is_demo: true, state: "broken" });
    expect(byId.get(root.body.node.id)).toMatchObject({ is_demo: false, edge: "root" });

    // /api/me now resumes the real tape.
    const me = await p.call("GET", "/api/me");
    expect(me.body.activeNode.id).toBe(root.body.node.id);
    expect(me.body.activeNode.isDemo).toBe(false);
  });

  it("a lifted demo node is left alone, and a real tape that is already running still answers already_cursed", async () => {
    const p = await newPlayer();
    const demo = (await p.call("POST", "/api/curse/demo", { ageOk: true, clientEventId: cei() })).body.node;
    await p.call("POST", "/api/curse/pass", { nodeId: demo.id, clientEventId: cei() });
    for (const event of ["warm", "summon", "reached_out"])
      await p.call("POST", "/api/curse/advance", { nodeId: demo.id, event, clientEventId: cei() });

    const root = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(root.status).toBe(200);
    expect(root.body.node.isDemo).toBe(false);
    const { data: lifted } = await admin().from("nodes").select("state").eq("id", demo.id).single();
    expect(lifted?.state).toBe("lifted");

    const again = await p.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("already_cursed");
  });
});
