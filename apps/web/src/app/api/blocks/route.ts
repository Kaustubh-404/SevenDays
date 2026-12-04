// POST /api/blocks — block / unblock by handle (FR-SAFE-004, §8.10). The blocked person is never told; the cascade
// (end bond, pending requests, shared summons, shared rooms) runs in trg_blocks_cascade. GET — Settings → Blocked.
import { BlockRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer } from "@/lib/server/auth";
import { profileByHandle, profilesByIds } from "@/lib/server/people";

export const POST = route(
  { name: "blocks", auth: "player", body: BlockRequest, limits: ({ playerId }) => [per.day(`blocks:p:${playerId}`, 30)] },
  async (c) => {
    const target = await profileByHandle(c.body.handle);
    if (!target || target.player_id === c.playerId) return fail("not_found");
    await ensurePlayer(c.playerId);
    if (c.body.action === "unblock") {
      await db().from("blocks").delete().eq("blocker_id", c.playerId).eq("blocked_id", target.player_id);
      return { ok: true };
    }
    await db().from("blocks").upsert({ blocker_id: c.playerId, blocked_id: target.player_id }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
    return { ok: true };
  },
);

export const GET = route(
  { name: "blocks.list", auth: "player", limits: ({ playerId }) => [per.hour(`blocks:list:${playerId}`, 60)] },
  async (c) => {
    const { data } = await db().from("blocks").select("blocked_id, created_at").eq("blocker_id", c.playerId).order("created_at", { ascending: false });
    const rows = (data ?? []) as { blocked_id: string; created_at: string }[];
    const profiles = await profilesByIds(rows.map((r) => r.blocked_id));
    return {
      items: rows
        .map((r) => ({ handle: profiles.get(r.blocked_id)?.handle, blockedAt: new Date(r.created_at).toISOString() }))
        .filter((x): x is { handle: string; blockedAt: string } => Boolean(x.handle)),
    };
  },
);
