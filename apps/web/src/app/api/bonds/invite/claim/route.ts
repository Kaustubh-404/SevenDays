// POST /api/bonds/invite/claim — claim a Haunt-me link: an active bond (origin haunt_invite; FR-BOND-008).
import { BondInviteClaimRequest, MAX_ACTIVE_BONDS } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { tokenHash } from "@/lib/server/tokens";
import { bondBetween, bondCounts, isBlockedEither, upsertBond } from "@/lib/server/social";

export const POST = route(
  { name: "bonds.invite.claim", auth: "handle", body: BondInviteClaimRequest, limits: ({ ip }) => [per.hour(`bondinvclaim:ip:${ip}`, 30)] },
  async (c) => {
    const me = c.playerId;
    const { data } = await db().from("bond_invites").select("id, from_player_id, status, expires_at").eq("token_hash", await tokenHash(c.body.token)).maybeSingle();
    const inv = data as { id: string; from_player_id: string; status: string; expires_at: string } | null;
    if (!inv) return fail("not_found");
    if (inv.from_player_id === me) return fail("self_claim");
    if (await isBlockedEither(me, inv.from_player_id)) return fail("not_found");
    const existing = await bondBetween(me, inv.from_player_id);
    if (existing?.status === "active") return fail("bond_exists");
    if (inv.status === "claimed") return fail("already_claimed");
    if (inv.status !== "open" || new Date(inv.expires_at) <= c.now) return fail("invite_expired");
    const counts = await bondCounts(me);
    if (counts.active >= MAX_ACTIVE_BONDS) return fail("bond_limit");
    const { data: claimed } = await db().from("bond_invites").update({ status: "claimed", claimed_by: me })
      .eq("id", inv.id).eq("status", "open").select("id").maybeSingle();
    if (!claimed) return fail("already_claimed");
    const bond = await upsertBond(me, inv.from_player_id, { origin: "haunt_invite", requestedBy: inv.from_player_id, status: "active" });
    return { bond: { id: bond.id, status: bond.status, origin: "haunt_invite" } };
  },
);
