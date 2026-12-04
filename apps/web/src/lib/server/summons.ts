import "server-only";
import type { CostumeId, SummonDto } from "@sd/contracts";
import { db } from "./supabase";
import { mintLink } from "./tokens";
import { bondBetween, bondEvent, whisper } from "./social";
import { logEvent } from "./curse";
import { profilesByIds } from "./people";

type SummonRow = {
  id: string; creator_id: string; creator_tz: string; kind: SummonDto["kind"]; title: string; status: SummonDto["status"];
  confirmed_option_id: string | null; rise_count: number; next_rise_at: string; client_ref: string | null; created_at: string;
};

export async function loadSummons(ids: string[]) {
  if (ids.length === 0) return [];
  const [{ data: s }, { data: m }, { data: o }] = await Promise.all([
    db().from("summons").select("*").in("id", ids),
    db().from("summon_members").select("summon_id, player_id, is_creator").in("summon_id", ids),
    db().from("summon_options").select("id, summon_id, starts_at, duration_min").in("summon_id", ids).order("starts_at"),
  ]);
  const opts = (o ?? []) as { id: string; summon_id: string; starts_at: string; duration_min: number }[];
  const { data: v } = opts.length
    ? await db().from("summon_votes").select("option_id, voter_id, value").in("option_id", opts.map((x) => x.id))
    : { data: [] };
  return ((s ?? []) as SummonRow[]).map((row) => ({
    row,
    members: ((m ?? []) as { summon_id: string; player_id: string; is_creator: boolean }[]).filter((x) => x.summon_id === row.id),
    options: opts.filter((x) => x.summon_id === row.id),
    votes: ((v ?? []) as { option_id: string; voter_id: string; value: "yes" | "maybe" | "no" }[]),
  }));
}

export async function summonDtos(items: Awaited<ReturnType<typeof loadSummons>>, viewer: string, now: Date): Promise<SummonDto[]> {
  const profiles = await profilesByIds(items.flatMap((i) => i.members.map((m) => m.player_id)));
  const out: SummonDto[] = [];
  for (const { row, members, options, votes } of items) {
    const memberIds = members.map((m) => m.player_id);
    const url = row.client_ref ? (await mintLink("s", row.creator_id, row.client_ref)).url : null;
    out.push({
      id: row.id,
      kind: row.kind,
      title: row.title,
      status: row.status,
      creatorTz: row.creator_tz,
      isCreator: row.creator_id === viewer,
      members: members.map((m) => {
        const p = profiles.get(m.player_id);
        return {
          handle: p?.handle ?? "someone",
          displayName: p?.display_name ?? "Someone",
          costumeId: (p?.costume_id ?? "bedsheet_ghost") as CostumeId,
          isCreator: m.is_creator,
          isYou: m.player_id === viewer,
        };
      }),
      options: options.map((o) => {
        const ov = votes.filter((v) => v.option_id === o.id && memberIds.includes(v.voter_id));
        return {
          id: o.id,
          startsAt: new Date(o.starts_at).toISOString(),
          durationMin: o.duration_min,
          votes: ov.map((v) => ({ handle: profiles.get(v.voter_id)?.handle ?? "someone", value: v.value })),
          allYes: memberIds.length > 0 && memberIds.every((id) => ov.some((v) => v.voter_id === id && v.value === "yes")),
          past: new Date(o.starts_at) <= now,
        };
      }),
      riseCount: row.rise_count,
      nextRiseAt: new Date(row.next_rise_at).toISOString(),
      confirmedOptionId: row.confirmed_option_id,
      createdAt: new Date(row.created_at).toISOString(),
      url,
      allOptionsPast: options.length > 0 && options.every((o) => new Date(o.starts_at) <= now),
    });
  }
  return out;
}

export async function oneSummon(id: string, viewer: string, now: Date): Promise<SummonDto | null> {
  const items = await loadSummons([id]);
  const item = items[0];
  if (!item || !item.members.some((m) => m.player_id === viewer)) return null;
  return (await summonDtos([item], viewer, now))[0] ?? null;
}

/** Confirmation effects (FR-SUMMON-006): whispers to all members, +40 on every active bond among members. */
export async function onConfirmed(summonId: string, actor: string, now: Date) {
  const [item] = await loadSummons([summonId]);
  if (!item) return;
  const ids = item.members.map((m) => m.player_id);
  for (const id of ids) await whisper(id, "summon_confirmed", { actor, ref: summonId, bucket: summonId });
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const b = await bondBetween(ids[i]!, ids[j]!);
      if (b?.status === "active") await bondEvent(b.id, "summon_confirmed", summonId, actor, now);
    }
  }
  await logEvent("summon_confirmed", { playerId: actor });
}
