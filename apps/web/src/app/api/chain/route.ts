// GET /api/chain [public] — the anonymised Spread projection (§7.1, FR-SPREAD-001). Never player ids, names,
// tokens, deadlines or cities: city bubbles are a separate aggregate (GET /api/cities, FR-SPREAD-010), never joined to
// nodes. Columnar, short ids (spec-decisions #9). `since` returns only rows changed after it.
import { toColumns, toSpreadNode, type GhostLinkSignal } from "@sd/chain-core";
import { ChainQuery } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";

type Row = {
  id: string;
  parent_id: string | null;
  depth: number;
  state: import("@sd/contracts").NodeState;
  edge: import("@sd/contracts").NodeEdge;
  cursed_at: string;
  lifted_at: string | null;
  updated_at: string;
  is_demo: boolean;
  ghost_replied: import("@sd/contracts").GhostReply;
  players: { is_bot: boolean } | null;
  ghost_links: { verified_at: string | null; response: import("@sd/contracts").GhostResponse }[];
};

export const GET = route(
  {
    name: "chain",
    auth: "public",
    query: ChainQuery,
    cache: "public-short",
    limits: ({ ip }) => [per.min(`chain:ip:${ip}`, 120)],
  },
  async (c) => {
    const q = c.query;
    let req = db()
      .from("nodes")
      .select(
        "id, parent_id, depth, state, edge, cursed_at, lifted_at, updated_at, is_demo, ghost_replied, " +
          "players(is_bot), ghost_links!ghost_links_node_id_fkey(verified_at, response)",
      )
      .order(q.since ? "updated_at" : "cursed_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(q.limit);
    if (q.since) req = req.gt("updated_at", q.since);
    if (q.cursor) {
      const [t, id] = Buffer.from(q.cursor, "base64url").toString("utf8").split("|");
      if (t && id) req = req.or(`cursed_at.gt.${t},and(cursed_at.eq.${t},id.gt.${id})`);
    }
    const { data, error } = await req;
    if (error) return fail("internal");
    const rows = (data ?? []) as unknown as Row[];
    const nodes = rows.map((r) => {
      const links: GhostLinkSignal[] = r.ghost_links.map((g) => ({
        verifiedAt: g.verified_at ? new Date(g.verified_at) : null,
        response: g.response,
      }));
      return toSpreadNode({
        id: r.id,
        parentId: r.parent_id,
        depth: r.depth,
        state: r.state,
        edge: r.edge,
        createdAt: new Date(r.cursed_at),
        liftedAt: r.lifted_at ? new Date(r.lifted_at) : null,
        isDemo: r.is_demo,
        ownerIsBot: r.players?.is_bot === true,
        ghostReplied: r.ghost_replied,
        ghostLinks: links,
      });
    });
    const last = rows[rows.length - 1];
    const maxUpdated = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), q.since ?? new Date(0).toISOString());
    return {
      cols: toColumns(nodes),
      nextSince: new Date(maxUpdated).toISOString(),
      nextCursor:
        rows.length === q.limit && last && !q.since
          ? Buffer.from(`${last.cursed_at}|${last.id}`, "utf8").toString("base64url")
          : null,
      serverTime: c.now.toISOString(),
    };
  },
);
