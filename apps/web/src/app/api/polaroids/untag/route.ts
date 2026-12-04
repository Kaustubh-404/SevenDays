// POST /api/polaroids/untag — a tagged person removes their own tag (FR-WALL-009).
import { UntagRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";

export const POST = route(
  { name: "polaroids.untag", auth: "handle", body: UntagRequest, limits: ({ playerId }) => [per.hour(`untag:p:${playerId}`, 60)] },
  async (c) => {
    await db().from("polaroid_tags").delete().eq("polaroid_id", c.body.polaroidId).eq("tagged_id", c.playerId);
    return { ok: true };
  },
);
