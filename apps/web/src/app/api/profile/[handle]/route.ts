// GET /api/profile/[handle] — bonds see the full profile; non-bonds a minimal card; blocked = 404 (FR-PROF-006…008).
import { normaliseHandleInput, HANDLE_HOLD_MS, type ProfileViewResponse, type BondEventKind, type RoomKind } from "@sd/contracts";
import { candleState, flameNow } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { bondBetween, isBlockedEither } from "@/lib/server/social";
import {
  activeBondPartners, minimalCard, profileByHandle, profileDto, profilesByIds, visiblePolaroids,
} from "@/lib/server/people";
import type { ProfileRow } from "@/lib/server/auth";

export const GET = route<undefined, undefined, { handle: string }>(
  { name: "profile.get", auth: "handle", limits: ({ playerId }) => [per.hour(`profile:get:${playerId}`, 120)] },
  async (c): Promise<ProfileViewResponse> => {
    const handle = normaliseHandleInput(decodeURIComponent(c.params.handle));
    const target: ProfileRow | null = await profileByHandle(handle);
    if (!target) {
      const { data: old } = await db().from("profiles").select("handle, handle_changed_at").eq("previous_handle", handle).maybeSingle();
      const o = old as { handle: string; handle_changed_at: string | null } | null;
      if (o?.handle_changed_at && c.now.getTime() - Date.parse(o.handle_changed_at) < HANDLE_HOLD_MS) {
        return { kind: "redirect", redirect: `/u/${o.handle}` };
      }
      return fail("not_found");
    }
    const me = c.playerId;
    if (target.player_id === me) {
      const { items } = await visiblePolaroids(me, { authorIds: [me], limit: 30 });
      return { kind: "self", profile: await profileDto(target, true), polaroids: items };
    }
    if (await isBlockedEither(me, target.player_id)) return fail("not_found");
    const bond = await bondBetween(me, target.player_id);
    if (bond?.status === "active") {
      const flame = flameNow(Number(bond.stored_flame), new Date(bond.last_event_at), c.now);
      const { data: lastEv } = await db()
        .from("bond_events")
        .select("kind")
        .eq("bond_id", bond.id)
        .gt("delta_applied", 0)
        .order("at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const [mine, theirs] = await Promise.all([activeBondPartners(me), activeBondPartners(target.player_id)]);
      const mutualIds = mine.filter((x) => theirs.includes(x)).slice(0, 5);
      const mutual = await profilesByIds(mutualIds);
      const { items } = await visiblePolaroids(me, { authorIds: [target.player_id], limit: 30 });
      // games played together: W/L/D per kind
      const { data: shared } = await db().from("room_members").select("room_id, seat").eq("player_id", me);
      const myRooms = ((shared ?? []) as { room_id: string; seat: number }[]);
      const record: { kind: RoomKind; wins: number; losses: number; draws: number }[] = [];
      if (myRooms.length) {
        const { data: theirSeats } = await db()
          .from("room_members").select("room_id").eq("player_id", target.player_id).in("room_id", myRooms.map((r) => r.room_id));
        const together = new Set(((theirSeats ?? []) as { room_id: string }[]).map((r) => r.room_id));
        const { data: rooms } = await db()
          .from("rooms").select("id, kind, status, winner_seat").in("id", [...together]).eq("status", "finished");
        const by = new Map<RoomKind, { wins: number; losses: number; draws: number }>();
        for (const r of (rooms ?? []) as { id: string; kind: RoomKind; winner_seat: number | null }[]) {
          const seat = myRooms.find((m) => m.room_id === r.id)?.seat;
          const e = by.get(r.kind) ?? { wins: 0, losses: 0, draws: 0 };
          if (r.winner_seat === null) e.draws++;
          else if (r.winner_seat === seat) e.wins++;
          else e.losses++;
          by.set(r.kind, e);
        }
        for (const [kind, v] of by) record.push({ kind, ...v });
      }
      return {
        kind: "bonded",
        profile: await profileDto(target, true),
        bond: {
          id: bond.id,
          flame,
          candle: candleState(flame),
          lastEventAt: new Date(bond.last_event_at).toISOString(),
          lastEventKind: ((lastEv as { kind: BondEventKind } | null)?.kind ?? null),
          formedAt: bond.formed_at ? new Date(bond.formed_at).toISOString() : null,
        },
        mutualBonds: [...mutual.values()].map((p) => ({ handle: p.handle, costumeId: p.costume_id as never })),
        polaroids: items,
        record,
      };
    }
    const pending = bond?.status === "pending" ? (bond.requested_by === me ? "outgoing" : "incoming") : null;
    return { kind: "minimal", profile: minimalCard(target), bond: null, canRequest: pending === null, pending };
  },
);
