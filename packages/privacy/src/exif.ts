// Byte-level image checks for P-PRIV-f (FR-WALL-001/002, FR-PROF-004). The browser pipeline (canvas re-encode
// to WebP/JPEG, ≤ 1600 px) lives in apps/web; tests use these helpers to assert its output carries no EXIF
// (no GPS, no device tags) and to read dimensions without decoding pixels. Pure, no DOM.
//
// When a file can't be parsed structurally, `hasExif` falls back to a raw signature search, so a corrupted file
// is never reported as clean just because the parser gave up.

export type ImageFormat = "jpeg" | "webp" | "png";

export interface ImageInfo {
  readonly format: ImageFormat;
  readonly width: number;
  readonly height: number;
}

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"
const XMP_NS = "http://ns.adobe.com/xap/1.0/";

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let s = "";
  for (let i = start; i < start + length && i < bytes.length; i++)
    s += String.fromCharCode(bytes[i] ?? 0);
  return s;
}

function startsWith(bytes: Uint8Array, at: number, sig: readonly number[]): boolean {
  if (at < 0 || at + sig.length > bytes.length) return false;
  return sig.every((b, i) => bytes[at + i] === b);
}

function indexOfBytes(bytes: Uint8Array, sig: readonly number[], from = 0): number {
  outer: for (let i = from; i + sig.length <= bytes.length; i++) {
    for (let j = 0; j < sig.length; j++) if (bytes[i + j] !== sig[j]) continue outer;
    return i;
  }
  return -1;
}

const u16be = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u32be = (b: Uint8Array, i: number) =>
  (((b[i] ?? 0) << 24) >>> 0) + (u16be(b, i + 1) << 8) + (b[i + 3] ?? 0);
const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, i: number) => u16le(b, i) | ((b[i + 2] ?? 0) << 16);
const u32le = (b: Uint8Array, i: number) => (u24le(b, i) | ((b[i + 3] ?? 0) << 24)) >>> 0;

export function detectFormat(bytes: Uint8Array): ImageFormat | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpeg";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "webp";
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  return null;
}

interface Scan {
  exif: boolean;
  xmp: boolean;
  width: number | null;
  height: number | null;
  /** False if the structure was malformed before the scan finished. */
  complete: boolean;
}

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function scanJpeg(b: Uint8Array): Scan {
  const r: Scan = { exif: false, xmp: false, width: null, height: null, complete: false };
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) return r; // malformed
    const marker = b[i + 1] ?? 0;
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xd9) {
      r.complete = true;
      return r;
    }
    if (i + 3 >= b.length) return r;
    const len = u16be(b, i + 2);
    if (len < 2 || i + 2 + len > b.length) return r;
    const seg = i + 4;
    if (marker === 0xe1) {
      if (startsWith(b, seg, EXIF_HEADER)) r.exif = true;
      if (ascii(b, seg, XMP_NS.length) === XMP_NS) r.xmp = true;
    }
    if (SOF.has(marker) && len >= 7) {
      r.height = u16be(b, seg + 1);
      r.width = u16be(b, seg + 3);
    }
    if (marker === 0xda) {
      // Entropy-coded data follows; metadata segments come before the first scan.
      r.complete = true;
      return r;
    }
    i += 2 + len;
  }
  return r;
}

