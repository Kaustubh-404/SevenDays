#!/usr/bin/env node
// Guard G6: Open Graph snapshots (§13.7, §18.1 visual layer, §19.3).
//
//   OG_BASE_URL=http://localhost:3000 node scripts/guards/og-snapshots.mjs [--update] [--only <id>]
//
// Fetches every card in docs/og-snapshots/fixtures.json from a running server (crawler user agent, like WhatsApp):
//   - tape cards /t/<token>/opengraph-image for the fixture tokens (tape counter depths + city line), the ghost
//     card /r/<token>/opengraph-image, and the static fallbacks /og/*.png (FR-LINK-011).
//   Tokens come from OG_FIXTURE_TOKENS (JSON: {"tape-depth0": "<token>", …}; `pnpm -s og:fixtures` mints them) or the fixture's "token" field;
//   a card without a token is skipped with a notice (seed them with `pnpm seed:demo`).
// Checks: HTTP 200, image/png or image/jpeg, exactly 1200×630 (PNG IHDR / JPEG SOF), ≤ 300 KB (FR-LINK-004),
// none of the fixture's forbidden strings in the file bytes (catches names leaking into PNG text chunks or
// metadata; text drawn into pixels needs a human look at the baseline), and a diff against the baseline in
// docs/og-snapshots/<id>.<ext>: PNGs are decoded with node:zlib and pixel-diffed (fail above 2% of pixels);
// other formats fall back to a size comparison (warning only). Missing baselines are written (or all of them
// with --update). Cache-Control without "immutable" on dynamic cards is a warning (dev servers don't set it).
// No server reachable → prints a notice and exits 0. Exit 1 = a card failed a check.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { ROOT, args, plural, rel } from "./lib.mjs";

const opts = args();
const label = "[G6 og-snapshots]";
const DIR = join(ROOT, "docs/og-snapshots");
const FIXTURES = join(DIR, "fixtures.json");
const base = (process.env.OG_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

if (!existsSync(FIXTURES)) {
  console.log(`${label} nothing to check yet: ${rel(FIXTURES)} does not exist.`);
  process.exit(0);
}
const fx = JSON.parse(readFileSync(FIXTURES, "utf8"));
const W = fx.width ?? 1200;
const H = fx.height ?? 630;
const MAX = fx.maxBytes ?? 300 * 1024;
const DIFF_MAX = fx.maxPixelDiff ?? 0.02;
const UA = fx.userAgent ?? "WhatsApp/2.23.20 A";
let tokens = {};
try {
  tokens = JSON.parse(process.env.OG_FIXTURE_TOKENS ?? "{}");
} catch {
  console.error(`${label} OG_FIXTURE_TOKENS is not valid JSON`);
  process.exit(2);
}

// ---- image helpers -----------------------------------------------------------------------------------------------
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function pngChunks(buf) {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) return null;
  const chunks = [];
  let o = 8;
  while (o + 8 <= buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString("latin1", o + 4, o + 8);
    chunks.push({ type, data: buf.subarray(o + 8, o + 8 + len) });
    o += 12 + len;
    if (type === "IEND") break;
  }
  return chunks;
}
function dims(buf) {
  const chunks = pngChunks(buf);
  if (chunks) {
    const ihdr = chunks.find((c) => c.type === "IHDR")?.data;
    return ihdr ? { type: "png", w: ihdr.readUInt32BE(0), h: ihdr.readUInt32BE(4) } : null;
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2;
    while (o + 9 < buf.length) {
      if (buf[o] !== 0xff) return null;
      const marker = buf[o + 1];
      const len = buf.readUInt16BE(o + 2);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      )
        return { type: "jpeg", h: buf.readUInt16BE(o + 5), w: buf.readUInt16BE(o + 7) };
      o += 2 + len;
    }
  }
  return null;
}
/** Decode an 8-bit, non-interlaced PNG to RGBA. Returns null for anything else. */
function decodePng(buf) {
  const chunks = pngChunks(buf);
  if (!chunks) return null;
  const ihdr = chunks.find((c) => c.type === "IHDR").data;
  const w = ihdr.readUInt32BE(0);
  const h = ihdr.readUInt32BE(4);
  const depth = ihdr[8];
  const ct = ihdr[9];
  if (depth !== 8 || ihdr[12] !== 0) return null;
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct];
  if (!ch) return null;
  const raw = inflateSync(
    Buffer.concat(chunks.filter((c) => c.type === "IDAT").map((c) => c.data)),
  );
  const stride = w * ch;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[dst + x - ch] : 0;
      const b = y ? px[dst - stride + x] : 0;
      const c = y && x >= ch ? px[dst - stride + x - ch] : 0;
      let v = raw[src + x];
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
  const out = Buffer.alloc(w * h * 4);
  const plte = chunks.find((c) => c.type === "PLTE")?.data;
  const trns = chunks.find((c) => c.type === "tRNS")?.data;
  for (let i = 0; i < w * h; i++) {
    const s = i * ch;
    let r, g, b, a;
    if (ct === 0) [r, g, b, a] = [px[s], px[s], px[s], 255];
    else if (ct === 4) [r, g, b, a] = [px[s], px[s], px[s], px[s + 1]];
    else if (ct === 2) [r, g, b, a] = [px[s], px[s + 1], px[s + 2], 255];
    else if (ct === 6) [r, g, b, a] = [px[s], px[s + 1], px[s + 2], px[s + 3]];
    else {
      const k = px[s];
      [r, g, b, a] = [
        plte?.[k * 3] ?? 0,
        plte?.[k * 3 + 1] ?? 0,
        plte?.[k * 3 + 2] ?? 0,
        trns?.[k] ?? 255,
      ];
    }
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = a;
  }
  return { w, h, rgba: out };
}
function pixelDiff(a, b) {
  const A = decodePng(a);
  const B = decodePng(b);
  if (!A || !B) return null;
  if (A.w !== B.w || A.h !== B.h) return { ratio: 1, note: `size ${A.w}×${A.h} vs ${B.w}×${B.h}` };
  let n = 0;
  for (let i = 0; i < A.rgba.length; i += 4) {
    const d = Math.max(
      Math.abs(A.rgba[i] - B.rgba[i]),
      Math.abs(A.rgba[i + 1] - B.rgba[i + 1]),
      Math.abs(A.rgba[i + 2] - B.rgba[i + 2]),
      Math.abs(A.rgba[i + 3] - B.rgba[i + 3]),
    );
    if (d > 24) n++;
  }
  return { ratio: n / (A.w * A.h) };
}

