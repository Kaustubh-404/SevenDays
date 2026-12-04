// Validates: FR-LINK-002, FR-CURSE-015, FR-PRIV-003, FR-OPS-001, FR-OPS-002, FR-CANDLE-001, FR-CANDLE-004 | Property: P-LINK-a, P-CANDLE-f, P-CANDLE-h, P-CANDLE-i, P-STATS-a
import { createClient } from "@supabase/supabase-js";
import fc from "fast-check";
import { beforeAll, describe, expect, it } from "vitest";
import { flameNow } from "@sd/haunt-core";
import { admin, APP_URL_, cei, liftedNode, newPlayer, resetRateLimits, tokenOf, withHaunt, bondPlayers } from "./helpers";

beforeAll(resetRateLimits);

const TABLES = ["players", "nodes", "invites", "ghost_links", "events", "rate_limits", "profiles", "bonds", "bond_events",
  "bond_invites", "blocks", "reports", "whispers", "polaroids", "polaroid_tags", "reactions", "summons", "summon_members",
  "summon_options", "summon_votes", "rooms", "room_members", "room_moves"];

describe("row-level security smoke (§12.9, T12)", () => {
  it("anon reads nothing but stats; users read only their own rows; no client writes", async () => {
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    for (const t of TABLES) {
      const { data } = await anon.from(t).select("*").limit(1);
      expect(data ?? [], t).toEqual([]);
    }
    expect((await anon.from("stats").select("cursed")).data?.length).toBe(1);
    const a = await newPlayer();
    const b = await newPlayer();
    await liftedNode(a);
    await liftedNode(b);
    const asA = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${a.token}` } },
    });
    const { data: nodes } = await asA.from("nodes").select("player_id");
    expect(nodes!.every((n) => n.player_id === a.id)).toBe(true);
    for (const t of ["nodes", "players", "whispers", "bonds", "profiles"]) {
      const ins = await asA.from(t).insert({ id: crypto.randomUUID() } as never);
      expect(ins.error, `insert ${t}`).not.toBeNull();
    }
    const upd = await asA.from("nodes").update({ state: "lifted" }).eq("player_id", a.id).select();
    expect(upd.data ?? []).toEqual([]);
    const rpc = await asA.rpc("claim_invite", { p_token_hash: "\\x00", p_claimer: a.id, p_now: new Date().toISOString(), p_client_event_id: cei(), p_city: null });
    expect(rpc.error).not.toBeNull();
  });
});

describe("GET never changes state (P-LINK-a)", () => {
  it("crawler and browser GETs of every link page, OG image and public API leave every table unchanged", async () => {
    const a = await newPlayer();
    await withHaunt(a);
    const nodeId = (await a.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body.node.id;
    const t = tokenOf((await a.call("POST", "/api/curse/pass", { nodeId, clientEventId: cei() })).body.url);
    const room = await a.call("POST", "/api/rooms", { kind: "since_we_last_spoke", clientRef: cei() });
    const h = tokenOf((await a.call("POST", "/api/bonds/invite", { clientRef: cei() })).body.url);
    const counts = async () => {
      const out: Record<string, unknown> = {};
      for (const tb of TABLES.filter((x) => x !== "rate_limits" && x !== "events")) {
        const { count } = await admin().from(tb).select("*", { count: "exact", head: true });
        out[tb] = count;
      }
      const { data: inv } = await admin().from("invites").select("status, claims").eq("from_node_id", nodeId);
      const { data: st } = await admin().from("stats").select("*").single();
      const { data: r } = await admin().from("rooms").select("version, status").eq("id", room.body.roomId).single();
      return { out, inv, st: { ...st, updated_at: null, last_broadcast_at: null }, r };
    };
    const before = await counts();
    const paths = [`/t/${t}`, `/t/${t}/opengraph-image`, `/r/AAAAAAAAAAAAAAAAAAAAAA`, `/r/AAAAAAAAAAAAAAAAAAAAAA/opengraph-image`,
      `/g/${tokenOf(room.body.url)}`, `/h/${h}`, `/s/AAAAAAAAAAAAAAAAAAAAAA`, `/api/stats`, `/api/chain`, `/api/health`];
    for (const ua of ["WhatsApp/2.23.20 A", "facebookexternalhit/1.1", "Twitterbot/1.0", "Slackbot 1.0", "TelegramBot", "Mozilla/5.0"]) {
      for (const p of paths) {
        for (const method of ["GET", "HEAD"]) {
          const res = await fetch(APP_URL_ + p, { method, headers: { "User-Agent": ua, "X-Forwarded-For": "198.51.100.8" } });
          expect(res.status, `${method} ${p}`).toBeLessThan(500);
        }
      }
    }
    const after = await counts();
    expect(after).toEqual(before);
  });
});

describe("sweep (FR-OPS-002)", () => {
  it("requires CRON_SECRET; lapses overdue curses; band-entry whisper once (P-CANDLE-h)", async () => {
    const res = await fetch(APP_URL_ + "/api/cron/sweep", { method: "POST" });
    expect(res.status).toBe(401);
    const a = await newPlayer();
    await withHaunt(a);
    const nodeId = (await a.call("POST", "/api/curse/root", { ageOk: true, clientEventId: cei() })).body.node.id;
    const ok = await fetch(APP_URL_ + "/api/cron/sweep", { method: "POST", headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect([200, 202]).toContain(ok.status);
    await admin().rpc("sweep_run", { p_now: new Date(Date.now() + 8 * 86400_000).toISOString() });
    const { data: n } = await admin().from("nodes").select("state").eq("id", nodeId).single();
    expect(n!.state).toBe("lapsed");
    const w = await a.call("GET", "/api/whispers");
    expect(w.body.items.some((x: { kind: string; payload: { lapsed?: boolean } }) => x.kind === "curse_reminder" && x.payload.lapsed)).toBe(true);
    // rewind works once (T12)
    const rw = await a.call("POST", "/api/curse/rewind", { nodeId, clientEventId: cei() });
    expect(rw.body.node.state).toBe("rewound");

    // candle flickering entry: one whisper per member per entry
    const b = await newPlayer();
    await withHaunt(b);
    const bondId = await bondPlayers(a, b);
    await admin().from("bonds").update({ stored_flame: 100, last_event_at: new Date(Date.now() - 8.5 * 86400_000).toISOString(), last_band_notified: "lit" }).eq("id", bondId);
    await admin().rpc("sweep_run", { p_now: new Date().toISOString() });
    await admin().rpc("sweep_run", { p_now: new Date().toISOString() });
    const { count } = await admin().from("whispers").select("id", { count: "exact", head: true }).eq("ref_id", bondId).eq("kind", "candle_flickering");
    expect(count).toBe(2);
  });
});

describe("candle maths: SQL twin equals packages/haunt-core (P-CANDLE-i agreement)", () => {
  it("candle_flame(stored, last, now) == flameNow within 1e-9", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.integer({ min: 0, max: 60 * 86400 }),
        async (stored, secondsAgo) => {
          const now = new Date("2026-12-02T12:00:00.000Z");
          const last = new Date(now.getTime() - secondsAgo * 1000);
          const { data } = await admin().rpc("candle_flame", { stored, last_at: last.toISOString(), at_now: now.toISOString() });
          expect(Math.abs(Number(data) - flameNow(stored, last, now))).toBeLessThan(1e-9);
        },
      ),
      { numRuns: 40 },
    );
  });
});
