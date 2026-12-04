import "server-only";
import type { NodeRecord } from "@sd/chain-core";
import type { EventMeta, EventType, NodeDto } from "@sd/contracts";
import { db } from "./supabase";
import { ApiError } from "./errors";
import { json } from "./handler";

export const NODE_COLS =
  "id, player_id, parent_id, root_id, edge, depth, path, state, cursed_at, deadline_at, warmed_at, summoned_at, " +
  "lifted_at, reached_out_at, lapsed_at, broken_at, rewinds_used, ghost_replied, ghost_replied_at, ghost_verified_at, " +
  "passes_used, city, is_demo, created_at";

export type NodeRow = {
  id: string;
  player_id: string;
  parent_id: string | null;
  root_id: string;
  edge: NodeRecord["edge"];
  depth: number;
  path: string;
  state: NodeRecord["state"];
  cursed_at: string;
  deadline_at: string;
  warmed_at: string | null;
  summoned_at: string | null;
  lifted_at: string | null;
  reached_out_at: string | null;
  lapsed_at: string | null;
  broken_at: string | null;
  rewinds_used: number;
  ghost_replied: NodeRecord["ghostReplied"];
  ghost_replied_at: string | null;
  ghost_verified_at: string | null;
  passes_used: number;
  city: string | null;
  is_demo: boolean;
  created_at: string;
};

const d = (s: string | null) => (s ? new Date(s) : null);
const iso = (x: Date | null) => (x ? x.toISOString() : null);

