// Validates: FR-ENGINE-001, FR-ENGINE-002, FR-ENGINE-004, FR-ENGINE-005, FR-ENGINE-006, FR-ENGINE-008, FR-ENGINE-011, FR-ENGINE-012, FR-ENGINE-013, FR-ENGINE-015
import { ROOM_MODE_OF } from "@sd/contracts";
import type { Move } from "@sd/contracts";
import { describe, expect, it } from "vitest";
import {
  canClaimForfeit,
  canNudge,
  checkRoomInvariants,
  checkVersion,
  createRoom,
  project,
  reduceRoom,
  reduceRoomAt,
  seatsToAct,
  summarise,
} from "./engine";
import type { RoomEvent, RoomState } from "./engine";
import { ALL_KINDS, DAY, HOUR, T0, activeRoom, at, fakeEnv } from "./testkit";
import type { Seat } from "./types";

function apply(s: RoomState, e: RoomEvent, t = 0): RoomState {
  const r = reduceRoom(s, e, at(t));
  if (!r.ok) throw new Error(`${e.type}: ${r.code}`);
  return r.state;
}
const mv = (seat: Seat, move: Move): RoomEvent => ({ type: "move", seat, move });

describe("createRoom", () => {
  it("seats the creator at seat 0, waits for seat 1, expires in 7 days", () => {
    for (const kind of ALL_KINDS) {
      const r = createRoom(kind, { now: T0, seed: "r" });
      expect(r).toMatchObject({ kind, mode: ROOM_MODE_OF[kind], status: "waiting", seatsJoined: [true, false], version: 0, winnerSeat: null });
      expect(Date.parse(r.expiresAt) - Date.parse(r.createdAt)).toBe(7 * DAY);
      expect(checkRoomInvariants(r)).toEqual([]);
    }
  });
  it("seats both players for bond quick games and swaps the first mover for rematches", () => {
    const r = createRoom("coffin_drop", { now: T0, seed: "r", bothSeated: true, firstSeat: 1 });
    expect(r.status).toBe("active");
    expect(r.game.turnSeat).toBe(1);
    expect(seatsToAct(r)).toEqual([1]);
  });
});

describe("join (FR-ENGINE-004)", () => {
  it("activates the room for seat 1 and tells the waiting seat it's their turn", () => {
    const r = reduceRoom(createRoom("coffin_drop", { now: T0, seed: "r" }), { type: "join", seat: 1 }, at(HOUR));
    expect(r.ok && r.state.status === "active" && r.state.version === 1).toBe(true);
    expect(r.ok && r.effects).toEqual([{ kind: "turn", seat: 0 }]);
    const s = reduceRoom(createRoom("since_we_last_spoke", { now: T0, seed: "r" }), { type: "join", seat: 1 }, at(0));
    expect(s.ok && s.effects).toEqual([{ kind: "turn", seat: 0 }]);
  });
  it("refuses the creator (own_room), a third joiner (room_full) and gone rooms (room_expired)", () => {
    const w = createRoom("coffin_drop", { now: T0, seed: "r" });
    expect(reduceRoom(w, { type: "join", seat: 0 }, at(0))).toEqual({ ok: false, code: "own_room" });
    const a = apply(w, { type: "join", seat: 1 });
    expect(reduceRoom(a, { type: "join", seat: 1 }, at(0))).toEqual({ ok: false, code: "room_full" });
    expect(reduceRoom(w, { type: "join", seat: 1 }, at(7 * DAY))).toEqual({ ok: false, code: "room_expired" });
    const cancelled = apply(w, { type: "abandon", seat: 0 });
    expect(reduceRoom(cancelled, { type: "join", seat: 1 }, at(0))).toEqual({ ok: false, code: "room_expired" });
  });
});

