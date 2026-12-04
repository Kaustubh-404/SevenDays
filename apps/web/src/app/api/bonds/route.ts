// GET /api/bonds — your bonds with candles + chain suggestions (FR-BOND-005, FR-BOND-014, FR-CANDLE-001/002).
import type { BondEventKind, BondListItem, BondSuggestion, CostumeId } from "@sd/contracts";
import { candleState, flameNow } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { otherOf, type BondRow } from "@/lib/server/social";
import { blockedEitherWay, profileDtos, profilesByIds } from "@/lib/server/people";

export const GET = route(
  { name: "bonds.list", auth: "handle", limits: ({ playerId }) => [per.hour(`bonds:p:${playerId}`, 240)] },
  async (c) => {
    const me = c.playerId;
    const { data } = await db()
      .from("bonds")
      .select("*")
      .or(`player_lo.eq.${me},player_hi.eq.${me}`)
      .in("status", ["active", "pending"]);
    const blocked = await blockedEitherWay(me);
    const rows = ((data ?? []) as BondRow[]).filter((b) => !blocked.has(otherOf(b, me)));
    const others = await profilesByIds(rows.map((b) => otherOf(b, me)));
    // photos only for active bonds
    const activeOthers = rows.filter((b) => b.status === "active").map((b) => others.get(otherOf(b, me))).filter(Boolean);
    const dtos = await profileDtos(activeOthers as NonNullable<(typeof activeOthers)[number]>[], true);
    const { data: evs } = rows.length
      ? await db().from("bond_events").select("bond_id, kind, at").in("bond_id", rows.map((b) => b.id)).gt("delta_applied", 0).order("at", { ascending: false }).limit(500)
      : { data: [] };
    const lastKind = new Map<string, BondEventKind>();
    for (const e of (evs ?? []) as { bond_id: string; kind: BondEventKind }[]) if (!lastKind.has(e.bond_id)) lastKind.set(e.bond_id, e.kind);

    const bonds: BondListItem[] = [];
    for (const b of rows) {
      const p = others.get(otherOf(b, me));
      if (!p) continue; // the other side has no Haunt yet (pending auto_accept): not listed
      const flame = b.status === "active" ? flameNow(Number(b.stored_flame), new Date(b.last_event_at), c.now) : 100;
      const dto = dtos.get(p.player_id);
      bonds.push({
        id: b.id,
        status: b.status,
        origin: b.origin,
        other: {
          handle: p.handle,
          displayName: p.display_name,
          avatar: dto?.avatar ?? { kind: "costume", costumeId: p.costume_id as CostumeId, url: null },
        },
        flame,
        candle: candleState(flame),
        lastEventAt: new Date(b.last_event_at).toISOString(),
        lastEventKind: lastKind.get(b.id) ?? null,
        requestedByMe: b.requested_by === me,
        formedAt: b.formed_at ? new Date(b.formed_at).toISOString() : null,
      });
    }
    // pending requests to me first, then fading candles first (flame ascending), then last activity (FR-BOND-014)
    const rank = (x: BondListItem) => (x.status === "pending" && !x.requestedByMe ? 0 : x.status === "active" ? 1 : 2);
    bonds.sort((a, b) => rank(a) - rank(b) || a.flame - b.flame || b.lastEventAt.localeCompare(a.lastEventAt));

    // chain suggestions: parent → child across our nodes, both with Haunts, no live bond row (FR-BOND-005)
    const suggestions: BondSuggestion[] = [];
    const { data: myNodes } = await db().from("nodes").select("id, parent_id, created_at").eq("player_id", me);
    const mine = (myNodes ?? []) as { id: string; parent_id: string | null; created_at: string }[];
    const parentIds = mine.map((n) => n.parent_id).filter((x): x is string => Boolean(x));
    const [{ data: parents }, { data: children }] = await Promise.all([
      parentIds.length ? db().from("nodes").select("id, player_id").in("id", parentIds) : Promise.resolve({ data: [] }),
      mine.length ? db().from("nodes").select("player_id, parent_id, created_at").in("parent_id", mine.map((n) => n.id)) : Promise.resolve({ data: [] }),
    ]);
    const cands: { player: string; at: string; direction: BondSuggestion["direction"] }[] = [];
    for (const p of (parents ?? []) as { id: string; player_id: string }[]) {
      const child = mine.find((n) => n.parent_id === p.id);
      cands.push({ player: p.player_id, at: child?.created_at ?? c.now.toISOString(), direction: "they_passed_to_you" });
    }
    for (const ch of (children ?? []) as { player_id: string; created_at: string }[]) {
      cands.push({ player: ch.player_id, at: ch.created_at, direction: "you_passed_to_them" });
    }
    const bonded = new Set(rows.map((b) => otherOf(b, me)));
    const candProfiles = await profilesByIds(cands.map((x) => x.player));
    const seen = new Set<string>();
    for (const x of cands) {
      if (x.player === me || bonded.has(x.player) || blocked.has(x.player) || seen.has(x.player)) continue;
      const p = candProfiles.get(x.player);
      if (!p || p.is_demo) continue;
      seen.add(x.player);
      suggestions.push({
        handle: p.handle, displayName: p.display_name, costumeId: p.costume_id as CostumeId,
        origin: "chain_pass", passedAt: new Date(x.at).toISOString(), direction: x.direction,
      });
    }
    return { bonds, suggestions: suggestions.slice(0, 5), serverTime: c.now.toISOString() };
  },
);
