// GET /api/search?handle= — exact, normalised handle lookup only (§8.5, FR-BOND-011…013). Not found, blocked and
// search-hidden return the same 404, padded to a constant ~150 ms. Logged as `search` with meta.found only.
import { isHandleShapeValid, normaliseHandleInput, SEARCH_PAD_MS, SearchQuery } from "@sd/contracts";
import { route, json } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { ApiError, errorBody } from "@/lib/server/errors";
import { bondBetween, isBlockedEither } from "@/lib/server/social";
import { minimalCard, profileByHandle } from "@/lib/server/people";
import { logEvent } from "@/lib/server/curse";

const pad = (start: number) => new Promise((r) => setTimeout(r, Math.max(0, SEARCH_PAD_MS - (Date.now() - start))));

export const GET = route(
  {
    name: "search",
    auth: "handle",
    query: SearchQuery,
    limits: ({ playerId }) => [per.min(`search:p:${playerId}`, 5), per.hour(`search:ph:${playerId}`, 30)],
  },
  async (c) => {
    const started = Date.now();
    const h = normaliseHandleInput(c.query.handle);
    if (!isHandleShapeValid(h)) throw new ApiError("invalid_handle_input");
    const p = await profileByHandle(h);
    const visible =
      p !== null && p.player_id !== c.playerId && !p.search_hidden_at && !(await isBlockedEither(c.playerId, p.player_id));
    const self = p !== null && p.player_id === c.playerId;
    await logEvent("search", { meta: { found: visible || self } });
    await pad(started);
    if (!(visible || self) || !p) return json(errorBody("not_found"), { status: 404, headers: { "Cache-Control": "no-store" } });
    const bond = self ? null : await bondBetween(c.playerId, p.player_id);
    return {
      result: {
        ...minimalCard(p),
        bondStatus: bond?.status === "active" ? "active" : bond?.status === "pending" ? "pending" : "none",
      },
    };
  },
);
