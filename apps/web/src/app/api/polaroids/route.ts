// POST /api/polaroids — create the post after the upload (FR-WALL-004/009/012, §10.5.6 step 4).
import { POLAROID_DAILY_LIMIT, POLAROID_MAX_BYTES, PolaroidCreateRequest } from "@sd/contracts";
import { checkTextAllowed } from "@sd/haunt-core";
import { URL_RE } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { enforceLimits, per } from "@/lib/server/rate-limit";
import { verifyStoredImage } from "@/lib/server/image-check";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { logEvent } from "@/lib/server/curse";
import { profileByHandle, polaroidDtos } from "@/lib/server/people";
import { bondBetween, bondEvent, isBlockedEither, whisper } from "@/lib/server/social";

export const POST = route(
  { name: "polaroids.create", auth: "handle", body: PolaroidCreateRequest },
  async (c) => {
    const b = c.body;
    const me = c.playerId;
    const { data: prior } = await db().from("polaroids").select("id, author_id, storage_path, width, height, caption, alt, hidden_at, created_at").eq("author_id", me).eq("client_ref", b.clientRef).maybeSingle();
    if (prior) return { polaroid: (await polaroidDtos([prior as never], me))[0] };
    if (!b.path.startsWith(`${me}/`) || b.path.includes("..") || b.path.includes("/avatar-")) return fail("not_found");
    const folder = me;
    const file = b.path.slice(folder.length + 1);
    const { data: objs } = await db().storage.from("polaroids").list(folder, { search: file, limit: 5 });
    const obj = (objs ?? []).find((o) => o.name === file);
    if (!obj) return fail("not_found");
    const size = Number((obj.metadata as { size?: number } | null)?.size ?? 0);
    const mime = String((obj.metadata as { mimetype?: string } | null)?.mimetype ?? "");
    if (size < 1 || size > POLAROID_MAX_BYTES) return fail("payload_too_large");
    if (!["image/webp", "image/jpeg"].includes(mime)) return fail("unsupported_media_type");
    const caption = (b.caption ?? "").trim();
    if (URL_RE.test(caption)) return fail("caption_has_url");
    if (caption && !checkTextAllowed(caption)) return fail("invalid_request");
    if (!checkTextAllowed(b.alt)) return fail("invalid_request");
    // tags: ≤ 5, each an active bond with no block either way (FR-WALL-004)
    const tagged: string[] = [];
    for (const h of [...new Set(b.tagHandles ?? [])]) {
      const p = await profileByHandle(h.replace(/^@/, "").toLowerCase());
      if (!p) return fail("not_bonded");
      const bond = await bondBetween(me, p.player_id);
      if (bond?.status !== "active" || (await isBlockedEither(me, p.player_id))) return fail("not_bonded");
      tagged.push(p.player_id);
    }
    // the stored object itself: real WebP/JPEG, ≤ 1600 px, the claimed size, no EXIF/XMP (P-PRIV-f, §15.8)
    const verdict = await verifyStoredImage(b.path, { width: b.width, height: b.height });
    if (verdict !== "ok") return fail(verdict);
    // the daily limit counts only posts that would succeed (FR-WALL-012)
    await enforceLimits([per.day(`polaroid:p:${me}`, POLAROID_DAILY_LIMIT)]);
    const { data: row, error } = await db()
      .from("polaroids")
      .insert({ author_id: me, storage_path: b.path, width: b.width, height: b.height, bytes: size, caption: caption || null, alt: b.alt, client_ref: b.clientRef })
      .select("id, author_id, storage_path, width, height, caption, alt, hidden_at, created_at")
      .single();
    if (error || !row) return fail(error?.code === "23505" ? "invalid_request" : "internal");
    const id = (row as { id: string }).id;
    if (tagged.length) {
      await db().from("polaroid_tags").insert(tagged.map((t) => ({ polaroid_id: id, tagged_id: t })));
      for (const t of tagged) {
        const bond = await bondBetween(me, t);
        if (bond) await bondEvent(bond.id, "polaroid_tag", `${id}:${t}`, me, c.now);
        await whisper(t, "polaroid_tagged", { actor: me, ref: id, bucket: id });
      }
    }
    await logEvent("polaroid_posted", { playerId: me });
    return { polaroid: (await polaroidDtos([row as never], me))[0] };
  },
);
