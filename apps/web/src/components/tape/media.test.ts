// Validates: FR-TAPE-001
// The baked VHS tape the player serves (TapePlayer DEFAULT_TAPE_SOURCES, rendered by scripts/make-tape.sh): an MP4 with
// H.264 video and a WebM, each ≤ 15 s and ≤ 2.5 MB, plus a poster frame of the same size. Durations and codecs are read
// from the container headers (MP4 `mvhd`/`stsd`, WebM EBML `Info`/`Tracks`), not from file names. The in-browser half
// (muted `autoplay playsinline loop` preview with the poster) is e2e/tape.spec.ts.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_TAPE_SOURCES } from "./TapePlayer";

const PUBLIC = join(import.meta.dirname, "../../../public");
const MAX_BYTES = 2_500_000;
const MAX_SECONDS = 15;
const file = (src: string) => join(PUBLIC, src.replace(/^\//, ""));

// ---- MP4 (ISO BMFF) -------------------------------------------------------------------------------------------------
type Mp4Info = {
  brand: string;
  seconds: number;
  codecs: string[];
  video: { w: number; h: number } | null;
};

function readMp4(b: Buffer): Mp4Info {
  const out: Mp4Info = { brand: "", seconds: Number.NaN, codecs: [], video: null };
  const walk = (start: number, end: number) => {
    let i = start;
    while (i + 8 <= end) {
      let size = b.readUInt32BE(i);
      const type = b.toString("latin1", i + 4, i + 8);
      let header = 8;
      if (size === 1) {
        size = Number(b.readBigUInt64BE(i + 8));
        header = 16;
      } else if (size === 0) size = end - i;
      if (size < header) throw new Error(`bad MP4 box ${type} at ${i}`);
      const body = i + header;
      if (type === "ftyp") out.brand = b.toString("latin1", body, body + 4);
      if (["moov", "trak", "mdia", "minf", "stbl"].includes(type)) walk(body, i + size);
      if (type === "mvhd") {
        const v1 = b[body] === 1;
        const timescale = b.readUInt32BE(body + (v1 ? 20 : 12));
        const duration = v1 ? Number(b.readBigUInt64BE(body + 24)) : b.readUInt32BE(body + 16);
        out.seconds = duration / timescale;
      }
      if (type === "stsd") {
        // version/flags (4) + entry count (4), then sample entries: size (4) + format (4) + …
        const count = b.readUInt32BE(body + 4);
        let e = body + 8;
        for (let k = 0; k < count; k++) {
          const format = b.toString("latin1", e + 4, e + 8);
          out.codecs.push(format);
          // VisualSampleEntry: 6 reserved + 2 data_reference_index + 16 pre_defined/reserved, then width, height.
          if (format === "avc1" || format === "avc3")
            out.video = { w: b.readUInt16BE(e + 32), h: b.readUInt16BE(e + 34) };
          e += b.readUInt32BE(e);
        }
      }
      i += size;
    }
  };
  walk(0, b.length);
  return out;
}

// ---- WebM (Matroska / EBML) -----------------------------------------------------------------------------------------
type WebmInfo = {
  docType: string;
  seconds: number;
  codecs: string[];
  video: { w: number; h: number } | null;
};

function vint(b: Buffer, i: number, keepMarker: boolean): { value: bigint; length: number } {
  const first = b[i]!;
  let length = 1;
  let mask = 0x80;
  while (length <= 8 && !(first & mask)) {
    length++;
    mask >>= 1;
  }
  let value = BigInt(keepMarker ? first : first & (mask - 1));
  for (let k = 1; k < length; k++) value = (value << 8n) | BigInt(b[i + k]!);
  return { value, length };
}

function readWebm(b: Buffer): WebmInfo {
  const out: WebmInfo = { docType: "", seconds: Number.NaN, codecs: [], video: null };
  let scale = 1_000_000; // TimecodeScale default: 1 ms
  let duration = Number.NaN;
  const w: number[] = [];
  const h: number[] = [];
  const CONTAINERS = new Set(["1a45dfa3", "18538067", "1549a966", "1654ae6b", "ae", "e0"]);
  const walk = (start: number, end: number) => {
    let i = start;
    while (i < end) {
      const id = vint(b, i, true);
      i += id.length;
      const size = vint(b, i, false);
      i += size.length;
      const unknownSize = size.value === (1n << BigInt(7 * size.length)) - 1n;
      const stop = unknownSize ? end : Math.min(end, i + Number(size.value));
      const n = Number(size.value);
      const hex = id.value.toString(16);
      if (hex === "1f43b675") return; // the first Cluster: every header we need comes before it
      if (CONTAINERS.has(hex)) walk(i, stop);
      else if (hex === "4282") out.docType = b.toString("latin1", i, i + n);
      else if (hex === "2ad7b1") scale = b.readUIntBE(i, n);
      else if (hex === "4489") duration = n === 8 ? b.readDoubleBE(i) : b.readFloatBE(i);
      else if (hex === "86") out.codecs.push(b.toString("latin1", i, i + n));
      else if (hex === "b0") w.push(b.readUIntBE(i, n));
      else if (hex === "ba") h.push(b.readUIntBE(i, n));
      i = stop;
    }
  };
  walk(0, b.length);
  out.seconds = (duration * scale) / 1e9;
  out.video = w.length && h.length ? { w: w[0]!, h: h[0]! } : null;
  return out;
}

/** Width × height from a baseline/progressive JPEG's SOF segment. */
function jpegSize(b: Buffer): { w: number; h: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length && b[i] === 0xff) {
    const marker = b[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xc3)
      return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

describe("FR-TAPE-001 the baked tape files", () => {
  it("the player serves an MP4 first, then a WebM, with a poster frame", () => {
    expect(DEFAULT_TAPE_SOURCES.mp4).toMatch(/^\/tape\/.+\.mp4$/);
    expect(DEFAULT_TAPE_SOURCES.webm).toMatch(/^\/tape\/.+\.webm$/);
    expect(DEFAULT_TAPE_SOURCES.poster).toMatch(/^\/tape\/.+\.(jpg|jpeg|webp|png)$/);
  });

  it("MP4: H.264 video, ≤ 15 s, ≤ 2.5 MB", () => {
    const path = file(DEFAULT_TAPE_SOURCES.mp4);
    const bytes = statSync(path).size;
    const info = readMp4(readFileSync(path));
    expect(bytes, `${path} size`).toBeLessThanOrEqual(MAX_BYTES);
    expect(info.brand).toMatch(/^(isom|mp41|mp42|avc1|iso[2-9])$/);
    expect(info.codecs, "H.264 sample entry").toContain("avc1");
    expect(info.seconds).toBeGreaterThan(10); // the whole tape, not the 3 s offline loop
    expect(info.seconds).toBeLessThanOrEqual(MAX_SECONDS);
    expect(info.video).toEqual({ w: 720, h: 1280 });
  });

  it("WebM: VP8/VP9/AV1 video, ≤ 15 s, ≤ 2.5 MB", () => {
    const path = file(DEFAULT_TAPE_SOURCES.webm);
    const bytes = statSync(path).size;
    const info = readWebm(readFileSync(path));
    expect(bytes, `${path} size`).toBeLessThanOrEqual(MAX_BYTES);
    expect(info.docType).toBe("webm");
    expect(
      info.codecs.some((c) => /^V_(VP8|VP9|AV1)$/.test(c)),
      info.codecs.join(","),
    ).toBe(true);
    expect(info.seconds).toBeGreaterThan(10);
    expect(info.seconds).toBeLessThanOrEqual(MAX_SECONDS);
    expect(info.video).toEqual({ w: 720, h: 1280 });
  });

  it("both encodings carry the same tape (same length within one frame)", () => {
    const mp4 = readMp4(readFileSync(file(DEFAULT_TAPE_SOURCES.mp4))).seconds;
    const webm = readWebm(readFileSync(file(DEFAULT_TAPE_SOURCES.webm))).seconds;
    expect(Math.abs(mp4 - webm)).toBeLessThanOrEqual(0.04);
  });

  // UI overhaul (brief §7): the poster is the LCP image, so it ships at the tape's own VHS resolution (360×640, the
  // video's aspect ratio) and inside the 120 KB phone-hero budget.
  it("the poster is a real image frame at the video's aspect ratio, within the phone hero budget", () => {
    const path = file(DEFAULT_TAPE_SOURCES.poster);
    expect(statSync(path).size).toBeGreaterThan(1_000);
    expect(statSync(path).size).toBeLessThanOrEqual(120 * 1024);
    expect(jpegSize(readFileSync(path))).toEqual({ w: 360, h: 640 });
  });
});