/** ltree labels are node uuids without hyphens. */
export function labelToUuid(label: string): string {
  const h = label.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export function rowToRecord(r: NodeRow): NodeRecord {
  return {
    id: r.id,
    playerId: r.player_id,
    parentId: r.parent_id,
    rootId: r.root_id,
    edge: r.edge,
    depth: r.depth,
    path: String(r.path).split(".").map(labelToUuid),
    state: r.state,
    cursedAt: new Date(r.cursed_at),
    deadlineAt: new Date(r.deadline_at),
    warmedAt: d(r.warmed_at),
    summonedAt: d(r.summoned_at),
    reachedOutAt: d(r.reached_out_at),
    liftedAt: d(r.lifted_at),
    lapsedAt: d(r.lapsed_at),
    brokenAt: d(r.broken_at),
    rewindsUsed: (r.rewinds_used === 1 ? 1 : 0),
    ghostReplied: r.ghost_replied,
    passesUsed: Math.min(3, Math.max(0, r.passes_used)) as NodeRecord["passesUsed"],
    isDemo: r.is_demo,
  };
}

/** The DB patch for the lifecycle fields a reducer may change. */
export function recordPatch(n: NodeRecord): Record<string, unknown> {
  return {
    state: n.state,
    deadline_at: n.deadlineAt.toISOString(),
    warmed_at: iso(n.warmedAt),
    summoned_at: iso(n.summonedAt),
    reached_out_at: iso(n.reachedOutAt),
    lifted_at: iso(n.liftedAt),
    lapsed_at: iso(n.lapsedAt),
    broken_at: iso(n.brokenAt),
    rewinds_used: n.rewindsUsed,
    ghost_replied: n.ghostReplied,
  };
}

export type LinkSummary = { count: number; verified: boolean; repliedVerified: boolean };

export async function linkSummary(nodeId: string): Promise<LinkSummary> {
  const { data } = await db().from("ghost_links").select("verified_at, response").eq("node_id", nodeId);
  const rows = (data ?? []) as { verified_at: string | null; response: string }[];
  return {
    count: rows.length,
    verified: rows.some((r) => r.verified_at),
    repliedVerified: rows.some((r) => r.response === "heart" || r.response === "joined"),
  };
}

export function nodeDto(r: NodeRow, links: LinkSummary): NodeDto {
  return {
    id: r.id,
    parentId: r.parent_id,
    state: r.state,
    edge: r.edge,
    depth: r.depth,
    cursedAt: new Date(r.cursed_at).toISOString(),
    deadlineAt: new Date(r.deadline_at).toISOString(),
    warmedAt: iso(d(r.warmed_at)),
    summonedAt: iso(d(r.summoned_at)),
    reachedOutAt: iso(d(r.reached_out_at)),
    liftedAt: iso(d(r.lifted_at)),
    lapsedAt: iso(d(r.lapsed_at)),
    brokenAt: iso(d(r.broken_at)),
    passesUsed: Math.min(3, r.passes_used),
    rewindsUsed: r.rewinds_used === 1 ? 1 : 0,
    ghostReplied: r.ghost_replied,
    replyLevel: links.repliedVerified ? 2 : r.ghost_replied === "yes" ? 1 : 0,
    ghostVerified: links.verified,
    ghostLinksUsed: Math.min(3, links.count),
    isDemo: r.is_demo,
  };
}

export async function fullNodeDto(r: NodeRow): Promise<NodeDto> {
  return nodeDto(r, await linkSummary(r.id));
}

export async function loadNode(id: string): Promise<NodeRow | null> {
  const { data } = await db().from("nodes").select(NODE_COLS).eq("id", id).maybeSingle();
  return (data as NodeRow | null) ?? null;
}

/** Own node or 403 (`forbidden`); missing → 404. */
export async function loadOwnedNode(id: string, playerId: string): Promise<NodeRow> {
  const row = await loadNode(id);
  if (!row) throw new ApiError("not_found");
  if (row.player_id !== playerId) throw new ApiError("forbidden");
  return row;
}

export async function activeNodeOf(playerId: string): Promise<NodeRow | null> {
  const { data } = await db()
    .from("nodes")
    .select(NODE_COLS)
    .eq("player_id", playerId)
    .in("state", ["received", "warmed", "summoned", "rewound"])
    .maybeSingle();
  return (data as NodeRow | null) ?? null;
}

export async function latestNodeOf(playerId: string): Promise<NodeRow | null> {
  const { data } = await db()
    .from("nodes")
    .select(NODE_COLS)
    .eq("player_id", playerId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as NodeRow | null) ?? null;
}

/** Player ids on a node's path (root..node inclusive) — the FR-CURSE-007 cycle guard input. */
export async function pathPlayerIds(row: NodeRow): Promise<string[]> {
  const ids = String(row.path).split(".").map(labelToUuid);
  const { data } = await db().from("nodes").select("player_id").in("id", ids);
  return ((data ?? []) as { player_id: string }[]).map((x) => x.player_id);
}

/** FR-CURSE-020: a retried clientEventId returns the stored first response with `Idempotent-Replay: true`. */
export async function replayIfSeen(playerId: string, clientEventId: string): Promise<Response | null> {
  const { data } = await db()
    .from("events")
    .select("result")
    .eq("player_id", playerId)
    .eq("client_event_id", clientEventId)
    .maybeSingle();
  if (!data) return null;
  const result = (data as { result: unknown }).result;
  if (result === null || result === undefined) return null;
  return json(result, { headers: { "Idempotent-Replay": "true", "Cache-Control": "no-store" } });
}

/** Insert an analytics/dedupe event. Meta is whitelisted by contracts + a DB check (FR-PRIV-005). */
export async function logEvent(
  type: EventType,
  opts: {
    playerId?: string | null;
    nodeId?: string | null;
    clientEventId?: string | null;
    result?: unknown;
    meta?: EventMeta;
    isDemo?: boolean;
  } = {},
): Promise<"ok" | "duplicate"> {
  const { error } = await db()
    .from("events")
    .insert({
      type,
      player_id: opts.playerId ?? null,
      node_id: opts.nodeId ?? null,
      client_event_id: opts.clientEventId ?? null,
      result: opts.result ?? null,
      meta: opts.meta ?? {},
      is_demo: opts.isDemo ?? false,
    });
  if (error?.code === "23505") return "duplicate";
  if (error) throw new ApiError("internal");
  return "ok";
}

export async function storeResult(playerId: string, clientEventId: string, result: unknown) {
  await db()
    .from("events")
    .update({ result })
    .eq("player_id", playerId)
    .eq("client_event_id", clientEventId);
}

/** Apply a reducer result with an optimistic guard on the previous state (concurrent taps / two tabs). */
export async function writeNode(before: NodeRow, after: NodeRecord): Promise<NodeRow> {
  const { data, error } = await db()
    .from("nodes")
    .update(recordPatch(after))
    .eq("id", before.id)
    .eq("state", before.state)
    .eq("deadline_at", before.deadline_at)
    .select(NODE_COLS)
    .maybeSingle();
  if (error) {
    if (error.code === "23505") throw new ApiError("already_cursed");
    throw new ApiError("internal");
  }
  if (!data) throw new ApiError("illegal_transition");
  return data as unknown as NodeRow;
}
