// POST /api/polaroids/upload-url — a short-lived signed upload URL into the private bucket (FR-WALL-002/003, §10.5.6).
import { randomUUID } from "node:crypto";
import { POLAROID_MAX_BYTES, UploadUrlRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";

const QUOTA_BYTES = 200 * 1024 * 1024; // 200 MB soft quota per player

export const POST = route(
  { name: "polaroids.upload-url", auth: "handle", body: UploadUrlRequest, limits: ({ playerId }) => [per.day(`upload:p:${playerId}`, 20)] },
  async (c) => {
    const b = c.body;
    if (b.bytes > POLAROID_MAX_BYTES) return fail("payload_too_large");
    const { data: used } = await db().from("polaroids").select("bytes").eq("author_id", c.playerId).is("deleted_at", null);
    const total = ((used ?? []) as { bytes: number }[]).reduce((s, r) => s + r.bytes, 0);
    if (total + b.bytes > QUOTA_BYTES) return fail("payload_too_large");
    const name = b.purpose === "avatar" ? `avatar-${randomUUID()}` : randomUUID();
    const path = `${c.playerId}/${name}.${b.ext}`;
    const { data, error } = await db().storage.from("polaroids").createSignedUploadUrl(path);
    if (error || !data) return fail("internal");
    return { path, signedUploadUrl: data.signedUrl, token: data.token };
  },
);
