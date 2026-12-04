// Validates: FR-WALL-002, FR-WALL-003, FR-WALL-004, FR-WALL-005, FR-WALL-006, FR-WALL-008, FR-WALL-010, FR-WALL-011 | Property: P-BOND-e, P-BOND-h
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, bondPlayers, cei, newPlayer, resetRateLimits, withHaunt, type Player } from "./helpers";

beforeAll(resetRateLimits);

// a valid 1×1 JPEG (no EXIF)
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
  "base64",
);

// the same JPEG with an APP1 "Exif" segment (a minimal little-endian TIFF header) spliced in after SOI
const EXIF_JPEG = Buffer.concat([
  JPEG.subarray(0, 2),
  Buffer.from([0xff, 0xe1, 0x00, 0x16]),
  Buffer.from("Exif\0\0", "binary"),
  Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
  JPEG.subarray(2),
]);

async function post(p: Player, caption: string, tagHandles: string[] = [], bytes: Buffer = JPEG) {
  const up = await p.call("POST", "/api/polaroids/upload-url", { ext: "jpg", bytes: bytes.length, width: 1, height: 1 });
  expect(up.status).toBe(200);
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const put = await anon.storage.from("polaroids").uploadToSignedUrl(up.body.path, up.body.token, bytes, { contentType: "image/jpeg" });
  expect(put.error).toBeNull();
  const made = await p.call("POST", "/api/polaroids", { path: up.body.path, caption, alt: caption || "a photo", tagHandles, width: 1, height: 1, clientRef: cei() });
  return { made, path: up.body.path as string };
}

describe("Memory Wall over HTTP", () => {
  it("bonds-only visibility, tags must be bonds, reactions list only for the author, delete removes the object", async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    const c = await newPlayer();
    await withHaunt(a);
    const hb = await withHaunt(b);
    const hc = await withHaunt(c);
    await bondPlayers(a, b);
    const badTag = await post(a, "chai", [hc]);
    expect(badTag.made.body.error.code).toBe("not_bonded");
    // a modified client that skips the re-encode can't store EXIF/GPS (P-PRIV-f, server check)
    const exif = await post(a, "with metadata", [], EXIF_JPEG);
    expect(exif.made.body.error.code).toBe("unsupported_media_type");
    const url = await post(a, "see www.example.com");
    expect(url.made.body.error.code).toBe("caption_has_url");
    const { made, path } = await post(a, "first chai after 3 years", [hb]);
    expect(made.status).toBe(200);
    const id = made.body.polaroid.id as string;
    // bond sees it with a signed URL; a non-bond sees nothing
    const wb = await b.call("GET", "/api/wall");
    const item = wb.body.items.find((x: { id: string }) => x.id === id);
    expect(item.imageUrl).toMatch(/token=/);
    expect((await (await fetch(item.imageUrl)).arrayBuffer()).byteLength).toBe(JPEG.length);
    const wc = await c.call("GET", "/api/wall");
    expect(wc.body.items.some((x: { id: string }) => x.id === id)).toBe(false);
    // private bucket: no public/anon read of the raw path
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect((await anon.storage.from("polaroids").download(path)).error).not.toBeNull();
    // reactions: b reacts; author sees who, b sees only own state, no totals for anyone
    const rb = await b.call("POST", "/api/reactions", { polaroidId: id, kind: "candle", on: true });
    expect(rb.body.reactions.mine).toEqual(["candle"]);
    expect(rb.body.reactions.list).toBeNull();
    const wa = await a.call("GET", "/api/wall");
    const mine = wa.body.items.find((x: { id: string }) => x.id === id);
    expect(mine.reactions.list.find((l: { kind: string }) => l.kind === "candle").handles).toEqual([hb]);
    // tagged person was whispered
    const wh = await b.call("GET", "/api/whispers");
    expect(wh.body.items.some((x: { kind: string }) => x.kind === "polaroid_tagged")).toBe(true);
    // delete removes the row and the object
    expect((await a.call("DELETE", `/api/polaroids/${id}`)).status).toBe(200);
    const { data: objs } = await admin().storage.from("polaroids").list(a.id);
    expect((objs ?? []).some((o) => path.endsWith(o.name))).toBe(false);
  });

  it("three distinct reports auto-hide a Polaroid for everyone; the reporter stops seeing it at once (FR-WALL-011)", async () => {
    const author = await newPlayer();
    await withHaunt(author);
    const viewers = [await newPlayer(), await newPlayer(), await newPlayer()];
    for (const v of viewers) {
      await withHaunt(v);
      await bondPlayers(author, v);
    }
    const { made } = await post(author, "the bench where we planned everything");
    const id = made.body.polaroid.id as string;
    await viewers[0]!.call("POST", "/api/reports", { targetType: "polaroid", targetId: id, reason: "other" });
    expect((await viewers[0]!.call("GET", "/api/wall")).body.items.some((x: { id: string }) => x.id === id)).toBe(false);
    expect((await viewers[1]!.call("GET", "/api/wall")).body.items.some((x: { id: string }) => x.id === id)).toBe(true);
    await viewers[1]!.call("POST", "/api/reports", { targetType: "polaroid", targetId: id, reason: "other" });
    await viewers[2]!.call("POST", "/api/reports", { targetType: "polaroid", targetId: id, reason: "inappropriate_photo" });
    const { data } = await admin().from("polaroids").select("hidden_at, report_count").eq("id", id).single();
    expect(data!.hidden_at).not.toBeNull();
    expect(data!.report_count).toBe(3);
    // the author still sees their own hidden post
    expect((await author.call("GET", "/api/wall")).body.items.find((x: { id: string }) => x.id === id).hidden).toBe(true);
  });
});
