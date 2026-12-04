// Validates: FR-ENGINE-003, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-007, FR-ENGINE-013, FR-G-COFFIN-002, FR-G-COFFIN-003, FR-SUMMON-001, FR-SUMMON-003, FR-SUMMON-004, FR-SUMMON-005, FR-SUMMON-007, FR-SUMMON-008, FR-CANDLE-003 | Property: P-ENGINE-a, P-ENGINE-b, P-PRIV-e, P-SUMMON-a, P-SUMMON-b, P-SUMMON-c
import { beforeAll, describe, expect, it } from "vitest";
import { encryptPayload, generateRoomKey } from "@sd/games";
import { admin, bondPlayers, cei, newPlayer, resetRateLimits, tokenOf, withHaunt } from "./helpers";

beforeAll(resetRateLimits);

describe("Arcade over HTTP", () => {
  it("Coffin Drop: bonded quick game, stale version 409, column_full, vertical win, +25 relight and whispers", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    await withHaunt(a);
    await withHaunt(b);
    const bondId = await bondPlayers(a, b);
    await admin().from("bonds").update({ stored_flame: 50, last_event_at: new Date(Date.now() - 86400_000).toISOString() }).eq("id", bondId);
    const created = await a.call("POST", "/api/rooms", { kind: "coffin_drop", bondId, clientRef: cei() });
    expect(created.body.status).toBe("active");
    const roomId = created.body.roomId as string;
    // the opponent got a your_turn invite whisper
    const wb = await b.call("GET", "/api/whispers");
    expect(wb.body.items.some((w: { kind: string }) => w.kind === "your_turn")).toBe(true);
    let v = (await a.call("GET", `/api/rooms/${roomId}`)).body.version as number;
    const move = async (p: typeof a, column: number) => {
      const r = await p.call("POST", `/api/rooms/${roomId}/move`, { version: v, move: { type: "drop", column } });
      if (r.status === 200) v = r.body.version;
      return r;
    };
    // out of turn
    expect((await move(b, 0)).body.error.code).toBe("not_your_turn");
    // A: col 0 ×4, B: col 1 ×3 → A wins vertically
    expect((await move(a, 0)).status).toBe(200);
    const stale = await b.call("POST", `/api/rooms/${roomId}/move`, { version: v - 1, move: { type: "drop", column: 1 } });
    expect(stale.body.error.code).toBe("version_conflict");
    await move(b, 1);
    await move(a, 0);
    await move(b, 1);
    await move(a, 0);
    await move(b, 1);
    const win = await move(a, 0);
    expect(win.body.status).toBe("finished");
    expect(win.body.winnerSeat).toBe(0);
    const after = await move(b, 2);
    expect(after.status).toBe(422);
    const { data: bond } = await admin().from("bonds").select("stored_flame").eq("id", bondId).single();
    // +10 (first move of the UTC day) then +25 on finish, from ≈45 after one day of decay grace → ≥ 80
    expect(Number(bond!.stored_flame)).toBeGreaterThanOrEqual(80);
    const wa = await a.call("GET", "/api/whispers");
    expect(wa.body.items.some((w: { kind: string }) => w.kind === "game_finished")).toBe(true);
    const { data: st } = await admin().from("stats").select("games_finished").single();
    expect(st!.games_finished).toBeGreaterThan(0);
  });

  it("a full column returns column_full", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    await withHaunt(a);
    await withHaunt(b);
    const bondId = await bondPlayers(a, b);
    const roomId = (await a.call("POST", "/api/rooms", { kind: "coffin_drop", bondId, clientRef: cei() })).body.roomId;
    let v = (await a.call("GET", `/api/rooms/${roomId}`)).body.version;
    for (let i = 0; i < 6; i++) {
      const p = i % 2 === 0 ? a : b;
      v = (await p.call("POST", `/api/rooms/${roomId}/move`, { version: v, move: { type: "drop", column: 3 } })).body.version;
    }
    const full = await a.call("POST", `/api/rooms/${roomId}/move`, { version: v, move: { type: "drop", column: 3 } });
    expect(full.body.error.code).toBe("column_full");
  });

  it("Since We Last Spoke stores only ciphertext; theirs is null until both sealed; join rules", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    const c = await newPlayer();
    await withHaunt(a);
    await withHaunt(b);
    await withHaunt(c);
    const created = await a.call("POST", "/api/rooms", { kind: "since_we_last_spoke", clientRef: cei() });
    expect(created.body.status).toBe("waiting");
    const token = tokenOf(created.body.url);
    const roomId = created.body.roomId as string;
    expect((await a.call("POST", "/api/rooms/join", { token })).body.seat).toBe(0); // idempotent for members
    expect((await b.call("POST", "/api/rooms/join", { token })).body.seat).toBe(1);
    expect((await c.call("POST", "/api/rooms/join", { token })).body.error.code).toBe("room_full");
    const key = generateRoomKey();
    const statements = ["I learned pottery in Pune", "I adopted a parrot", "I ran a marathon"];
    const seal = async (p: typeof a, seat: 0 | 1, payload: unknown) => {
      const view = (await p.call("GET", `/api/rooms/${roomId}`)).body;
      const { importRoomKey } = await import("@sd/games");
      const env = await encryptPayload(await importRoomKey(key), payload, { roomId, round: 1, phase: "write", seat });
      return p.call("POST", `/api/rooms/${roomId}/move`, { version: view.version, move: { type: "seal", phase: "write", round: 1, env } });
    };
    const sa = await seal(a, 0, { statements, fib: 1 });
    expect(sa.status).toBe(200);
    expect(sa.body.theirs).toBeNull();
    const viewB = (await b.call("GET", `/api/rooms/${roomId}`)).body;
    expect(viewB.theirs).toBeNull(); // sealed rule (P-ENGINE-a)
    await seal(b, 1, { statements: ["I moved to Austin", "I can cook biryani", "I met a famous chef"], fib: 2 });
    const { data: room } = await admin().from("rooms").select("state").eq("id", roomId).single();
    const { data: moves } = await admin().from("room_moves").select("payload").eq("room_id", roomId);
    const raw = JSON.stringify(room) + JSON.stringify(moves);
    for (const s of statements) expect(raw).not.toContain(s); // P-PRIV-e
    expect(raw).not.toContain("biryani");
  });
});

