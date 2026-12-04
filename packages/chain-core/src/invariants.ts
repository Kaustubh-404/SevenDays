// Static forest invariants (§6.7 P-CORE-a…f) over a set of node records. Used by the property tests
// and by `pnpm sim check` on staging exports.
import { MAX_PASSES, isActiveState } from "@sd/contracts";
import type { NodeRecord } from "./node";

export type CoreProperty =
  "P-CORE-a" | "P-CORE-b" | "P-CORE-c" | "P-CORE-d" | "P-CORE-e" | "P-CORE-f";

export type ForestViolation = { property: CoreProperty; nodeId: string; message: string };

/**
 * Checks every node against:
 * - a: non-root nodes have an existing parent and depth = parent.depth + 1; roots have depth 0;
 * - b: no node is its own ancestor; `path` = the parent chain + self; `rootId` = `path[0]`;
 * - c: 0 ≤ passes_used ≤ 3; `warmed`/`summoned` imply pass 1; passes 2–3 only when `lifted`;
 * - d: at most one active node per player;
 * - e: `lifted` ⇔ `lifted_at` set, and a lift implies `warmed_at`, `summoned_at`, `reached_out_at`;
 * - f: rewinds_used ∈ {0,1}; `rewound` implies rewinds_used = 1.
 */
export function checkForest(nodes: readonly NodeRecord[]): ForestViolation[] {
  const out: ForestViolation[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const v = (property: CoreProperty, nodeId: string, message: string) =>
    out.push({ property, nodeId, message });

  for (const n of nodes) {
    // P-CORE-a
    if (n.parentId === null) {
      if (n.depth !== 0) v("P-CORE-a", n.id, `root has depth ${n.depth}`);
      if (n.edge === "pass" || n.edge === "ghost")
        v("P-CORE-a", n.id, `${n.edge} edge without a parent`);
    } else {
      const parent = byId.get(n.parentId);
      if (parent === undefined) v("P-CORE-a", n.id, "parent missing");
      else if (n.depth !== parent.depth + 1) {
        v("P-CORE-a", n.id, `depth ${n.depth} ≠ parent depth ${parent.depth} + 1`);
      }
      if (n.edge === "root") v("P-CORE-a", n.id, "root edge with a parent");
    }

    // P-CORE-b: walk the parent chain with a visited set.
    const chain: string[] = [];
    const seen = new Set<string>();
    let cur: NodeRecord | undefined = n;
    let cyclic = false;
    while (cur !== undefined) {
      if (seen.has(cur.id)) {
        cyclic = true;
        break;
      }
      seen.add(cur.id);
      chain.unshift(cur.id);
      cur = cur.parentId === null ? undefined : byId.get(cur.parentId);
    }
    if (cyclic) v("P-CORE-b", n.id, "node is its own ancestor");
    else {
      const complete = byId.get(chain[0] ?? "")?.parentId === null;
      if (complete && chain.join("/") !== n.path.join("/")) {
        v("P-CORE-b", n.id, `path ${n.path.join("/")} ≠ parent chain ${chain.join("/")}`);
      }
      if (n.path[n.path.length - 1] !== n.id) v("P-CORE-b", n.id, "path does not end at the node");
      if (n.path.length !== n.depth + 1) v("P-CORE-b", n.id, "path length ≠ depth + 1");
      if (n.path[0] !== n.rootId) v("P-CORE-b", n.id, "rootId ≠ path[0]");
      if (new Set(n.path).size !== n.path.length) v("P-CORE-b", n.id, "path repeats a node");
    }

    // P-CORE-c
    if (!Number.isInteger(n.passesUsed) || n.passesUsed < 0 || n.passesUsed > MAX_PASSES) {
      v("P-CORE-c", n.id, `passes_used ${n.passesUsed} outside 0..3`);
    }
    if ((n.state === "warmed" || n.state === "summoned") && n.passesUsed < 1) {
      v("P-CORE-c", n.id, `${n.state} without pass 1`);
    }
    if (n.passesUsed > 1 && n.state !== "lifted") {
      v("P-CORE-c", n.id, `${n.passesUsed} passes while ${n.state}`);
    }
    if (n.warmedAt !== null && n.passesUsed < 1)
      v("P-CORE-c", n.id, "warmed_at set without pass 1");

    // P-CORE-e
    if ((n.state === "lifted") !== (n.liftedAt !== null)) {
      v("P-CORE-e", n.id, "lifted state and lifted_at disagree");
    }
    if (
      n.liftedAt !== null &&
      (n.warmedAt === null || n.summonedAt === null || n.reachedOutAt === null)
    ) {
      v("P-CORE-e", n.id, "lifted without warmed_at, summoned_at and reached_out_at");
    }
    if (n.summonedAt !== null && n.warmedAt === null) {
      v("P-CORE-e", n.id, "summoned_at set without warmed_at");
    }

    // P-CORE-f
    if (n.rewindsUsed !== 0 && n.rewindsUsed !== 1)
      v("P-CORE-f", n.id, "rewinds_used outside {0,1}");
    if (n.state === "rewound" && n.rewindsUsed !== 1)
      v("P-CORE-f", n.id, "rewound with rewinds_used = 0");
  }

  // P-CORE-d
  const activeByPlayer = new Map<string, string[]>();
  for (const n of nodes) {
    if (!isActiveState(n.state)) continue;
    const list = activeByPlayer.get(n.playerId) ?? [];
    list.push(n.id);
    activeByPlayer.set(n.playerId, list);
  }
  for (const ids of activeByPlayer.values()) {
    if (ids.length > 1) {
      for (const id of ids) v("P-CORE-d", id, `player has ${ids.length} active nodes`);
    }
  }
  return out;
}
