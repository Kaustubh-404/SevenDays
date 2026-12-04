// Public counters recomputed from raw rows (§7.4, §21.4). The database keeps `stats` with triggers;
// this projection is the reference those triggers are checked against (P-STATS-a) and what the
// stats-reconcile job compares with.
import type {
  BondStatus,
  GhostReply,
  GhostResponse,
  InviteKind,
  InviteStatus,
  NodeEdge,
  RoomStatus,
  StatsDto,
} from "@sd/contracts";

export type StatsNodeRow = {
  id: string;
  playerId: string;
  edge: NodeEdge;
  depth: number;
  isDemo: boolean;
  reachedOutAt: Date | null;
  liftedAt: Date | null;
  ghostReplied: GhostReply;
};
export type StatsInviteRow = {
  kind: InviteKind;
  status: InviteStatus;
  fromNodeId: string | null;
  claimedNodeId: string | null;
};
export type StatsGhostLinkRow = {
  nodeId: string;
  verifiedAt: Date | null;
  response: GhostResponse;
};
export type StatsBondRow = {
  status: BondStatus;
  playerLo: string;
  playerHi: string;
  isDemo: boolean;
};
export type StatsRoomRow = {
  status: RoomStatus;
  isDemo: boolean;
  /** Seated players (`room_members.player_id`). */
  playerIds: readonly string[];
};
export type StatsPlayerRow = {
  id: string;
  isBot: boolean;
  isDemo: boolean;
  city: string | null;
  cityOptIn: boolean;
};

export type StatsInput = {
  nodes: readonly StatsNodeRow[];
  invites: readonly StatsInviteRow[];
  ghostLinks: readonly StatsGhostLinkRow[];
  bonds: readonly StatsBondRow[];
  rooms: readonly StatsRoomRow[];
  players: readonly StatsPlayerRow[];
};

/** The counters of `GET /api/stats`, without `updatedAt`. */
export type StatsCounters = Omit<StatsDto, "updatedAt">;
export const STATS_COUNTER_KEYS = [
  "cursed",
  "passed",
  "reachedOut",
  "verified",
  "repliesSelf",
  "repliesVerified",
  "replies",
  "ghostsJoined",
  "lifted",
  "maxDepth",
  "bonds",
  "gamesFinished",
  "cities",
] as const satisfies readonly (keyof StatsCounters)[];

/** Opt-in cities count once they have this many players (k-anonymity, §7.4). */
export const CITY_MIN_PLAYERS = 3;

/**
 * Exact §7.4 definitions. Exclusions:
 * - a node counts only if `is_demo = false` and its player is not `is_bot` ("real nodes");
 * - `passed` counts claimed `pass` invites whose inviting node is real (and whose claimed node,
 *   when known, is real);
 * - `verified` / `replies_verified` count real nodes with ≥ 1 qualifying ghost link (each node once);
 * - `replies_self` counts real nodes with `ghost_replied = 'yes'` that are NOT in replies_verified,
 *   so `replies` counts each node once;
 * - `bonds` and `games_finished` count only rows that are not `is_demo` and whose players all exist
 *   and are neither `is_bot` nor `is_demo` ("real players"); a finished room needs two distinct
 *   real players;
 * - `cities` counts distinct opt-in cities with ≥ 3 real players.
 */
export function statsProjection(input: StatsInput): StatsCounters {
  const players = new Map(input.players.map((p) => [p.id, p]));
  const isRealPlayer = (id: string): boolean => {
    const p = players.get(id);
    return p !== undefined && !p.isBot && !p.isDemo;
  };
  const isRealNode = (n: StatsNodeRow): boolean =>
    !n.isDemo && players.get(n.playerId)?.isBot !== true;

  const nodesById = new Map(input.nodes.map((n) => [n.id, n]));
  const real = input.nodes.filter(isRealNode);
  const realIds = new Set(real.map((n) => n.id));

  const verifiedNodes = new Set<string>();
  const repliedNodes = new Set<string>();
  for (const g of input.ghostLinks) {
    if (!realIds.has(g.nodeId)) continue;
    if (g.verifiedAt !== null) verifiedNodes.add(g.nodeId);
    if (g.response === "heart" || g.response === "joined") repliedNodes.add(g.nodeId);
  }

  let passed = 0;
  for (const inv of input.invites) {
    if (inv.kind !== "pass" || inv.status !== "claimed" || inv.fromNodeId === null) continue;
    if (!realIds.has(inv.fromNodeId)) continue;
    if (inv.claimedNodeId !== null) {
      const child = nodesById.get(inv.claimedNodeId);
      if (child !== undefined && !isRealNode(child)) continue;
    }
    passed++;
  }

  let reachedOut = 0;
  let lifted = 0;
  let ghostsJoined = 0;
  let repliesSelf = 0;
  let maxDepth = 0;
  for (const n of real) {
    if (n.reachedOutAt !== null) reachedOut++;
    if (n.liftedAt !== null) lifted++;
    if (n.edge === "ghost") ghostsJoined++;
    if (n.ghostReplied === "yes" && !repliedNodes.has(n.id)) repliesSelf++;
    if (n.depth > maxDepth) maxDepth = n.depth;
  }

  const bonds = input.bonds.filter(
    (b) =>
      b.status === "active" && !b.isDemo && isRealPlayer(b.playerLo) && isRealPlayer(b.playerHi),
  ).length;

  const gamesFinished = input.rooms.filter((r) => {
    if (r.status !== "finished" || r.isDemo) return false;
    const seated = new Set(r.playerIds);
    return seated.size === 2 && [...seated].every(isRealPlayer);
  }).length;

  const cityCounts = new Map<string, number>();
  for (const p of input.players) {
    if (!p.cityOptIn || p.city === null || p.isBot || p.isDemo) continue;
    cityCounts.set(p.city, (cityCounts.get(p.city) ?? 0) + 1);
  }
  const cities = [...cityCounts.values()].filter((c) => c >= CITY_MIN_PLAYERS).length;

  const repliesVerified = repliedNodes.size;
  return {
    cursed: real.length,
    passed,
    reachedOut,
    verified: verifiedNodes.size,
    repliesSelf,
    repliesVerified,
    replies: repliesSelf + repliesVerified,
    ghostsJoined,
    lifted,
    maxDepth,
    bonds,
    gamesFinished,
    cities,
  };
}

/** Counters that differ between two snapshots (for the stats-reconcile job). */
export function statsDiff(
  expected: StatsCounters,
  actual: StatsCounters,
): { key: keyof StatsCounters; expected: number; actual: number }[] {
  return STATS_COUNTER_KEYS.filter((k) => expected[k] !== actual[k]).map((k) => ({
    key: k,
    expected: expected[k],
    actual: actual[k],
  }));
}