describe("moves", () => {
  it("refuses moves before the opponent joins and after expiry", () => {
    const w = createRoom("coffin_drop", { now: T0, seed: "r" });
    expect(reduceRoom(w, mv(0, { type: "drop", column: 3 }), at(0))).toEqual({ ok: false, code: "illegal_transition" });
    const a = activeRoom("coffin_drop");
    expect(reduceRoom(a, mv(0, { type: "drop", column: 3 }), at(7 * DAY))).toEqual({ ok: false, code: "room_expired" });
  });

  it("increments the version by exactly 1 and enforces optimistic concurrency (FR-ENGINE-005)", () => {
    const a = activeRoom("coffin_drop");
    const r = reduceRoomAt(a, 0, mv(0, { type: "drop", column: 3 }), at(0));
    expect(r.ok && r.state.version).toBe(1);
    expect(checkVersion(a, 0)).toBeNull();
    expect(checkVersion(a, 1)).toBe("version_conflict");
    expect(reduceRoomAt(a, 5, mv(0, { type: "drop", column: 3 }), at(0))).toEqual({ ok: false, code: "version_conflict" });
  });

  it("emits seat-only effects: moved + turn, then moved + finished (FR-ENGINE-013)", () => {
    const r = reduceRoom(activeRoom("coffin_drop"), mv(0, { type: "drop", column: 0 }), at(0));
    expect(r.ok && r.effects).toEqual([{ kind: "moved" }, { kind: "turn", seat: 1 }]);
    // Play a vertical win and check the finishing effects.
    let v: RoomState = activeRoom("coffin_drop");
    for (const [seat, col] of [[0, 0], [1, 1], [0, 0], [1, 1], [0, 0], [1, 1]] as const) v = apply(v, mv(seat, { type: "drop", column: col }));
    const end = reduceRoom(v, mv(0, { type: "drop", column: 0 }), at(5000));
    expect(end.ok && end.effects).toEqual([{ kind: "moved" }, { kind: "finished", winnerSeat: 0 }]);
    expect(end.ok && end.state).toMatchObject({ status: "finished", winnerSeat: 0, endReason: "played", finishedAt: at(5000).now.toISOString() });
    for (const eff of end.ok ? end.effects : []) expect(Object.keys(eff).every((k) => ["kind", "seat", "winnerSeat"].includes(k))).toBe(true);
  });

  it("whispers the other seat when a sealed round moves on", () => {
    let s: RoomState = activeRoom("since_we_last_spoke");
    const one = reduceRoom(s, mv(0, { type: "seal", phase: "write", round: 1, env: fakeEnv("a") }), at(0));
    expect(one.ok && one.effects).toEqual([{ kind: "moved" }]);
    s = apply(s, mv(0, { type: "seal", phase: "write", round: 1, env: fakeEnv("a") }));
    const two = reduceRoom(s, mv(1, { type: "seal", phase: "write", round: 1, env: fakeEnv("b") }), at(0));
    expect(two.ok && two.effects).toEqual([{ kind: "moved" }, { kind: "turn", seat: 0 }]);
  });
});

describe("claim forfeit (alternating_turns, 72 h)", () => {
  it("lets only the waiting seat claim, only after 72 h without a move", () => {
    const s = apply(activeRoom("coffin_drop"), mv(0, { type: "drop", column: 3 }), 0);
    // seat 1 must move; seat 0 is waiting.
    expect(reduceRoom(s, { type: "claim_forfeit", seat: 0 }, at(71 * HOUR))).toEqual({ ok: false, code: "illegal_move" });
    expect(reduceRoom(s, { type: "claim_forfeit", seat: 1 }, at(80 * HOUR))).toEqual({ ok: false, code: "illegal_move" });
    expect(canClaimForfeit(s, 0, at(72 * HOUR).now)).toBe(true);
    const r = reduceRoom(s, mv(0, { type: "claim_forfeit" }), at(72 * HOUR));
    expect(r.ok && r.state).toMatchObject({ status: "finished", winnerSeat: 0, endReason: "forfeit", version: 2 });
    expect(r.ok && r.effects).toEqual([{ kind: "finished", winnerSeat: 0 }]);
    expect(reduceRoom(activeRoom("trick_or_treat"), { type: "claim_forfeit", seat: 0 }, at(100 * HOUR)).ok).toBe(false);
  });
});

