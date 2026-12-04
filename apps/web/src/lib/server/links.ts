import "server-only";
// Read-only lookups for link pages. GET is side-effect free (FR-LINK-002, P-LINK-a): never claim, verify or count here.
import { db } from "./supabase";
import { tokenHash } from "./tokens";

const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export async function tapeLinkInfo(token: string): Promise<{ live: boolean; depth: number | null; city: string | null }> {
  if (!TOKEN_RE.test(token)) return { live: false, depth: null, city: null };
  const { data } = await db()
    .from("invites")
    .select("status, kind, expires_at, claims, max_claims, nodes:from_node_id(depth, city)")
    .eq("token_hash", await tokenHash(token))
    .maybeSingle();
  const r = data as { status: string; kind: string; expires_at: string; claims: number; max_claims: number; nodes: { depth: number; city: string | null } | null } | null;
  if (!r || r.kind !== "pass") return { live: false, depth: null, city: null };
  const live = r.status === "open" && r.claims < r.max_claims && new Date(r.expires_at) > new Date();
  return { live, depth: r.nodes?.depth ?? null, city: r.nodes?.city ?? null };
}

export async function ghostLinkInfo(token: string): Promise<{ state: "live" | "expired" | "unknown"; response: string | null }> {
  if (!TOKEN_RE.test(token)) return { state: "unknown", response: null };
  const { data } = await db().from("ghost_links").select("expires_at, revoked_at, response").eq("token_hash", await tokenHash(token)).maybeSingle();
  const r = data as { expires_at: string; revoked_at: string | null; response: string } | null;
  if (!r) return { state: "unknown", response: null };
  if (r.revoked_at || new Date(r.expires_at) <= new Date()) return { state: "expired", response: r.response };
  return { state: "live", response: r.response };
}

export async function roomLinkInfo(token: string) {
  if (!TOKEN_RE.test(token)) return null;
  const { data } = await db().from("rooms").select("id, kind, status, e2e, expires_at, created_by").eq("invite_token_hash", await tokenHash(token)).maybeSingle();
  const r = data as { id: string; kind: string; status: string; e2e: boolean; expires_at: string; created_by: string } | null;
  if (!r) return null;
  const { data: p } = await db().from("profiles").select("handle, costume_id").eq("player_id", r.created_by).maybeSingle();
  return {
    roomId: r.id,
    kind: r.kind,
    status: new Date(r.expires_at) <= new Date() && (r.status === "waiting" || r.status === "active") ? "expired" : r.status,
    e2e: r.e2e,
    host: p ? { handle: (p as { handle: string }).handle, costumeId: (p as { costume_id: string }).costume_id } : null,
  };
}

/** Haunt-me link: the inviter's handle and costume are public to link holders (§17.2.13). */
export async function bondInviteInfo(token: string) {
  if (!TOKEN_RE.test(token)) return null;
  const { data } = await db().from("bond_invites").select("from_player_id, status, expires_at").eq("token_hash", await tokenHash(token)).maybeSingle();
  const r = data as { from_player_id: string; status: string; expires_at: string } | null;
  if (!r) return null;
  const { data: p } = await db().from("profiles").select("handle, display_name, costume_id").eq("player_id", r.from_player_id).maybeSingle();
  const prof = p as { handle: string; display_name: string; costume_id: string } | null;
  return {
    live: r.status === "open" && new Date(r.expires_at) > new Date(),
    inviter: prof ? { handle: prof.handle, displayName: prof.display_name, costumeId: prof.costume_id } : null,
  };
}