// ---- main -------------------------------------------------------------------------------------------------------------
async function get(url, timeoutMs = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { "user-agent": UA },
      signal: ctl.signal,
      redirect: "follow",
    });
  } finally {
    clearTimeout(t);
  }
}

try {
  await get(base + "/", 4000);
} catch {
  console.log(
    `${label} skipped: no server reachable at ${base} (start one with \`pnpm dev\` or set OG_BASE_URL).`,
  );
  process.exit(0);
}

const cards = (fx.cards ?? []).filter((c) => !opts.only || c.id === opts.only);
const failures = [];
const warnings = [];
let checked = 0;
mkdirSync(DIR, { recursive: true });
for (const card of cards) {
  let path = card.path;
  if (path.includes("{token}")) {
    const token = tokens[card.id] ?? card.token;
    if (!token) {
      console.log(
        `  skip  ${card.id}: no fixture token (set OG_FIXTURE_TOKENS or "token" in fixtures.json)`,
      );
      continue;
    }
    path = path.replace("{token}", encodeURIComponent(token));
  }
  const url = base + path;
  let res;
  try {
    res = await get(url);
  } catch (e) {
    failures.push(`${card.id}: ${url} did not respond (${e.name})`);
    continue;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get("content-type") ?? "";
  const problems = [];
  if (res.status !== 200) problems.push(`HTTP ${res.status}`);
  if (!/^image\/(png|jpeg)/.test(type)) problems.push(`content-type ${type || "missing"}`);
  const d = dims(buf);
  if (!d) problems.push("not a PNG or JPEG");
  else if (d.w !== W || d.h !== H) problems.push(`${d.w}×${d.h}, expected ${W}×${H}`);
  if (buf.length > MAX) problems.push(`${(buf.length / 1024).toFixed(0)} KB > ${MAX / 1024} KB`);
  const latin = buf.toString("latin1");
  const utf = buf.toString("utf8");
  for (const s of [...(fx.forbiddenText ?? []), ...(card.forbiddenText ?? [])])
    if (latin.includes(s) || utf.includes(s)) problems.push(`contains forbidden text "${s}"`);
  if (card.kind !== "static" && !/immutable/.test(res.headers.get("cache-control") ?? ""))
    warnings.push(
      `${card.id}: Cache-Control is "${res.headers.get("cache-control") ?? ""}" (production must be immutable, FR-LINK-004)`,
    );

  const ext = d?.type === "jpeg" ? "jpg" : "png";
  const basePath = join(DIR, `${card.id}.${ext}`);
  let diffNote = "";
  if (!problems.length) {
    if (opts.update || !existsSync(basePath)) {
      writeFileSync(basePath, buf);
      diffNote = opts.update ? "baseline updated" : "new baseline saved";
    } else {
      const old = readFileSync(basePath);
      if (old.equals(buf)) diffNote = "identical to baseline";
      else {
        const pd = ext === "png" ? pixelDiff(old, buf) : null;
        if (pd) {
          diffNote = `pixel diff ${(pd.ratio * 100).toFixed(2)}%${pd.note ? ` (${pd.note})` : ""}`;
          if (pd.ratio > DIFF_MAX)
            problems.push(`${diffNote} > ${DIFF_MAX * 100}% (run with --update if intended)`);
        } else {
          const delta = Math.abs(old.length - buf.length) / old.length;
          diffNote = `size ${old.length} → ${buf.length} bytes (${(delta * 100).toFixed(1)}%)`;
          if (delta > 0.25)
            warnings.push(`${card.id}: ${diffNote}; not decodable here, check the image by eye`);
        }
      }
    }
  }
  checked++;
  const kb = (buf.length / 1024).toFixed(0);
  if (problems.length) failures.push(`${card.id} (${path}): ${problems.join("; ")}`);
  console.log(
    `  ${problems.length ? "FAIL" : "ok  "}  ${card.id}  ${d ? `${d.w}×${d.h}` : "?"}  ${kb} KB  ${diffNote}`,
  );
}
for (const w of warnings) console.log(`  warn  ${w}`);
if (!checked && !failures.length) {
  console.log(
    `${label} nothing to check yet: no card could be fetched with a token or static path.`,
  );
  process.exit(0);
}
if (failures.length) {
  console.log(`${label} FAILED: ${plural(failures.length, "card")}`);
  for (const f of failures) console.log(`  FAIL  ${f}`);
  console.log(
    `\nWhatsApp previews break silently. Runbook: docs/runbooks/whatsapp-preview.md (OG_STATIC=1 fallback).`,
  );
  process.exit(1);
}
console.log(`${label} OK: ${plural(checked, "card")} checked against ${base}.`);
