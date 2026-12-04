import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { ghostTree, tapeTree } from "./og-cards";
import { pngToJpeg } from "./og-jpeg";

// OG cards (§13.7, FR-LINK-003…005, FR-LINK-011; ui-brief §6 "OG images"): 1200×630 JPEG ≤ 200 KB, flat, flexbox only,
// no names, immutable cache. next/og draws a PNG; og-jpeg.ts re-encodes it as a baseline JPEG (no dependency).
// The layouts live in og-cards.ts so scripts/make-static-assets.tsx renders the static fallbacks from the same code.
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/jpeg";
export const OG_QUALITY = 86;
const IMMUTABLE = "public, max-age=31536000, immutable";
const fontDir = path.join(process.cwd(), "src/assets/og-fonts");

let fonts: { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }[] | null = null;
async function loadFonts() {
  if (fonts) return fonts;
  const load = async (f: string) => {
    const b = await readFile(path.join(fontDir, f));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  };
  fonts = [
    // Brief §2.2 faces as static TTF instances (scripts/assets/fonts.py); next/og can't read woff2.
    { name: "Sixtyfour", data: await load("Sixtyfour.ttf"), weight: 400, style: "normal" },
    { name: "Anek", data: await load("AnekLatin-400.ttf"), weight: 400, style: "normal" },
    { name: "Anek", data: await load("AnekLatin-700.ttf"), weight: 700, style: "normal" },
    { name: "Yatra One", data: await load("YatraOne.ttf"), weight: 400, style: "normal" },
    { name: "Shantell", data: await load("ShantellSans.ttf"), weight: 400, style: "normal" },
  ];
  return fonts;
}

export type StaticCard = "og-default.jpg" | "og-game.jpg" | "og-haunt.jpg" | "og-summon.jpg";

export async function staticCard(file: StaticCard) {
  const bytes = await readFile(path.join(process.cwd(), "public/og", file));
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": OG_CONTENT_TYPE, "Cache-Control": IMMUTABLE } });
}

/**
 * `ImageResponse` renders lazily inside its body stream, so a failure while drawing would surface after the 200 is
 * sent. Draining it here moves any render failure into the caller's try/catch, which serves the static card instead
 * (FR-LINK-011). The drained PNG is then re-encoded as a JPEG.
 */
async function settle(res: Response): Promise<Response> {
  const bytes = await res.arrayBuffer();
  if (!res.ok || bytes.byteLength === 0) throw new Error("og render failed");
  const jpeg = pngToJpeg(new Uint8Array(bytes), OG_QUALITY);
  return new Response(jpeg, { status: 200, headers: { "Content-Type": OG_CONTENT_TYPE, "Cache-Control": IMMUTABLE } });
}

/** The tape card: the cassette slot, "YOU'VE BEEN CURSED.", "⟫⟫ PASSED n TIMES" and the city if present. Never a name. */
export async function tapeCard(opts: { depth: number | null; city: string | null }) {
  try {
    return await settle(new ImageResponse(tapeTree(opts), { ...OG_SIZE, fonts: await loadFonts(), headers: { "Cache-Control": IMMUTABLE } }));
  } catch {
    return staticCard("og-default.jpg");
  }
}

/** The ghost card: a lit candle in a warm pool, "Someone remembered you", no names, no curse wording. */
export async function ghostCard() {
  try {
    return await settle(new ImageResponse(ghostTree(), { ...OG_SIZE, fonts: await loadFonts(), headers: { "Cache-Control": IMMUTABLE } }));
  } catch {
    return staticCard("og-default.jpg");
  }
}