describe("abandon and expire (FR-ENGINE-011, FR-ENGINE-012)", () => {
  it("gives quick games to the other seat; catch-up games have no winner", () => {
    expect(apply(activeRoom("coffin_drop"), { type: "abandon", seat: 0 })).toMatchObject({ status: "abandoned", winnerSeat: 1 });
    expect(apply(activeRoom("trick_or_treat"), { type: "abandon", seat: 1 })).toMatchObject({ status: "abandoned", winnerSeat: 0 });
    expect(apply(activeRoom("remember_when"), { type: "abandon", seat: 1 })).toMatchObject({ status: "abandoned", winnerSeat: null });
    const w = createRoom("coffin_drop", { now: T0, seed: "r" });
    expect(apply(w, { type: "abandon", seat: 0 })).toMatchObject({ status: "abandoned", winnerSeat: null });
    expect(reduceRoom(w, { type: "abandon", seat: 1 }, at(0))).toEqual({ ok: false, code: "not_room_member" });
    expect(reduceRoom(apply(w, { type: "abandon", seat: 0 }), { type: "abandon", seat: 0 }, at(0)).ok).toBe(false);
  });
  it("expires only after 7 days and keeps only a summary", () => {
    const a = activeRoom("trick_or_treat");
    expect(reduceRoom(a, { type: "expire" }, at(7 * DAY - 1))).toEqual({ ok: false, code: "illegal_transition" });
    const e = apply(a, { type: "expire" }, 7 * DAY);
    expect(e).toMatchObject({ status: "expired", endReason: "expired", winnerSeat: null });
    expect(reduceRoom(e, { type: "expire" }, at(8 * DAY))).toEqual({ ok: false, code: "room_expired" });
    expect(summarise(e)).toEqual({ kind: "trick_or_treat", status: "expired", winnerSeat: null, finishedAt: e.finishedAt, endReason: "expired", scores: [0, 0] });
  });
});

describe("projection and summaries", () => {
  it("returns the room view with the game projection (FR-ENGINE-006)", () => {
    const s = apply(activeRoom("coffin_drop"), mv(0, { type: "drop", column: 3 }));
    const p = project(s, 1);
    expect(p).toMatchObject({ kind: "coffin_drop", mode: "alternating_turns", status: "active", version: 1, e2e: false, yourSeat: 1, turnSeat: 1, phase: "play", round: 1 });
    expect(project(createRoom("since_we_last_spoke", { now: T0, seed: "r" }), 0)).toMatchObject({ e2e: true, turnSeat: null, theirs: null });
  });

  it("summarises E2E games with agreed reported scores only", () => {
    let s: RoomState = activeRoom("since_we_last_spoke");
    for (const [seat, phase] of [[0, "write"], [1, "write"], [0, "guess"], [1, "guess"]] as const) {
      s = apply(s, mv(seat, { type: "seal", phase, round: 1, env: fakeEnv(`${seat}${phase}`) }));
    }
    s = apply(s, mv(0, { type: "result", summary: { scores: [2, 0] } }));
    s = apply(s, mv(1, { type: "result", summary: { scores: [2, 0] } }));
    s = apply(s, mv(1, { type: "finish" }));
    expect(summarise(s)).toMatchObject({ status: "finished", scores: [2, 0], winnerSeat: null });
    expect(summarise(activeRoom("coffin_drop"))).not.toHaveProperty("scores");
  });

  it("allows a nudge once per 24 h when the other seat owes a sealed move", () => {
    const s = apply(activeRoom("since_we_last_spoke"), mv(0, { type: "seal", phase: "write", round: 1, env: fakeEnv("a") }));
    expect(canNudge(s, 0, at(0).now, null)).toBe(true);
    expect(canNudge(s, 1, at(0).now, null)).toBe(false);
    expect(canNudge(s, 0, at(23 * HOUR).now, at(0).now)).toBe(false);
    expect(canNudge(s, 0, at(24 * HOUR).now, at(0).now)).toBe(true);
    expect(canNudge(activeRoom("coffin_drop"), 1, at(0).now, null)).toBe(false);
  });
});
