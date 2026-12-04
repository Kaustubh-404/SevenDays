// POST /api/bonds/request — request a bond by exact handle, or accept a chain suggestion (FR-BOND-002/005/009).
import { BondRequestRequest, MAX_ACTIVE_BONDS, MAX_OUTGOING_PENDING, REREQUEST_AFTER_DECLINE_MS } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { profileByHandle } from "@/lib/server/people";
import { bondBetween, bondCounts, isBlockedEither, upsertBond, whisper } from "@/lib/server/social";

/** chain_pass requests require a real parent → child node relation between the two players (§8.4). */
async function chainRelated(a: string, b: string): Promise<boolean> {
  const { data } = await db().from("nodes").select("id, parent_id, player_id").in("player_id", [a, b]);
  const rows = (data ?? []) as { id: string; parent_id: string | null; player_id: string }[];
  const owner = new Map(rows.map((r) => [r.id, r.player_id]));
  return rows.some((r) => r.parent_id && owner.has(r.parent_id) && owner.get(r.parent_id) !== r.player_id);
}

export const POST = route(
  { name: "bonds.request", auth: "handle", body: BondRequestRequest, limits: ({ playerId }) => [per.day(`bondreq:p:${playerId}`, 20)] },
  async (c) => {
    const me = c.playerId;
    const target = await profileByHandle(c.body.handle);
    if (!target || target.player_id === me || (await isBlockedEither(me, target.player_id))) return fail("not_found");
    const existing = await bondBetween(me, target.player_id);
    if (existing && (existing.status === "active" || existing.status === "pending")) {
      // they already asked me: accepting by requesting back is consent from both sides
      if (existing.status === "pending" && existing.requested_by === target.player_id) {
        const bond = await upsertBond(me, target.player_id, { origin: existing.origin, requestedBy: me, status: "active" });
        return { bond: { id: bond.id, status: bond.status, origin: bond.origin } };
      }
      return fail("bond_exists");
    }
    if (existing?.ended_reason === "declined" && existing.ended_at &&
        c.now.getTime() - Date.parse(existing.ended_at) < REREQUEST_AFTER_DECLINE_MS) {
      return fail("rate_limited"); // silently rate-limited re-request (§8.4)
    }
    const counts = await bondCounts(me);
    if (counts.active >= MAX_ACTIVE_BONDS || counts.outgoingPending >= MAX_OUTGOING_PENDING) return fail("bond_limit");
    if (c.body.origin === "chain_pass" && !(await chainRelated(me, target.player_id))) return fail("forbidden");
    const bond = await upsertBond(me, target.player_id, { origin: c.body.origin ?? "handle_request", requestedBy: me, status: "pending" });
    await whisper(target.player_id, "bond_request", { actor: me, ref: bond.id, bucket: bond.id });
    return { bond: { id: bond.id, status: bond.status, origin: bond.origin } };
  },
);
