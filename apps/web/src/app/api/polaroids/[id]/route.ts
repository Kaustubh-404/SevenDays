// DELETE /api/polaroids/[id] — author only: row, tags, reactions and the storage object (FR-WALL-010).
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";

export const DELETE = route<undefined, undefined, { id: string }>(
  { name: "polaroids.delete", auth: "handle", limits: ({ playerId }) => [per.hour(`pdel:p:${playerId}`, 60)] },
  async (c) => {
    const { data } = await db().from("polaroids").select("id, author_id, storage_path").eq("id", c.params.id).maybeSingle();
    const p = data as { id: string; author_id: string; storage_path: string } | null;
    if (!p || p.author_id !== c.playerId) return fail("not_found");
    await db().storage.from("polaroids").remove([p.storage_path]);
    await db().from("polaroids").delete().eq("id", p.id); // cascades tags + reactions
    return { ok: true };
  },
);
