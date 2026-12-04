import "server-only";
import {
  canClaimForfeit, canNudge, project, seatsToAct, type GameEffect, type RoomState, type Seat,
} from "@sd/games";
import { GAME_KIND_CODE, type RoomProjection } from "@sd/contracts";
import { db } from "./supabase";
import { ApiError } from "./errors";
import { bondBetween, bondEvent, whisper } from "./social";
import { logEvent } from "./curse";

export type RoomRow = {
  id: string;
  kind: RoomState["kind"];
  mode: RoomState["mode"];
  status: RoomState["status"];
  bond_id: string | null;
  created_by: string;
  e2e: boolean;
  state: RoomState | { summary: Record<string, unknown> };
  version: number;
  turn_seat: number | null;
  winner_seat: number | null;
  last_move_at: string | null;
  nudged_at: string | null;
  finished_at: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  expires_at: string;
};
export type MemberRow = {
  seat: Seat;
  player_id: string;
  profiles: { handle: string; display_name: string; costume_id: string } | null;
};

export async function loadRoom(id: string): Promise<{ room: RoomRow; members: MemberRow[] } | null> {
  const { data } = await db().from("rooms").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const { data: rows, error } = await db().from("room_members").select("seat, player_id").eq("room_id", id);
  if (error) throw new ApiError("internal");
  const members = (rows ?? []) as { seat: Seat; player_id: string }[];
  const { data: profs } = members.length
    ? await db().from("profiles").select("player_id, handle, display_name, costume_id").in("player_id", members.map((m) => m.player_id))
    : { data: [] };
  const byId = new Map(((profs ?? []) as { player_id: string; handle: string; display_name: string; costume_id: string }[]).map((p) => [p.player_id, p]));
  return {
    room: data as RoomRow,
    members: members.map((m) => {
      const p = byId.get(m.player_id);
      return { seat: m.seat, player_id: m.player_id, profiles: p ? { handle: p.handle, display_name: p.display_name, costume_id: p.costume_id } : null };
    }),
  };
}

export function seatOf(members: MemberRow[], playerId: string): Seat | null {
  const m = members.find((x) => x.player_id === playerId);
  return m ? m.seat : null;
}
export const isWiped = (r: RoomRow) => "summary" in (r.state as object);
export const liveState = (r: RoomRow): RoomState => {
  if (isWiped(r)) throw new ApiError("room_expired");
  return r.state as RoomState;
};

/** The DB patch for a new engine state (optimistic on version by the caller). */
export function statePatch(s: RoomState, now: Date) {
  return {
    state: s,
    version: s.version,
    status: s.status,
    turn_seat: s.status === "active" ? (seatsToAct(s).length === 1 ? seatsToAct(s)[0]! : null) : null,
    winner_seat: s.winnerSeat,
    last_move_at: s.lastMoveAt,
    finished_at: s.finishedAt,
    updated_at: now.toISOString(),
  };
}

export async function writeRoom(room: RoomRow, next: RoomState, now: Date): Promise<RoomRow> {
  const { data, error } = await db()
    .from("rooms")
    .update(statePatch(next, now))
    .eq("id", room.id)
    .eq("version", room.version)
    .select("*")
    .maybeSingle();
  if (error) throw new ApiError("internal");
  if (!data) throw new ApiError("version_conflict");
  return data as RoomRow;
}

