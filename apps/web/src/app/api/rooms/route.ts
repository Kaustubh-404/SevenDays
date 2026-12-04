// POST /api/rooms — create a room (FR-ENGINE-003, FR-ENGINE-008, FR-ENGINE-015; spec-decisions #11, #12).
// GET /api/rooms — your rooms ("Your games" on /arcade).
import { randomUUID } from "node:crypto";
import { createRoom, seatsToAct, type RoomState, type Seat } from "@sd/games";
import {
  GAME_KIND_CODE, isE2EKind, QUICK_KINDS, ROOM_MODE_OF, ROOM_TTL_MS, RoomCreateRequest, type RoomListItem,
} from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { flagOn } from "@/lib/server/env";
import { mintLink } from "@/lib/server/tokens";
import { logEvent } from "@/lib/server/curse";
import { isBlockedEither, otherOf, whisper, type BondRow } from "@/lib/server/social";
import { loadRoom, seatOf, isWiped, type RoomRow } from "@/lib/server/rooms";
import { profilesByIds } from "@/lib/server/people";

const isQuick = (k: string) => (QUICK_KINDS as readonly string[]).includes(k);

export const POST = route(
  {
    name: "rooms.create",
    auth: "handle",
    body: RoomCreateRequest,
    limits: ({ playerId }) => [per.day(`rooms:p:${playerId}`, 20)],
  },
  async (c) => {
    const b = c.body;
    const me = c.playerId;
    if (b.kind === "tracking" && !flagOn("tracking")) return fail("forbidden");
    const link = await mintLink("g", me, b.clientRef);

    // idempotent replay by clientRef (§13.1.3)
    const { data: prior } = await db().from("rooms").select("id, status").eq("created_by", me).eq("client_ref", b.clientRef).maybeSingle();
    if (prior) return { roomId: prior.id, token: link.token, url: link.url, status: prior.status };

    let opponent: string | null = null;
    let bondId: string | null = null;
    let firstSeat: Seat = 0;
    if (b.rematchOf) {
      const old = await loadRoom(b.rematchOf);
      if (!old || seatOf(old.members, me) === null) return fail("not_found");
      opponent = old.members.find((m) => m.player_id !== me)?.player_id ?? null;
      bondId = old.room.bond_id;
      if (old.room.kind !== b.kind) return fail("invalid_request");
      if (!isWiped(old.room) && opponent) {
        // the other player moves first this time (FR-ENGINE-015)
        const oldFirst = (old.room.state as RoomState).firstSeat;
        const firstPlayer = old.members.find((m) => m.seat === oldFirst)?.player_id;
        firstSeat = firstPlayer === me ? 1 : 0;
      }
    } else if (b.bondId) {
      const { data: bond } = await db().from("bonds").select("*").eq("id", b.bondId).maybeSingle();
      const br = bond as BondRow | null;
      if (!br || br.status !== "active" || ![br.player_lo, br.player_hi].includes(me)) return fail("not_bonded");
      opponent = otherOf(br, me);
      bondId = br.id;
    }
    if (opponent && (await isBlockedEither(me, opponent))) return fail("not_found");

    // Quick games with a bond (or a rematch) seat both players now; catch-up games always travel as a link with the key.
    const bothSeated = Boolean(opponent) && isQuick(b.kind);
    const id = randomUUID();
    const state = createRoom(b.kind, {
      now: c.now,
      seed: id,
      firstSeat,
      bothSeated,
      deck: b.deck === "india" ? "in" : b.deck === "us" ? "us" : "mixed",
    }) as RoomState;
    const { error } = await db().from("rooms").insert({
      id,
      kind: b.kind,
      mode: ROOM_MODE_OF[b.kind],
      status: state.status,
      bond_id: bondId,
      created_by: me,
      invite_token_hash: link.hash,
      e2e: isE2EKind(b.kind),
      state,
      version: state.version,
      turn_seat: state.status === "active" ? (seatsToAct(state)[0] ?? null) : null,
      rematch_of: b.rematchOf ?? null,
      client_ref: b.clientRef,
      expires_at: new Date(c.now.getTime() + ROOM_TTL_MS).toISOString(),
    });
    if (error) return fail("internal");
    await db().from("room_members").insert([
      { room_id: id, seat: 0, player_id: me },
      ...(bothSeated && opponent ? [{ room_id: id, seat: 1, player_id: opponent }] : []),
    ]);
    if (bothSeated && opponent) {
      await whisper(opponent, "your_turn", { actor: me, ref: id, payload: { game_kind: b.kind }, bucket: `${id}:invite` });
    }
    await logEvent("game_started", { playerId: me, meta: { game_kind: GAME_KIND_CODE[b.kind] } });
    return { roomId: id, token: link.token, url: link.url, status: state.status };
  },
);

export const GET = route(
  { name: "rooms.list", auth: "handle", limits: ({ playerId }) => [per.hour(`rooms:list:${playerId}`, 600)] },
  async (c) => {
    const { data: mine } = await db().from("room_members").select("room_id, seat").eq("player_id", c.playerId);
    const ids = ((mine ?? []) as { room_id: string; seat: Seat }[]);
    if (ids.length === 0) return { items: [] };
    const { data: rooms } = await db()
      .from("rooms")
      .select("id, kind, status, state, e2e, expires_at, updated_at")
      .in("id", ids.map((r) => r.room_id))
      .order("updated_at", { ascending: false })
      .limit(50);
    const { data: others } = await db()
      .from("room_members")
      .select("room_id, player_id")
      .in("room_id", ids.map((r) => r.room_id))
      .neq("player_id", c.playerId);
    const otherRows = (others ?? []) as { room_id: string; player_id: string }[];
    const oppProfiles = await profilesByIds(otherRows.map((o) => o.player_id));
    const opp = new Map(otherRows.map((o) => {
      const p = oppProfiles.get(o.player_id);
      return [o.room_id, p ? { handle: p.handle, costume_id: p.costume_id } : null] as const;
    }));
    const items: RoomListItem[] = ((rooms ?? []) as unknown as RoomRow[]).map((r) => {
      const seat = ids.find((x) => x.room_id === r.id)!.seat;
      const live = !isWiped(r) && r.status === "active";
      const o = opp.get(r.id);
      return {
        roomId: r.id,
        kind: r.kind,
        status: r.status,
        opponent: o ? { handle: o.handle, costumeId: o.costume_id as NonNullable<RoomListItem["opponent"]>["costumeId"] } : null,
        yourMove: live ? seatsToAct(r.state as RoomState).includes(seat) : false,
        expiresAt: new Date(r.expires_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
        e2e: r.e2e,
      };
    });
    return { items };
  },
);
