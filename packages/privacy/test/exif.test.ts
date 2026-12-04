// Validates: FR-WALL-001, FR-WALL-002, FR-PROF-004, P-PRIV-f
// Byte-level EXIF / XMP detection and dimensions on crafted JPEG, WebP and PNG files (§18.4 image fixtures:
// EXIF GPS, corrupted, 1×1).
import { describe, expect, it } from "vitest";
import { detectFormat, hasExif, hasMetadata, hasXmp, imageDimensions } from "../src/exif";

const bytes = (...parts: (number[] | string | Uint8Array)[]) => {
  const out: number[] = [];
  for (const p of parts) {
    if (typeof p === "string") for (const ch of p) out.push(ch.charCodeAt(0));
    else out.push(...p);
  }
  return Uint8Array.from(out);
};
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const le16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];

// ── JPEG ──
const seg = (marker: number, payload: number[] | Uint8Array) =>
  bytes([0xff, marker], be16(payload.length + 2), payload);
const app0 = seg(0xe0, bytes("JFIF\0", [1, 1, 0, 0, 1, 0, 1, 0, 0]));
const exifApp1 = seg(0xe1, bytes("Exif\0\0", "MM", [0, 0x2a, 0, 0, 0, 8], "GPS")); // TIFF header + junk
const xmpApp1 = seg(0xe1, bytes("http://ns.adobe.com/xap/1.0/\0", "<x:xmpmeta/>"));
const sof0 = (w: number, h: number) => seg(0xc0, bytes([8], be16(h), be16(w), [1, 1, 0x11, 0]));
const sos = seg(0xda, bytes([1, 1, 0, 0, 0x3f, 0]));
const jpeg = (...segments: Uint8Array[]) =>
  bytes([0xff, 0xd8], ...segments, sos, [0x12, 0x34, 0x56], [0xff, 0xd9]);

// ── WebP ──
const chunk = (id: string, data: Uint8Array) =>
  bytes(id, le32(data.length), data, data.length % 2 ? [0] : []);
const riff = (...chunks: Uint8Array[]) => {
  const body = bytes("WEBP", ...chunks);
  return bytes("RIFF", le32(body.length), body);
};
const vp8 = (w: number, h: number) =>
  chunk("VP8 ", bytes([0x10, 0x02, 0x00], [0x9d, 0x01, 0x2a], le16(w), le16(h), [0, 0]));
const vp8l = (w: number, h: number) => {
  const bits = (w - 1) | ((h - 1) << 14);
  return chunk("VP8L", bytes([0x2f], le32(bits), [0, 0, 0]));
};
const vp8x = (w: number, h: number, flags: number) =>
  chunk("VP8X", bytes([flags, 0, 0, 0], le24(w - 1), le24(h - 1)));

// ── PNG ──
const pngChunk = (type: string, data: Uint8Array) =>
  bytes(be32(data.length), type, data, [0, 0, 0, 0]);
const png = (...chunks: Uint8Array[]) =>
  bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    ...chunks,
    pngChunk("IEND", new Uint8Array()),
  );
const ihdr = (w: number, h: number) => pngChunk("IHDR", bytes(be32(w), be32(h), [8, 6, 0, 0, 0]));

describe("JPEG", () => {
  it("detects an APP1 Exif block (camera photo with GPS) and reads SOF dimensions", () => {
    const withExif = jpeg(app0, exifApp1, sof0(4032, 3024));
    expect(detectFormat(withExif)).toBe("jpeg");
    expect(hasExif(withExif)).toBe(true);
    expect(imageDimensions(withExif)).toEqual({ format: "jpeg", width: 4032, height: 3024 });
  });

  it("reports a re-encoded JPEG (no APP1) as clean", () => {
    const clean = jpeg(app0, sof0(1600, 1200));
    expect(hasExif(clean)).toBe(false);
    expect(hasXmp(clean)).toBe(false);
    expect(hasMetadata(clean)).toBe(false);
    expect(imageDimensions(clean)).toEqual({ format: "jpeg", width: 1600, height: 1200 });
    expect(imageDimensions(jpeg(app0, sof0(1, 1)))).toEqual({
      format: "jpeg",
      width: 1,
      height: 1,
    });
  });

  it("detects XMP packets", () => {
    const x = jpeg(app0, xmpApp1, sof0(10, 10));
    expect(hasExif(x)).toBe(false);
    expect(hasXmp(x)).toBe(true);
    expect(hasMetadata(x)).toBe(true);
  });

  it("is conservative on truncated or corrupted files", () => {
    const full = jpeg(app0, exifApp1, sof0(10, 10));
    expect(hasExif(full.slice(0, app0.length + 12))).toBe(true); // cut inside the Exif segment
    const cleanCut = jpeg(app0, sof0(10, 10)).slice(0, 9);
    expect(hasExif(cleanCut)).toBe(false);
    expect(imageDimensions(cleanCut)).toBeNull();
    expect(hasExif(bytes([0xff, 0xd8, 0xff, 0x00, 0x00], "Exif\0\0"))).toBe(true);
  });
});

describe("WebP", () => {
  it("lossy VP8: dimensions, no EXIF", () => {
    const w = riff(vp8(1600, 900));
    expect(detectFormat(w)).toBe("webp");
    expect(hasExif(w)).toBe(false);
    expect(imageDimensions(w)).toEqual({ format: "webp", width: 1600, height: 900 });
  });

  it("lossless VP8L dimensions", () => {
    expect(imageDimensions(riff(vp8l(512, 512)))).toEqual({
      format: "webp",
      width: 512,
      height: 512,
    });
    expect(imageDimensions(riff(vp8l(1, 1)))).toEqual({ format: "webp", width: 1, height: 1 });
  });

  it("extended VP8X with EXIF and XMP chunks", () => {
    const w = riff(
      vp8x(1200, 1600, 0x0c),
      vp8(1200, 1600),
      chunk("EXIF", bytes("MM", [0, 0x2a])),
      chunk("XMP ", bytes("<x/>")),
    );
    expect(hasExif(w)).toBe(true);
    expect(hasXmp(w)).toBe(true);
    expect(imageDimensions(w)).toEqual({ format: "webp", width: 1200, height: 1600 });
    const clean = riff(vp8x(1200, 1600, 0), vp8(1200, 1600));
    expect(hasMetadata(clean)).toBe(false);
  });

  it("a damaged RIFF with an EXIF chunk id still counts as EXIF", () => {
    const w = riff(vp8(10, 10), chunk("EXIF", bytes("MM", [0, 0x2a, 0, 0])));
    expect(hasExif(w.slice(0, w.length - 3))).toBe(true);
  });
});

describe("PNG and unknown input", () => {
  it("PNG IHDR dimensions and eXIf", () => {
    const p = png(ihdr(640, 480));
    expect(detectFormat(p)).toBe("png");
    expect(hasExif(p)).toBe(false);
    expect(imageDimensions(p)).toEqual({ format: "png", width: 640, height: 480 });
    expect(hasExif(png(ihdr(1, 1), pngChunk("eXIf", bytes("MM", [0, 0x2a]))))).toBe(true);
  });

  it("unknown bytes: no format, no dimensions, EXIF only if a signature is present", () => {
    expect(detectFormat(bytes("GIF89a"))).toBeNull();
    expect(imageDimensions(bytes("GIF89a"))).toBeNull();
    expect(hasExif(new Uint8Array())).toBe(false);
    expect(hasExif(bytes("garbage"))).toBe(false);
    expect(hasExif(bytes("junk Exif\0\0 junk"))).toBe(true);
  });
});
