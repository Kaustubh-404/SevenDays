// POST /api/bonds/invite — a single-use "Haunt me" link, valid 7 days (FR-BOND-008).
import { BOND_INVITE_TTL_MS, BondInviteRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { mintLink } from "@/lib/server/tokens";

export const POST = route(
  { name: "bonds.invite", auth: "handle", body: BondInviteRequest, limits: ({ playerId }) => [per.day(`bondinv:p:${playerId}`, 20)] },
  async (c) => {
    const link = await mintLink("h", c.playerId, c.body.clientRef);
    const { data: prior } = await db().from("bond_invites").select("expires_at").eq("from_player_id", c.playerId).eq("client_ref", c.body.clientRef).maybeSingle();
    if (prior) return { url: link.url, expiresAt: new Date((prior as { expires_at: string }).expires_at).toISOString() };
    const expiresAt = new Date(c.now.getTime() + BOND_INVITE_TTL_MS);
    const { error } = await db().from("bond_invites").insert({
      token_hash: link.hash, from_player_id: c.playerId, client_ref: c.body.clientRef, expires_at: expiresAt.toISOString(),
    });
    if (error) return fail("internal");
    return { url: link.url, expiresAt: expiresAt.toISOString() };
  },
);
