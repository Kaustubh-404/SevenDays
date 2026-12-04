// The Spread projection (§7.1, docs/spec-decisions.md #9): short ids, reply levels and the
// columnar `/api/chain` payload. Never carries player ids, names, tokens, deadlines or cities (city bubbles are a
// separate aggregate, never joined to nodes: cities.ts, FR-SPREAD-010).
import type {
  ChainResponse,
  GhostReply,
  GhostResponse,
  NodeEdge,
  NodeState,
  SpreadNode,
} from "@sd/contracts";
import { SPREAD_EDGE_CODES, SPREAD_STATE_CODES } from "@sd/contracts";
import type { NodeRecord } from "./node";

export const BASE62_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const SPREAD_ID_LENGTH = 10;
const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/;

/**
 * Short Spread id: 10 base62 characters from the top 59 bits of a uuid.
 *
 * Exact algorithm (the SQL twin `spread_id(uuid)` implements the same steps):
 * 1. Write the uuid as text, remove the hyphens and lowercase it (32 hex digits).
 * 2. Take the first 15 hex digits (60 bits) as an unsigned integer and shift it right by 1:
 *    `n = BigInt('0x' + hex.slice(0, 15)) >> 1n`, so 0 ≤ n < 2^59. (62^10 ≈ 8.39e17 holds 2^59 ≈
 *    5.76e17 but not 2^60, hence 59 bits.)
 * 3. Encode n in base 62 with the alphabet `0-9A-Za-z` (`0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ
 *    abcdefghijklmnopqrstuvwxyz`; digit value = index), most-significant digit first.
 * 4. Left-pad with `'0'` to exactly 10 characters.
 *
 * With 59 bits, a collision between any two of a million nodes has probability ≈ 1e-6.
 * Throws a TypeError for anything that isn't a uuid.
 */
export function spreadId(uuid: string): string {
  const lower = uuid.toLowerCase();
  if (!UUID_RE.test(lower)) throw new TypeError("spreadId: not a uuid");
  const hex = lower.replace(/-/g, "");
  let n = BigInt(`0x${hex.slice(0, 15)}`) >> 1n;
  let out = "";
  while (n > 0n) {
    out = BASE62_ALPHABET.charAt(Number(n % 62n)) + out;
    n /= 62n;
  }
  return out.padStart(SPREAD_ID_LENGTH, "0");
}

/**
 * Fixed uuid → id vectors (computed independently). The SQL twin `spread_id(uuid)` must return the
 * same ids; its integration test imports this list.
 */
export const SPREAD_ID_VECTORS: readonly (readonly [uuid: string, id: string])[] = [
  ["3f2504e0-4f89-41d3-9a0c-0305e82c3301", "AVE5HMaHUc"],
  ["7c9e6679-7425-40de-944b-e07fc1f90ae7", "KjE2VKnfbK"],
  ["ffffffff-ffff-ffff-ffff-ffffffffffff", "gaCAoPNZQF"],
];

/** The ghost-link fields that drive reply levels. */
export type GhostLinkSignal = { verifiedAt: Date | null; response: GhostResponse };

/**
 * Reply level for `rp` (§6.5, §7.1): 2 = verified (L2b: a ghost link answered `heart` or `joined`),
 * 1 = self-reported (L2a: `ghost_replied = 'yes'`), 0 = none.
 */
export function replyLevel(
  node: { ghostReplied: GhostReply },
  ghostLinks: readonly GhostLinkSignal[],
): 0 | 1 | 2 {
  if (ghostLinks.some((g) => g.response === "heart" || g.response === "joined")) return 2;
  return node.ghostReplied === "yes" ? 1 : 0;
}

/** `v` (L1): 1 if any ghost link was opened by a human tap. */
export function ghostVerified(ghostLinks: readonly GhostLinkSignal[]): 0 | 1 {
  return ghostLinks.some((g) => g.verifiedAt !== null) ? 1 : 0;
}

/** One node as read for the Spread. */
export type SpreadSourceRow = {
  id: string;
  parentId: string | null;
  depth: number;
  state: NodeState;
  edge: NodeEdge;
  createdAt: Date;
  liftedAt: Date | null;
  isDemo: boolean;
  /** The owner is a bot (Kavya); such nodes are shown only inside the demo reel (P-STATS-b). */
  ownerIsBot?: boolean;
  ghostReplied: GhostReply;
  ghostLinks: readonly GhostLinkSignal[];
};

/** Builds a source row from a node record (`created_at` = `cursed_at`). */
export function spreadRowFromNode(
  node: NodeRecord,
  ghostLinks: readonly GhostLinkSignal[],
  extra: { ownerIsBot?: boolean } = {},
): SpreadSourceRow {
  return {
    id: node.id,
    parentId: node.parentId,
    depth: node.depth,
    state: node.state,
    edge: node.edge,
    createdAt: node.cursedAt,
    liftedAt: node.liftedAt,
    isDemo: node.isDemo,
    ghostReplied: node.ghostReplied,
    ghostLinks,
    ...extra,
  };
}

const unixSeconds = (d: Date): number => Math.floor(d.getTime() / 1000);

/** The §7.1 projection of one node. */
export function toSpreadNode(row: SpreadSourceRow): SpreadNode {
  return {
    id: spreadId(row.id),
    p: row.parentId === null ? null : spreadId(row.parentId),
    d: row.depth,
    s: SPREAD_STATE_CODES[row.state],
    e: SPREAD_EDGE_CODES[row.edge],
    t: unixSeconds(row.createdAt),
    lt: row.liftedAt === null ? null : unixSeconds(row.liftedAt),
    rp: replyLevel(row, row.ghostLinks),
    v: ghostVerified(row.ghostLinks),
    demo: row.isDemo || row.ownerIsBot === true ? 1 : 0,
  };
}

/** Index-aligned columns for `ChainResponse.cols`. */
export function toColumns(nodes: readonly SpreadNode[]): ChainResponse["cols"] {
  const cols: ChainResponse["cols"] = {
    id: [],
    p: [],
    d: [],
    s: [],
    e: [],
    t: [],
    lt: [],
    rp: [],
    v: [],
    demo: [],
  };
  for (const n of nodes) {
    cols.id.push(n.id);
    cols.p.push(n.p);
    cols.d.push(n.d);
    cols.s.push(n.s);
    cols.e.push(n.e);
    cols.t.push(n.t);
    cols.lt.push(n.lt);
    cols.rp.push(n.rp);
    cols.v.push(n.v);
    cols.demo.push(n.demo);
  }
  return cols;
}
