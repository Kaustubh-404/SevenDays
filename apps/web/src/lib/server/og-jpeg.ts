// A dependency-free PNG → baseline JPEG converter for the OG cards (ui-brief §6 "OG images": 1200×630 JPEG ≤ 200 KB).
// next/og renders PNG only; WhatsApp previews are happier with small JPEGs. Pure TypeScript plus node:zlib (to inflate
// the PNG): decode the 8-bit RGB/RGBA PNG resvg writes, then encode a JFIF baseline JPEG (YCbCr 4:4:4, the standard
// Annex K quantisation and Huffman tables, IJG quality scaling). Used by lib/server/og.tsx at request time and by
// scripts/make-static-assets.tsx for the static fallbacks. No imports beyond node:zlib, so the script can load it.
import { inflateSync } from "node:zlib";

export interface Rgba {
  width: number;
  height: number;
  /** width × height × 4 bytes, row-major. */
  data: Uint8Array;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Decode an 8-bit, non-interlaced greyscale/RGB/RGBA PNG. Throws on anything else. */
export function decodePng(buf: Uint8Array): Rgba {
  if (buf.length < 33 || PNG_SIG.some((b, i) => buf[i] !== b)) throw new Error("not a PNG");
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let o = 8;
  let w = 0;
  let h = 0;
  let depth = 0;
  let ct = 0;
  let interlace = 0;
  const idat: Uint8Array[] = [];
  while (o + 8 <= buf.length) {
    const len = dv.getUint32(o);
    const type = String.fromCharCode(buf[o + 4]!, buf[o + 5]!, buf[o + 6]!, buf[o + 7]!);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === "IHDR") {
      w = dv.getUint32(o + 8);
      h = dv.getUint32(o + 12);
      depth = data[8]!;
      ct = data[9]!;
      interlace = data[12]!;
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    o += 12 + len;
  }
  const ch = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[ct];
  if (depth !== 8 || interlace !== 0 || !ch || !w || !h) throw new Error("unsupported PNG");
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[dst + x - ch]! : 0;
      const b = y ? px[dst - stride + x]! : 0;
      const c = y && x >= ch ? px[dst - stride + x - ch]! : 0;
      let v = raw[src + x]!;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[dst + x] = v & 0xff;
    }
  }
  const out = new Uint8Array(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += ch) {
    const g = px[j]!;
    out[i * 4] = g;
    out[i * 4 + 1] = ch >= 3 ? px[j + 1]! : g;
    out[i * 4 + 2] = ch >= 3 ? px[j + 2]! : g;
    out[i * 4 + 3] = ch === 4 ? px[j + 3]! : ch === 2 ? px[j + 1]! : 255;
  }
  return { width: w, height: h, data: out };
}

