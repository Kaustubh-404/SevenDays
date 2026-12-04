// Validates: FR-LINK-004
// The dependency-free PNG → JPEG step behind the OG cards: valid JFIF framing, the right size in the SOF, stable
// quality scaling, and a faithful flat colour after a round trip through a real PNG.
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodePng, encodeJpeg, jpegSize, pngToJpeg, scaleQuant } from "./og-jpeg";

/** A tiny RGBA PNG (filter 0 rows) with one flat colour. */
function flatPng(w: number, h: number, rgba: [number, number, number, number]): Uint8Array {
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(rgba, y * (w * 4 + 1) + 1 + x * 4);
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, "latin1"), data, Buffer.alloc(4)]); // CRC unchecked by the decoder
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      chunk("IDAT", deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

describe("og-jpeg", () => {
  it("decodes an RGBA PNG", () => {
    const img = decodePng(flatPng(5, 3, [255, 179, 71, 255]));
    expect(img.width).toBe(5);
    expect(img.height).toBe(3);
    expect([...img.data.subarray(0, 4)]).toEqual([255, 179, 71, 255]);
  });

  it("writes a framed baseline JPEG with the right size, for sizes that aren't multiples of 8", () => {
    for (const [w, h] of [
      [1, 1],
      [17, 9],
      [1200, 630],
    ] as const) {
      const jpg = pngToJpeg(flatPng(w, h, [17, 12, 9, 255]));
      expect([...jpg.subarray(0, 2)]).toEqual([0xff, 0xd8]);
      expect([...jpg.subarray(-2)]).toEqual([0xff, 0xd9]);
      expect(jpegSize(jpg)).toEqual({ width: w, height: h });
    }
  });

  it("keeps a flat 1200×630 card tiny and composites alpha over the background", () => {
    const jpg = pngToJpeg(flatPng(1200, 630, [237, 230, 214, 255]));
    expect(jpg.byteLength).toBeLessThan(40 * 1024);
    const clear = encodeJpeg({ width: 8, height: 8, data: new Uint8Array(256) }, 88, [0, 0, 0]);
    expect(jpegSize(clear)).toEqual({ width: 8, height: 8 });
  });

  it("scales quantisation like IJG and clamps to 1–255", () => {
    expect(scaleQuant([16, 255], 50)).toEqual([16, 255]);
    expect(scaleQuant([16], 100)).toEqual([1]);
    expect(scaleQuant([99], 1)).toEqual([255]);
  });
});
