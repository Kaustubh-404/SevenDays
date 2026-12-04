// PATCH /api/profile — edit your profile (FR-PROF-003…005, FR-PROF-009). DELETE /api/profile — Delete my Haunt
// (FR-PRIV-009): one transaction via delete_haunt(), storage objects removed, auth user deleted.
import { HANDLE_CHANGE_EVERY_MS, ProfileDeleteRequest, ProfilePatchRequest } from "@sd/contracts";
import { checkTextAllowed, validateHandleForClaim } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { getProfile } from "@/lib/server/auth";
import { TOMBSTONE_PLAYER_ID } from "@/lib/server/env";
import { profileDto } from "@/lib/server/people";
import { verifyStoredImage } from "@/lib/server/image-check";

export const PATCH = route(
  { name: "profile.patch", auth: "handle", body: ProfilePatchRequest, limits: ({ playerId }) => [per.hour(`profile:p:${playerId}`, 20)] },
  async (c) => {
    const b = c.body;
    const me = c.profile!;
    const patch: Record<string, unknown> = {};
    if (b.handle && b.handle !== me.handle) {
      const v = validateHandleForClaim(b.handle);
      if (!v.ok) return fail("handle_invalid");
      if (me.handle_changed_at && c.now.getTime() - Date.parse(me.handle_changed_at) < HANDLE_CHANGE_EVERY_MS) {
        return fail("handle_change_too_soon");
      }
      const { data: taken } = await db()
        .from("profiles")
        .select("player_id")
        .or(`handle.eq.${v.handle},previous_handle.eq.${v.handle}`)
        .neq("player_id", c.playerId)
        .limit(1);
      if ((taken ?? []).length) return fail("handle_taken");
      patch["handle"] = v.handle;
      patch["previous_handle"] = me.handle;
      patch["handle_changed_at"] = c.now.toISOString();
    }
    if (b.displayName !== undefined) {
      if (!checkTextAllowed(b.displayName)) return fail("handle_invalid");
      patch["display_name"] = b.displayName;
    }
    if (b.epitaph !== undefined) {
      if (b.epitaph && !checkTextAllowed(b.epitaph)) return fail("handle_invalid");
      patch["epitaph"] = b.epitaph || null;
    }
    if (b.costumeId) patch["costume_id"] = b.costumeId;
    if (b.tz) patch["tz"] = b.tz;
    if (b.showCity !== undefined) patch["show_city"] = b.showCity;
    if (b.avatarKind === "costume") {
      patch["avatar_kind"] = "costume";
    } else if (b.avatarKind === "photo") {
      const path = b.avatarPath ?? me.avatar_path;
      if (!path || !path.startsWith(`${c.playerId}/avatar-`)) return fail("forbidden");
      const { data: obj } = await db().storage.from("polaroids").list(c.playerId, { search: path.split("/")[1] ?? "" });
      if (!obj?.length) return fail("not_found");
      const verdict = await verifyStoredImage(path);
      if (verdict !== "ok") return fail(verdict);
      patch["avatar_kind"] = "photo";
      patch["avatar_path"] = path;
    }
    if (Object.keys(patch).length) {
      const { error } = await db().from("profiles").update(patch).eq("player_id", c.playerId);
      if (error) return fail(error.code === "23505" ? "handle_taken" : "invalid_request");
    }
    return { profile: await profileDto((await getProfile(c.playerId))!, true) };
  },
);

export const DELETE = route(
  { name: "profile.delete", auth: "handle", body: ProfileDeleteRequest, limits: ({ playerId }) => [per.day(`delete:p:${playerId}`, 3)] },
  async (c) => {
    const { data, error } = await db().rpc("delete_haunt", { p_player: c.playerId, p_tombstone: TOMBSTONE_PLAYER_ID });
    if (error) return fail("internal");
    const paths = ((data as { paths: string[] }).paths ?? []).filter(Boolean);
    for (let i = 0; i < paths.length; i += 100) await db().storage.from("polaroids").remove(paths.slice(i, i + 100));
    // any orphaned objects under the player's prefix (uploads never posted)
    const { data: rest } = await db().storage.from("polaroids").list(c.playerId, { limit: 1000 });
    if (rest?.length) await db().storage.from("polaroids").remove(rest.map((o) => `${c.playerId}/${o.name}`));
    await db().auth.admin.deleteUser(c.playerId);
    return { ok: true };
  },
);