describe("Summons over HTTP", () => {
  it("auto-confirms the earliest all-yes option; past option refused; creator confirm; rising via the sweep", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    await withHaunt(a);
    const hb = await withHaunt(b);
    await bondPlayers(a, b);
    const now = Date.now();
    const iso = (h: number) => new Date(now + h * 3600_000).toISOString();
    const tooSoon = await a.call("POST", "/api/summons", { kind: "call", title: "Catch up", inviteeHandles: [hb], options: [{ startsAt: iso(0.1) }, { startsAt: iso(5) }], tz: "Asia/Kolkata", clientRef: cei() });
    expect(tooSoon.body.error.code).toBe("option_past");
    const s = await a.call("POST", "/api/summons", { kind: "call", title: "Video call, finally", inviteeHandles: [hb], options: [{ startsAt: iso(48) }, { startsAt: iso(24) }, { startsAt: iso(72) }], tz: "Asia/Kolkata", clientRef: cei() });
    expect(s.status).toBe(200);
    const summon = s.body.summon;
    expect(summon.members.length).toBe(2);
    const byTime = [...summon.options].sort((x: { startsAt: string }, y: { startsAt: string }) => x.startsAt.localeCompare(y.startsAt));
    // both vote yes on the 24 h and 48 h options → the earliest (24 h) confirms
    await b.call("POST", `/api/summons/${summon.id}/vote`, { votes: [{ optionId: byTime[0].id, value: "yes" }, { optionId: byTime[1].id, value: "yes" }] });
    const v = await a.call("POST", `/api/summons/${summon.id}/vote`, { votes: [{ optionId: byTime[1].id, value: "yes" }, { optionId: byTime[0].id, value: "yes" }] });
    expect(v.body.summon.status).toBe("confirmed");
    expect(v.body.summon.confirmedOptionId).toBe(byTime[0].id);
    const late = await b.call("POST", `/api/summons/${summon.id}/vote`, { votes: [{ optionId: byTime[2].id, value: "no" }] });
    expect(late.body.error.code).toBe("already_confirmed");

    // a second summon rises at +7 d and expires after the third rise + 7 d (P-SUMMON-c), driven by sweep_run(now)
    const s2 = (await a.call("POST", "/api/summons", { kind: "meet", title: "Chai", inviteeHandles: [hb], options: [{ startsAt: iso(24) }, { startsAt: iso(30) }], tz: "Asia/Kolkata", clientRef: cei() })).body.summon;
    const day = 86400_000;
    for (let k = 1; k <= 4; k++) {
      await admin().rpc("sweep_run", { p_now: new Date(now + k * 7 * day + 60_000).toISOString() });
      // sweep_run uses next_rise_at relative to its own clock; nudge next_rise_at back to emulate time passing
      await admin().from("summons").update({ next_rise_at: new Date(now).toISOString() }).eq("id", s2.id).eq("status", "open");
    }
    const { data: risen } = await admin().from("summons").select("status, rise_count").eq("id", s2.id).single();
    expect(risen!.rise_count).toBe(3);
    expect(risen!.status).toBe("expired");
  });
});
