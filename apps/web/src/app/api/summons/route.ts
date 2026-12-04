// POST /api/summons — create a plan with 2–4 future options and 1–5 bonded invitees (FR-SUMMON-001/002, §10.5.7).
// GET /api/summons?status= — your summons.
import { SUMMON_DEFAULT_DURATION, SUMMON_MIN_LEAD_MS, SummonCreateRequest, SummonListQuery } from "@sd/contracts";
import { checkTextAllowed } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail, pgErrorCode } from "@/lib/server/errors";
import { mintLink } from "@/lib/server/tokens";
import { logEvent } from "@/lib/server/curse";
import { profileByHandle } from "@/lib/server/people";
import { bondBetween, isBlockedEither, whisper } from "@/lib/server/social";
import { loadSummons, oneSummon, summonDtos } from "@/lib/server/summons";

export const POST = route(
  { name: "summons.create", auth: "handle", body: SummonCreateRequest, limits: ({ playerId }) => [per.day(`summon:p:${playerId}`, 10)] },
  async (c) => {
    const b = c.body;
    const me = c.playerId;
    const { data: prior } = await db().from("summons").select("id").eq("creator_id", me).eq("client_ref", b.clientRef).maybeSingle();
    if (prior) return { summon: await oneSummon((prior as { id: string }).id, me, c.now) };
    if (!checkTextAllowed(b.title)) return fail("invalid_request");
    const invitees: string[] = [];
    for (const h of [...new Set(b.inviteeHandles.map((x) => x.replace(/^@/, "").toLowerCase()))]) {
      const p = await profileByHandle(h);
      if (!p || p.player_id === me) return fail("not_bonded");
      const bond = await bondBetween(me, p.player_id);
      if (bond?.status !== "active" || (await isBlockedEither(me, p.player_id))) return fail("not_bonded");
      invitees.push(p.player_id);
    }
    if (invitees.length < 1 || invitees.length > 5) return fail("invalid_request");
    const options = b.options.map((o) => ({ startsAt: new Date(o.startsAt), durationMin: o.durationMin ?? SUMMON_DEFAULT_DURATION[b.kind] }));
    if (options.some((o) => o.startsAt.getTime() < c.now.getTime() + SUMMON_MIN_LEAD_MS)) return fail("option_past");
    const link = await mintLink("s", me, b.clientRef);
    const { data: id, error } = await db().rpc("create_summon", {
      p_creator: me,
      p_tz: b.tz,
      p_kind: b.kind,
      p_title: b.title.trim(),
      p_token_hash: link.hash,
      p_client_ref: b.clientRef,
      p_members: invitees,
      p_options: options.map((o) => ({ startsAt: o.startsAt.toISOString(), durationMin: o.durationMin })),
    });
    if (error) return fail(pgErrorCode(error) ?? "internal");
    for (const p of invitees) await whisper(p, "summon_new", { actor: me, ref: id as string, bucket: "new" });
    await logEvent("summon_created", { playerId: me });
    return { summon: await oneSummon(id as string, me, c.now) };
  },
);

export const GET = route(
  { name: "summons.list", auth: "handle", query: SummonListQuery, limits: ({ playerId }) => [per.hour(`summons:p:${playerId}`, 240)] },
  async (c) => {
    const { data } = await db().from("summon_members").select("summon_id").eq("player_id", c.playerId);
    const ids = ((data ?? []) as { summon_id: string }[]).map((r) => r.summon_id);
    let items = await summonDtos(await loadSummons(ids), c.playerId, c.now);
    const st = c.query.status;
    const confirmedStart = (s: (typeof items)[number]) => s.options.find((o) => o.id === s.confirmedOptionId)?.startsAt;
    if (st === "open") items = items.filter((s) => s.status === "open");
    else if (st === "confirmed") items = items.filter((s) => s.status === "confirmed" && (confirmedStart(s) ?? "") > c.now.toISOString());
    else if (st === "past")
      items = items.filter((s) => s.status === "cancelled" || s.status === "expired" || (s.status === "confirmed" && (confirmedStart(s) ?? "") <= c.now.toISOString()));
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { items };
  },
);