// ---- JPEG tables (ITU-T T.81 Annex K) --------------------------------------------------------------------------------
const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35,
  42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62,
  63,
];
const Q_LUMA = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87,
  80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92,
  95, 98, 112, 100, 103, 99,
];
const Q_CHROMA = [
  17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99,
  99, 99, ...Array<number>(32).fill(99),
];
const DC_LUMA_BITS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const DC_CHROMA_BITS = [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const DC_VALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const AC_LUMA_BITS = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
const AC_LUMA_VALS = [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32,
  0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16,
  0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45,
  0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94,
  0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
  0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8,
  0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
];
const AC_CHROMA_BITS = [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77];
const AC_CHROMA_VALS = [
  0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32, 0x81,
  0x08, 0x14, 0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34,
  0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44,
  0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68,
  0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92,
  0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4,
  0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6,
  0xd7, 0xd8, 0xd9, 0xda, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
];

type Huff = { code: Uint16Array; len: Uint8Array };
function huffTable(bits: number[], vals: number[]): Huff {
  const code = new Uint16Array(256);
  const len = new Uint8Array(256);
  let c = 0;
  let k = 0;
  for (let l = 1; l <= 16; l++) {
    for (let i = 0; i < bits[l - 1]!; i++) {
      const v = vals[k++]!;
      code[v] = c++;
      len[v] = l;
    }
    c <<= 1;
  }
  return { code, len };
}
const H_DC_L = huffTable(DC_LUMA_BITS, DC_VALS);
const H_DC_C = huffTable(DC_CHROMA_BITS, DC_VALS);
const H_AC_L = huffTable(AC_LUMA_BITS, AC_LUMA_VALS);
const H_AC_C = huffTable(AC_CHROMA_BITS, AC_CHROMA_VALS);

/** IJG quality scaling of a base table (natural order). */
export function scaleQuant(base: readonly number[], quality: number): number[] {
  const q = Math.min(100, Math.max(1, Math.round(quality)));
  const s = q < 50 ? 5000 / q : 200 - q * 2;
  return base.map((b) => Math.min(255, Math.max(1, Math.floor((b * s + 50) / 100))));
}

// cos((2x + 1) u π / 16) and C(u)
const COS = new Float64Array(64);
for (let x = 0; x < 8; x++) for (let u = 0; u < 8; u++) COS[x * 8 + u] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
const CU = (u: number) => (u === 0 ? Math.SQRT1_2 : 1);

/** Forward DCT + quantisation of one 8×8 block (level-shifted samples), result in zigzag order. */
function fdctQuant(block: Float64Array, q: readonly number[], out: Int32Array) {
  const tmp = new Float64Array(64);
  // rows: tmp[y][u]
  for (let y = 0; y < 8; y++)
    for (let u = 0; u < 8; u++) {
      let s = 0;
      for (let x = 0; x < 8; x++) s += block[y * 8 + x]! * COS[x * 8 + u]!;
      tmp[y * 8 + u] = s;
    }
  // columns: F[v][u]
  for (let v = 0; v < 8; v++)
    for (let u = 0; u < 8; u++) {
      let s = 0;
      for (let y = 0; y < 8; y++) s += tmp[y * 8 + u]! * COS[y * 8 + v]!;
      const f = 0.25 * CU(u) * CU(v) * s;
      const nat = v * 8 + u;
      out[ZIG_POS[nat]!] = Math.round(f / q[nat]!);
    }
}
const ZIG_POS = (() => {
  const p = new Int32Array(64);
  ZIGZAG.forEach((nat, z) => (p[nat] = z));
  return p;
})();

class Bits {
  bytes: number[] = [];
  private acc = 0;
  private n = 0;
  put(code: number, len: number) {
    for (let i = len - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((code >> i) & 1);
      if (++this.n === 8) {
        this.bytes.push(this.acc);
        if (this.acc === 0xff) this.bytes.push(0);
        this.acc = 0;
        this.n = 0;
      }
    }
  }
  flush() {
    while (this.n !== 0) this.put(1, 1);
  }
}

const category = (v: number) => {
  let a = Math.abs(v);
  let n = 0;
  while (a) {
    n++;
    a >>= 1;
  }
  return n;
};

function encodeBlock(bits: Bits, zz: Int32Array, prevDc: number, dc: Huff, ac: Huff): number {
  const diff = zz[0]! - prevDc;
  const cat = category(diff);
  bits.put(dc.code[cat]!, dc.len[cat]!);
  if (cat) bits.put(diff < 0 ? (diff - 1) & ((1 << cat) - 1) : diff, cat);
  let run = 0;
  let last = 63;
  while (last > 0 && zz[last] === 0) last--;
  for (let i = 1; i <= last; i++) {
    const v = zz[i]!;
    if (v === 0) {
      run++;
      continue;
    }
    while (run > 15) {
      bits.put(ac.code[0xf0]!, ac.len[0xf0]!);
      run -= 16;
    }
    const c = category(v);
    const sym = (run << 4) | c;
    bits.put(ac.code[sym]!, ac.len[sym]!);
    bits.put(v < 0 ? (v - 1) & ((1 << c) - 1) : v, c);
    run = 0;
  }
  if (last < 63) bits.put(ac.code[0]!, ac.len[0]!);
  return zz[0]!;
}

/** Encode RGBA (alpha composited over `background`) as a baseline JFIF JPEG. */
export function encodeJpeg(img: Rgba, quality = 88, background: [number, number, number] = [0, 0, 0]): Uint8Array<ArrayBuffer> {
  const { width: w, height: h, data } = img;
  const ql = scaleQuant(Q_LUMA, quality);
  const qc = scaleQuant(Q_CHROMA, quality);
  const out: number[] = [];
  const u16 = (v: number) => out.push((v >> 8) & 0xff, v & 0xff);
  // SOI, APP0 (JFIF 1.01, no thumbnail)
  out.push(0xff, 0xd8, 0xff, 0xe0);
  u16(16);
  out.push(0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0);
  u16(1);
  u16(1);
  out.push(0, 0);
  // DQT ×2 (zigzag order)
  for (const [id, q] of [
    [0, ql],
    [1, qc],
  ] as const) {
    out.push(0xff, 0xdb);
    u16(67);
    out.push(id);
    for (let z = 0; z < 64; z++) out.push(q[ZIGZAG[z]!]!);
  }
  // SOF0: 8-bit, 3 components, 1×1 sampling each
  out.push(0xff, 0xc0);
  u16(17);
  out.push(8);
  u16(h);
  u16(w);
  out.push(3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1);
  // DHT ×4
  const dht = (cls: number, id: number, bits: number[], vals: number[]) => {
    out.push(0xff, 0xc4);
    u16(3 + 16 + vals.length);
    out.push((cls << 4) | id, ...bits, ...vals);
  };
  dht(0, 0, DC_LUMA_BITS, DC_VALS);
  dht(1, 0, AC_LUMA_BITS, AC_LUMA_VALS);
  dht(0, 1, DC_CHROMA_BITS, DC_VALS);
  dht(1, 1, AC_CHROMA_BITS, AC_CHROMA_VALS);
  // SOS
  out.push(0xff, 0xda);
  u16(12);
  out.push(3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0);

  const bits = new Bits();
  const by = new Float64Array(64);
  const bcb = new Float64Array(64);
  const bcr = new Float64Array(64);
  const zz = new Int32Array(64);
  let dy = 0;
  let dcb = 0;
  let dcr = 0;
  const [br, bg, bb] = background;
  for (let y0 = 0; y0 < h; y0 += 8)
    for (let x0 = 0; x0 < w; x0 += 8) {
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const px = Math.min(w - 1, x0 + i);
          const py = Math.min(h - 1, y0 + j);
          const o = (py * w + px) * 4;
          const a = data[o + 3]! / 255;
          const r = data[o]! * a + br * (1 - a);
          const g = data[o + 1]! * a + bg * (1 - a);
          const b = data[o + 2]! * a + bb * (1 - a);
          const k = j * 8 + i;
          by[k] = 0.299 * r + 0.587 * g + 0.114 * b - 128;
          bcb[k] = -0.168736 * r - 0.331264 * g + 0.5 * b;
          bcr[k] = 0.5 * r - 0.418688 * g - 0.081312 * b;
        }
      fdctQuant(by, ql, zz);
      dy = encodeBlock(bits, zz, dy, H_DC_L, H_AC_L);
      fdctQuant(bcb, qc, zz);
      dcb = encodeBlock(bits, zz, dcb, H_DC_C, H_AC_C);
      fdctQuant(bcr, qc, zz);
      dcr = encodeBlock(bits, zz, dcr, H_DC_C, H_AC_C);
    }
  bits.flush();
  const body = bits.bytes;
  const res = new Uint8Array(out.length + body.length + 2);
  res.set(out, 0);
  res.set(body, out.length);
  res[res.length - 2] = 0xff;
  res[res.length - 1] = 0xd9;
  return res;
}

/** PNG bytes → JPEG bytes. */
export function pngToJpeg(png: Uint8Array, quality = 88, background?: [number, number, number]): Uint8Array<ArrayBuffer> {
  return encodeJpeg(decodePng(png), quality, background);
}

/** Width × height from a baseline/progressive JPEG's SOF marker, or null. */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!;
    const len = (b[i + 2]! << 8) | b[i + 3]!;
    if (m === 0xc0 || m === 0xc2) return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
    i += 2 + len;
  }
  return null;
}

// Exposed for tests: the zigzag position of a natural index.
export const zigzagPos = (natural: number) => ZIG_POS[natural]!;