function scanWebp(b: Uint8Array): Scan {
  const r: Scan = { exif: false, xmp: false, width: null, height: null, complete: false };
  const end = Math.min(b.length, 8 + u32le(b, 4));
  let i = 12;
  while (i + 8 <= end) {
    const fourcc = ascii(b, i, 4);
    const size = u32le(b, i + 4);
    const data = i + 8;
    if (data + size > b.length) return r; // truncated
    if (fourcc === "EXIF") r.exif = true;
    if (fourcc === "XMP ") r.xmp = true;
    if (fourcc === "VP8X" && size >= 10) {
      r.width = u24le(b, data + 4) + 1;
      r.height = u24le(b, data + 7) + 1;
    } else if (fourcc === "VP8 " && size >= 10 && r.width === null) {
      if (startsWith(b, data + 3, [0x9d, 0x01, 0x2a])) {
        r.width = u16le(b, data + 6) & 0x3fff;
        r.height = u16le(b, data + 8) & 0x3fff;
      }
    } else if (fourcc === "VP8L" && size >= 5 && r.width === null) {
      if (b[data] === 0x2f) {
        const b1 = b[data + 1] ?? 0;
        const b2 = b[data + 2] ?? 0;
        const b3 = b[data + 3] ?? 0;
        const b4 = b[data + 4] ?? 0;
        r.width = (b1 | ((b2 & 0x3f) << 8)) + 1;
        r.height = ((b2 >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10)) + 1;
      }
    }
    i = data + size + (size % 2);
  }
  r.complete = i === end || i === end + 1;
  return r;
}

function scanPng(b: Uint8Array): Scan {
  const r: Scan = { exif: false, xmp: false, width: null, height: null, complete: false };
  let i = 8;
  while (i + 12 <= b.length) {
    const len = u32be(b, i);
    const type = ascii(b, i + 4, 4);
    const data = i + 8;
    if (data + len + 4 > b.length) return r;
    if (type === "IHDR" && len >= 8) {
      r.width = u32be(b, data);
      r.height = u32be(b, data + 4);
    }
    if (type === "eXIf") r.exif = true;
    if (type === "iTXt" && ascii(b, data, 17) === "XML:com.adobe.xmp") r.xmp = true;
    if (type === "IEND") {
      r.complete = true;
      return r;
    }
    i = data + len + 4;
  }
  return r;
}

function scan(bytes: Uint8Array): Scan | null {
  switch (detectFormat(bytes)) {
    case "jpeg":
      return scanJpeg(bytes);
    case "webp":
      return scanWebp(bytes);
    case "png":
      return scanPng(bytes);
    default:
      return null;
  }
}

/**
 * True if the image carries an EXIF block: JPEG APP1 "Exif\0\0", WebP "EXIF" chunk, PNG "eXIf" chunk. For an
 * unknown or malformed file, true if an EXIF signature appears anywhere (conservative).
 */
export function hasExif(bytes: Uint8Array): boolean {
  const s = scan(bytes);
  if (s?.exif) return true;
  // An "Exif\0\0" payload anywhere (e.g. an APP1 after the first scan) counts too; 6 bytes rarely occur by chance.
  if (indexOfBytes(bytes, EXIF_HEADER) >= 0) return true;
  if (s?.complete) return false;
  return indexOfBytes(bytes, [0x45, 0x58, 0x49, 0x46]) >= 0; // "EXIF" chunk id in a damaged RIFF
}

/** True if the image carries an XMP packet (which can also hold GPS). Conservative on malformed files. */
export function hasXmp(bytes: Uint8Array): boolean {
  const s = scan(bytes);
  if (s?.xmp) return true;
  if (s?.complete) return false;
  return (
    indexOfBytes(
      bytes,
      Array.from(XMP_NS, (c) => c.charCodeAt(0)),
    ) >= 0
  );
}

/** EXIF or XMP present: what P-PRIV-f forbids in a processed upload. */
export function hasMetadata(bytes: Uint8Array): boolean {
  return hasExif(bytes) || hasXmp(bytes);
}

/** Format and pixel size from the header (JPEG SOFn, WebP VP8/VP8L/VP8X, PNG IHDR), or null. */
export function imageDimensions(bytes: Uint8Array): ImageInfo | null {
  const format = detectFormat(bytes);
  const s = scan(bytes);
  if (!format || !s || s.width === null || s.height === null || s.width <= 0 || s.height <= 0)
    return null;
  return { format, width: s.width, height: s.height };
}
