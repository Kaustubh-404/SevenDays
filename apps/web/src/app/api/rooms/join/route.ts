// POST /api/rooms/join — take seat 1 atomically (FR-ENGINE-004). Idempotent for existing members.
import { reduceRoom, seatsToAct, type RoomState } from "@sd/games";
import { RoomJoinRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { tokenHash } from "@/lib/server/tokens";
import { isBlockedEither } from "@/lib/server/social";
import { isWiped, loadRoom, performGameEffects, seatOf } from "@/lib/server/rooms";

export const POST = route(
  { name: "rooms.join", auth: "handle", body: RoomJoinRequest, limits: ({ playerId }) => [per.hour(`join:p:${playerId}`, 30)] },
  async (c) => {
    let roomId: string | null = null;
    if ("token" in c.body) {
      const { data } = await db().from("rooms").select("id").eq("invite_token_hash", await tokenHash(c.body.token)).maybeSingle();
      roomId = (data as { id: string } | null)?.id ?? null;
    } else {
      roomId = c.body.roomId;
    }
    if (!roomId) return fail("not_found");
    const loaded = await loadRoom(roomId);
    if (!loaded) return fail("not_found");
    const { room, members } = loaded;
    const mine = seatOf(members, c.playerId);
    if (mine !== null) return { roomId, seat: mine, status: room.status, version: room.version };
    if (!("token" in c.body)) return fail("not_found"); // a room id alone never grants a seat
    if (await isBlockedEither(c.playerId, room.created_by)) return fail("not_found");
    if (isWiped(room) || room.status === "expired" || new Date(room.expires_at) <= c.now) return fail("room_expired");
    const state = room.state as RoomState;
    const res = reduceRoom(state, { type: "join", seat: room.created_by === c.playerId ? 0 : 1 }, { now: c.now, seed: room.id });
    if (!res.ok) return fail(res.code);
    const { data, error } = await db().rpc("join_room", {
      p_room: room.id,
      p_player: c.playerId,
      p_expected_version: room.version,
      p_state: res.state,
      p_turn_seat: seatsToAct(res.state)[0] ?? null,
    });
    if (error) return fail("internal");
    const out = data as { error?: "room_full" | "version_conflict" | "not_found"; version?: number; status?: string };
    if (out.error) return fail(out.error === "version_conflict" ? "room_full" : out.error);
    await performGameEffects(room, [...members, { seat: 1, player_id: c.playerId, profiles: null }], res.effects, c.playerId, c.now);
    return { roomId, seat: 1, status: "active", version: out.version };
  },
);