/** Perform engine effects after the write: candle relights, whispers, stats (FR-ENGINE-013, §10.5.5 step 5–7). */
export async function performGameEffects(room: RoomRow, members: MemberRow[], effects: GameEffect[], actor: string, now: Date) {
  const p0 = members.find((m) => m.seat === 0)?.player_id ?? null;
  const p1 = members.find((m) => m.seat === 1)?.player_id ?? null;
  const bond = p0 && p1 ? await bondBetween(p0, p1) : null;
  const activeBond = bond && bond.status === "active" ? bond : null;
  const day = now.toISOString().slice(0, 10);
  const hour = now.toISOString().slice(0, 13);
  for (const e of effects) {
    if (e.kind === "moved" && activeBond) {
      await bondEvent(activeBond.id, "game_move", `${room.id}:${day}`, actor, now);
    } else if (e.kind === "turn") {
      const to = e.seat === 0 ? p0 : p1;
      if (to && to !== actor) {
        await whisper(to, "your_turn", {
          actor,
          ref: room.id,
          payload: { game_kind: room.kind },
          bucket: `${room.id}:${hour}`,
        });
      }
    } else if (e.kind === "finished") {
      if (activeBond) await bondEvent(activeBond.id, "game_finished", room.id, actor, now);
      for (const p of [p0, p1]) {
        if (p) await whisper(p, "game_finished", { actor: p === p0 ? p1 : p0, ref: room.id, payload: { game_kind: room.kind }, bucket: room.id });
      }
      await logEvent("game_finished", { playerId: actor, meta: { game_kind: GAME_KIND_CODE[room.kind] }, isDemo: room.is_demo });
    }
  }
}

export async function buildProjection(room: RoomRow, members: MemberRow[], viewer: string, now: Date): Promise<RoomProjection> {
  const seat = seatOf(members, viewer);
  if (seat === null) throw new ApiError("not_room_member");
  const seats = ([0, 1] as const).map((s) => {
    const m = members.find((x) => x.seat === s);
    return {
      seat: s,
      handle: m?.profiles?.handle ?? null,
      displayName: m?.profiles?.display_name ?? null,
      costumeId: (m?.profiles?.costume_id ?? null) as RoomProjection["seats"][number]["costumeId"],
      isYou: m?.player_id === viewer,
      joined: Boolean(m),
    };
  });
  const p0 = members.find((m) => m.seat === 0)?.player_id;
  const p1 = members.find((m) => m.seat === 1)?.player_id;
  const bond = p0 && p1 ? await bondBetween(p0, p1) : null;
  const bonded = bond?.status === "active";
  if (isWiped(room)) {
    const sum = (room.state as { summary: Record<string, unknown> }).summary;
    return {
      roomId: room.id, kind: room.kind, mode: room.mode, status: room.status, version: room.version, e2e: room.e2e,
      seats, yourSeat: seat, phase: "done", round: 0, turnSeat: null, public: { summary: sum }, yours: {}, theirs: null,
      bondId: bonded ? bond!.id : null, bonded, expiresAt: new Date(room.expires_at).toISOString(),
      updatedAt: new Date(room.updated_at).toISOString(), lastMoveAt: room.last_move_at,
      canClaimForfeit: false, canNudge: false, winnerSeat: (room.winner_seat as 0 | 1 | null) ?? null,
    };
  }
  const s = room.state as RoomState;
  const v = project(s, seat);
  // past expires_at the room is over even before the 5-minute sweep marks it (FR-ENGINE-012)
  const clockExpired = (room.status === "waiting" || room.status === "active") && new Date(room.expires_at) <= now;
  return {
    roomId: room.id,
    kind: room.kind,
    mode: room.mode,
    status: clockExpired ? "expired" : room.status,
    version: room.version,
    e2e: room.e2e,
    seats,
    yourSeat: seat,
    phase: v.phase,
    round: v.round,
    turnSeat: v.turnSeat,
    public: v.public,
    yours: v.yours,
    theirs: v.theirs,
    bondId: bonded ? bond!.id : null,
    bonded,
    expiresAt: new Date(room.expires_at).toISOString(),
    updatedAt: new Date(room.updated_at).toISOString(),
    lastMoveAt: room.last_move_at,
    canClaimForfeit: !clockExpired && canClaimForfeit(s, seat, now),
    canNudge: !clockExpired && canNudge(s, seat, now, room.nudged_at ? new Date(room.nudged_at) : null),
    winnerSeat: s.winnerSeat,
  };
}
