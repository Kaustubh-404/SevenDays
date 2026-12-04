// POST /api/haunt/claim — claim a handle and create a profile (FR-PROF-001…005, FR-PROF-009, FR-SAFE-001/008).
// Pending auto_accept bonds activate in the DB trigger (FR-BOND-007).
import { HauntClaimRequest } from "@sd/contracts";
import { checkTextAllowed, validateHandleForClaim } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer, getProfile } from "@/lib/server/auth";
import { logEvent } from "@/lib/server/curse";
import { profileDto } from "@/lib/server/people";

export const POST = route(
  { name: "haunt.claim", auth: "player", body: HauntClaimRequest, limits: ({ playerId }) => [per.day(`claim-haunt:p:${playerId}`, 5)] },
  async (c) => {
    const b = c.body;
    if (!b.ageOk) return fail("age_required");
    const existing = await getProfile(c.playerId);
    if (existing) return { profile: await profileDto(existing, true), pendingBonds: 0, suggestions: 0 };
    const v = validateHandleForClaim(b.handle);
    if (!v.ok) return fail("handle_invalid");
    if (!checkTextAllowed(b.displayName) || (b.epitaph && !checkTextAllowed(b.epitaph))) return fail("handle_invalid");
    // someone else's previous handle is held for 30 days (FR-PROF-003)
    const { data: held } = await db().from("profiles").select("player_id").eq("previous_handle", v.handle).maybeSingle();
    if (held) return fail("handle_taken");
    await ensurePlayer(c.playerId, { ageOk: true, tz: b.tz ?? null });
    const { error } = await db().from("profiles").insert({
      player_id: c.playerId,
      handle: v.handle,
      display_name: b.displayName,
      epitaph: b.epitaph || null,
      costume_id: b.costumeId,
      tz: b.tz ?? null,
    });
    if (error) return fail(error.code === "23505" ? "handle_taken" : "handle_invalid");
    await logEvent("handle_claimed", { playerId: c.playerId });
    const prof = await getProfile(c.playerId);
    const { count: pending } = await db()
      .from("bonds")
      .select("id", { count: "exact", head: true })
      .or(`player_lo.eq.${c.playerId},player_hi.eq.${c.playerId}`)
      .eq("status", "pending")
      .neq("requested_by", c.playerId);
    return { profile: await profileDto(prof!, true), pendingBonds: pending ?? 0, suggestions: 0 };
  },
);
