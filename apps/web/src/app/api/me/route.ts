// GET /api/me — resume state for "/" and "/curse" (FR-CURSE-022; spec-decisions #5).
import { rootAvailableAt } from "@sd/chain-core";
import { GHOST_LINKS_DISABLED_MS, UNWANTED_REPORTS_DISABLE, type MeResponse } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { getProfile } from "@/lib/server/auth";
import { signedUrl } from "@/lib/server/storage";
import { activeNodeOf, fullNodeDto, latestNodeOf } from "@/lib/server/curse";

export const GET = route(
  { name: "me", auth: "player", limits: ({ playerId }) => [per.hour(`me:p:${playerId}`, 600)] },
  async (c): Promise<MeResponse> => {
    const p = c.playerId;
    const [{ data: player }, active, latest, profile] = await Promise.all([
      db().from("players").select("age_ok, city_opt_in").eq("id", p).maybeSingle(),
      activeNodeOf(p),
      latestNodeOf(p),
      getProfile(p),
    ]);
    const focus = active ?? latest;
    let passes: MeResponse["passes"] = [];
    let ghostLinks: MeResponse["ghostLinks"] = [];
    let ghostLinksDisabled = false;
    if (focus) {
      const [{ data: inv }, { data: gl }, { data: allNodes }] = await Promise.all([
        db().from("invites").select("id, status, created_at, expires_at").eq("from_node_id", focus.id).eq("kind", "pass").order("created_at"),
        db().from("ghost_links").select("id, response, verified_at, created_at, expires_at").eq("node_id", focus.id).order("created_at"),
        db().from("nodes").select("id").eq("player_id", p),
      ]);
      passes = ((inv ?? []) as { id: string; status: MeResponse["passes"][number]["status"]; created_at: string; expires_at: string }[]).map(
        (r, i) => ({
          inviteId: r.id,
          passNumber: i + 1,
          status: r.status === "open" && new Date(r.expires_at) <= c.now ? "expired" : r.status,
          createdAt: new Date(r.created_at).toISOString(),
          expiresAt: new Date(r.expires_at).toISOString(),
        }),
      );
      ghostLinks = ((gl ?? []) as { id: string; response: MeResponse["ghostLinks"][number]["response"]; verified_at: string | null; created_at: string; expires_at: string }[]).map((r) => ({
        id: r.id,
        response: r.response,
        verified: r.verified_at !== null,
        createdAt: new Date(r.created_at).toISOString(),
        expiresAt: new Date(r.expires_at).toISOString(),
      }));
      const ids = ((allNodes ?? []) as { id: string }[]).map((n) => n.id);
      if (ids.length) {
        const { count } = await db()
          .from("reports")
          .select("id", { count: "exact", head: true })
          .eq("target_type", "node")
          .eq("reason", "unwanted_contact")
          .in("target_id", ids)
          .gte("created_at", new Date(c.now.getTime() - GHOST_LINKS_DISABLED_MS).toISOString());
        ghostLinksDisabled = (count ?? 0) >= UNWANTED_REPORTS_DISABLE;
      }
    }
    const { data: lastRoot } = await db()
      .from("nodes")
      .select("created_at")
      .eq("player_id", p)
      .eq("edge", "root")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const ra = rootAvailableAt(lastRoot ? new Date(lastRoot.created_at as string) : null);
    let unread = 0;
    if (profile) {
      const { count } = await db()
        .from("whispers")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", p)
        .is("read_at", null);
      unread = count ?? 0;
    }
    return {
      player: player ? { ageOk: Boolean(player.age_ok), cityOptIn: Boolean(player.city_opt_in) } : null,
      activeNode: active ? await fullNodeDto(active) : null,
      latestNode: latest ? await fullNodeDto(latest) : null,
      passes,
      ghostLinks,
      profile: profile
        ? {
            handle: profile.handle,
            displayName: profile.display_name,
            costumeId: profile.costume_id,
            avatarKind: profile.avatar_kind,
            avatarUrl: profile.avatar_kind === "photo" ? await signedUrl(profile.avatar_path) : null,
            epitaph: profile.epitaph,
            tz: profile.tz,
            saved: c.caller ? !c.caller.isAnonymous : false,
            handleChangedAt: profile.handle_changed_at ? new Date(profile.handle_changed_at).toISOString() : null,
          }
        : null,
      unread,
      rootAvailableAt: ra && ra > c.now ? ra.toISOString() : null,
      ghostLinksDisabled,
    };
  },
);
