// Image fixtures for the Wall/Haunt specs: a real JPEG drawn in the browser, optionally with an EXIF APP1 segment that
// carries GPS (a made-up position), and an API helper that posts a Polaroid through the signed-upload flow.
import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { cei, SUPABASE_URL, type Player } from "./fixtures";

/** A JPEG (w×h) drawn on a canvas in `page`; with `gps` an Exif segment {Make, GPSInfo} is spliced in after SOI. */
export async function makeJpeg(page: Page, w = 1200, h = 900, gps = true): Promise<Buffer> {
  const b64: string = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#ffb347");
      grad.addColorStop(1, "#5ac8fa");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#0b0a0f";
      g.font = `bold ${Math.max(16, Math.round(h / 9))}px sans-serif`;
      g.fillText("first chai", Math.round(w / 15), Math.round(h / 4));
      return c.toDataURL("image/jpeg", 0.9).split(",")[1]!;
    },
    [w, h] as const,
  );
  const jpg = Buffer.from(b64, "base64");
  return gps ? withGpsExif(jpg) : jpg;
}

/** Splice a big-endian TIFF Exif block with GPS (lat 12°34'56.78" N, lon 76°54'32.10" E — arbitrary test values). */
export function withGpsExif(jpg: Buffer): Buffer {
  const t = Buffer.alloc(146);
  t.write("MM", 0, "latin1");
  t.writeUInt16BE(42, 2);
  t.writeUInt32BE(8, 4);
  let o = 8;
  t.writeUInt16BE(2, o);
  o += 2;
  t.writeUInt16BE(0x010f, o); // Make
  t.writeUInt16BE(2, o + 2);
  t.writeUInt32BE(6, o + 4);
  t.writeUInt32BE(38, o + 8);
  o += 12;
  t.writeUInt16BE(0x8825, o); // GPSInfo IFD pointer
  t.writeUInt16BE(4, o + 2);
  t.writeUInt32BE(1, o + 4);
  t.writeUInt32BE(44, o + 8);
  o += 12;
  t.writeUInt32BE(0, o);
  t.write("TestC\0", 38, "latin1");
  o = 44;
  t.writeUInt16BE(4, o);
  o += 2;
  const entry = (tag: number, type: number, count: number, value: (at: number) => void) => {
    t.writeUInt16BE(tag, o);
    t.writeUInt16BE(type, o + 2);
    t.writeUInt32BE(count, o + 4);
    value(o + 8);
    o += 12;
  };
  entry(1, 2, 2, (at) => t.write("N\0", at, "latin1"));
  entry(2, 5, 3, (at) => t.writeUInt32BE(98, at));
  entry(3, 2, 2, (at) => t.write("E\0", at, "latin1"));
  entry(4, 5, 3, (at) => t.writeUInt32BE(122, at));
  t.writeUInt32BE(0, o);
  const rat = (off: number, vals: [number, number][]) =>
    vals.forEach(([n, d], i) => {
      t.writeUInt32BE(n, off + i * 8);
      t.writeUInt32BE(d, off + i * 8 + 4);
    });
  rat(98, [
    [12, 1],
    [34, 1],
    [5678, 100],
  ]);
  rat(122, [
    [76, 1],
    [54, 1],
    [3210, 100],
  ]);
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), t]);
  const seg = Buffer.alloc(4);
  seg.writeUInt16BE(0xffe1, 0);
  seg.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpg.subarray(0, 2), seg, payload, jpg.subarray(2)]);
}

/** True when a JPEG still has an APP1 "Exif" segment. */
export function hasExif(bytes: Uint8Array): boolean {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    // not a JPEG (e.g. WebP after re-encode): look for an EXIF chunk
    return (
      Buffer.from(bytes).includes(Buffer.from("EXIF")) ||
      Buffer.from(bytes).includes(Buffer.from("Exif\0\0"))
    );
  }
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1]!;
    if (marker === 0xda || marker === 0xd9) break; // start of scan / end
    const len = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (
      marker === 0xe1 &&
      Buffer.from(bytes.subarray(i + 4, i + 10)).toString("latin1") === "Exif\0\0"
    )
      return true;
    i += 2 + len;
  }
  return false;
}

/** Post a Polaroid as `author` via upload-url → signed upload → POST /api/polaroids. Returns the Polaroid id. */
export async function postPolaroid(
  author: Player,
  jpg: Buffer,
  caption: string,
  tags: string[] = [],
  size = { width: 1200, height: 900 },
): Promise<string> {
  const u = await author.call("POST", "/api/polaroids/upload-url", {
    ext: "jpg",
    bytes: jpg.length,
    ...size,
  });
  if (u.status !== 200) throw new Error(`upload-url ${u.status} ${JSON.stringify(u.body)}`);
  const sb = createClient(SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await sb.storage
    .from("polaroids")
    .uploadToSignedUrl(u.body.path, u.body.token, jpg, { contentType: "image/jpeg" });
  if (error) throw error;
  const c = await author.call("POST", "/api/polaroids", {
    path: u.body.path,
    caption,
    alt: caption || "A test photo",
    tagHandles: tags,
    ...size,
    clientRef: cei(),
  });
  if (c.status !== 200) throw new Error(`create polaroid ${c.status} ${JSON.stringify(c.body)}`);
  return c.body.polaroid.id as string;
}
