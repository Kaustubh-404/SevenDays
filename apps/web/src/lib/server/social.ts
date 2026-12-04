import "server-only";
import type { BondOrigin, WhisperKind, WhisperPayload } from "@sd/contracts";
import { db } from "./supabase";
import { ApiError } from "./errors";
import { logEvent } from "./curse";

export type BondRow = {
  id: string;
  player_lo: string;
  player_hi: string;
  requested_by: string;
  status: "pending" | "active" | "ended";
  origin: BondOrigin;
  auto_accept: boolean;
  stored_flame: number | string;
  last_event_at: string;
  last_band_notified: "lit" | "flickering" | "embers" | "ghosting" | null;
  formed_at: string | null;
  ended_at: string | null;
  ended_reason: string | null;
  created_at: string;
  is_demo: boolean;
};

export const pair = (a: string, b: string) => (a < b ? { lo: a, hi: b } : { lo: b, hi: a });
export const otherOf = (b: Pick<BondRow, "player_lo" | "player_hi">, me: string) =>
  b.player_lo === me ? b.player_hi : b.player_lo;

export async function bondBetween(a: string, b: string): Promise<BondRow | null> {
  const p = pair(a, b);
  const { data } = await db().from("bonds").select("*").eq("player_lo", p.lo).eq("player_hi", p.hi).maybeSingle();
  return (data as BondRow | null) ?? null;
}

export async function isBlockedEither(a: string, b: string): Promise<boolean> {
  const { data } = await db()
    .from("blocks")
    .select("blocker_id")
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`)
    .limit(1);
  return (data ?? []).length > 0;
}

/** Insert a whisper (ids + kind only; text is rendered client-side). Deduped by (recipient, kind, ref, bucket). */
export async function whisper(
  recipient: string,
  kind: WhisperKind,
  opts: { actor?: string | null; ref?: string | null; payload?: WhisperPayload; bucket?: string } = {},
) {
  await db().rpc("add_whisper", {
    p_recipient: recipient,
    p_kind: kind,
    p_actor: opts.actor ?? null,
    p_ref: opts.ref ?? null,
    p_payload: opts.payload ?? {},
    p_bucket: opts.bucket ?? "",
  });
}

/** A relight / bond event. The DB trigger applies the §8.6 deltas, caps and idempotency. */
export async function bondEvent(
  bondId: string,
  kind: "formed" | "game_move" | "game_finished" | "polaroid_tag" | "reaction" | "summon_vote" | "summon_confirmed" | "relight",
  sourceId: string,
  actorId: string | null,
  at: Date = new Date(),
): Promise<number> {
  const { data, error } = await db()
    .from("bond_events")
    .insert({ bond_id: bondId, kind, source_id: sourceId.slice(0, 160), actor_id: actorId, at: at.toISOString() })
    .select("delta_applied")
    .maybeSingle();
  if (error) return 0;
  return Number((data as { delta_applied: number } | null)?.delta_applied ?? 0);
}

/** Make a bond active now (formed event sets the flame to 100; bond_formed whispers to both). */
export async function activateBond(bond: BondRow, actor: string): Promise<BondRow> {
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from("bonds")
    .update({
      status: "active",
      formed_at: now,
      last_event_at: now,
      stored_flame: 100,
      last_band_notified: "lit",
      ended_at: null,
      ended_by: null,
      ended_reason: null,
      auto_accept: false,
    })
    .eq("id", bond.id)
    .neq("status", "active")
    .select("*")
    .maybeSingle();
  if (error) throw new ApiError("internal");
  if (!data) return bond; // already active (idempotent)
  await bondEvent(bond.id, "formed", bond.id, actor);
  await whisper(bond.player_lo, "bond_formed", { actor: bond.player_hi, ref: bond.id, bucket: bond.id });
  await whisper(bond.player_hi, "bond_formed", { actor: bond.player_lo, ref: bond.id, bucket: bond.id });
  await logEvent("bond_formed", { playerId: actor });
  return data as BondRow;
}

/**
 * Create or reuse the single row for a pair (P-BOND-a) in the given status. Used by ghost-link joins and Haunt-me
 * invites (consent counted from both sides), and by requests (pending).
 */
export async function upsertBond(
  a: string,
  b: string,
  args: { origin: BondOrigin; requestedBy: string; status: "pending" | "active"; autoAccept?: boolean },
): Promise<BondRow> {
  const p = pair(a, b);
  const existing = await bondBetween(a, b);
  if (existing && existing.status === "active") return existing;
  let row: BondRow;
  if (existing) {
    const { data, error } = await db()
      .from("bonds")
      .update({
        status: "pending",
        origin: args.origin,
        requested_by: args.requestedBy,
        auto_accept: args.autoAccept ?? false,
        ended_at: null,
        ended_by: null,
        ended_reason: null,
        created_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) throw new ApiError("internal");
    row = data as BondRow;
  } else {
    const { data, error } = await db()
      .from("bonds")
      .insert({
        player_lo: p.lo,
        player_hi: p.hi,
        requested_by: args.requestedBy,
        status: "pending",
        origin: args.origin,
        auto_accept: args.autoAccept ?? false,
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") {
        const again = await bondBetween(a, b);
        if (again) return again;
      }
      throw new ApiError("internal");
    }
    row = data as BondRow;
  }
  if (args.status === "active") return activateBond(row, args.requestedBy);
  return row;
}

export async function hasProfile(playerId: string): Promise<boolean> {
  const { data } = await db().from("profiles").select("player_id").eq("player_id", playerId).maybeSingle();
  return Boolean(data);
}

/** Active-bond and outgoing-pending counts for FR-BOND-009. */
export async function bondCounts(playerId: string): Promise<{ active: number; outgoingPending: number }> {
  const [{ count: active }, { count: outgoing }] = await Promise.all([
    db()
      .from("bonds")
      .select("id", { count: "exact", head: true })
      .or(`player_lo.eq.${playerId},player_hi.eq.${playerId}`)
      .eq("status", "active"),
    db()
      .from("bonds")
      .select("id", { count: "exact", head: true })
      .eq("requested_by", playerId)
      .eq("status", "pending"),
  ]);
  return { active: active ?? 0, outgoingPending: outgoing ?? 0 };
}
