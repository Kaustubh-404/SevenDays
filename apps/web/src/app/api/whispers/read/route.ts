// POST /api/whispers/read — mark ids (or all) read; returns the unread count (FR-WHISPER-003).
import { WhisperReadRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";

export const POST = route(
  { name: "whispers.read", auth: "handle", body: WhisperReadRequest, limits: ({ playerId }) => [per.hour(`wread:p:${playerId}`, 120)] },
  async (c) => {
    let q = db().from("whispers").update({ read_at: c.now.toISOString() }).eq("recipient_id", c.playerId).is("read_at", null);
    if ("ids" in c.body) q = q.in("id", c.body.ids);
    await q;
    const { count } = await db().from("whispers").select("id", { count: "exact", head: true }).eq("recipient_id", c.playerId).is("read_at", null);
    return { unread: count ?? 0 };
  },
);
