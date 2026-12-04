// Generates the static images:
//   apps/web/public/og/og-default.jpg, og-game.jpg, og-haunt.jpg, og-summon.jpg  (1200×630 JPEG, ≤ 200 KB)
//   apps/web/public/icons/icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png, monochrome-512.png
//
// Run:  pnpm og:static            (from the repo root)
//   or: cd apps/web && npx tsx ../../scripts/make-static-assets.tsx
//
// The card and icon layouts come from apps/web/src/lib/server/og-cards.ts (the same code the /t and /r routes render),
// drawn with next/og (satori + resvg) resolved from apps/web with the bundled TTFs in apps/web/src/assets/og-fonts, and
// re-encoded to JPEG by apps/web/src/lib/server/og-jpeg.ts (no dependency). Captures that haven't landed (the cassette
// V1, the candle C1, the game box, the shelf spine) are flat grey slots; every word is type (ui-brief §0).
// The demo Polaroid illustrations (public/demo/polaroid-*.svg) are no longer generated: code-drawn objects are banned
// (ui-brief §0.1); the demo shows grey P1-demo-1…6 slots until the team's photos land.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { iconTree, staticTrees } from "../apps/web/src/lib/server/og-cards";
import { pngToJpeg } from "../apps/web/src/lib/server/og-jpeg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "apps/web");
const req = createRequire(path.join(web, "package.json"));
const { ImageResponse } = req("next/og") as {
  ImageResponse: new (el: unknown, opts: Record<string, unknown>) => Response;
};

const OG_QUALITY = 86; // keep in step with lib/server/og.tsx
const MAX_OG = 200 * 1024;

const fontDir = path.join(web, "src/assets/og-fonts");
const fonts = [
  { name: "Sixtyfour", data: await readFile(path.join(fontDir, "Sixtyfour.ttf")), weight: 400, style: "normal" },
  { name: "Anek", data: await readFile(path.join(fontDir, "AnekLatin-400.ttf")), weight: 400, style: "normal" },
  { name: "Anek", data: await readFile(path.join(fontDir, "AnekLatin-700.ttf")), weight: 700, style: "normal" },
  { name: "Yatra One", data: await readFile(path.join(fontDir, "YatraOne.ttf")), weight: 400, style: "normal" },
  { name: "Shantell", data: await readFile(path.join(fontDir, "ShantellSans.ttf")), weight: 400, style: "normal" },
];

async function render(el: unknown, width: number, height: number): Promise<Uint8Array> {
  const res = new ImageResponse(el, { width, height, fonts });
  return new Uint8Array(await res.arrayBuffer());
}

const out = { og: path.join(web, "public/og"), icons: path.join(web, "public/icons") };
for (const dir of Object.values(out)) await mkdir(dir, { recursive: true });

const report: string[] = [];
for (const [name, el] of Object.entries(staticTrees())) {
  const jpg = pngToJpeg(await render(el, 1200, 630), OG_QUALITY);
  if (jpg.byteLength > MAX_OG) throw new Error(`${name}.jpg is ${jpg.byteLength} bytes (> 200 KB)`);
  await writeFile(path.join(out.og, `${name}.jpg`), jpg);
  report.push(`og/${name}.jpg  1200x630  ${jpg.byteLength} B`);
}

const icons: Array<{ file: string; size: number; el: unknown }> = [
  { file: "icon-512.png", size: 512, el: iconTree(512, { safe: 0.74, rounded: true }) },
  { file: "icon-192.png", size: 192, el: iconTree(192, { safe: 0.76, rounded: true }) },
  // Maskable: full-bleed background; the cassette inside the 80% safe circle.
  { file: "maskable-512.png", size: 512, el: iconTree(512, { safe: 0.6, rounded: false }) },
  // iOS rounds the corners itself and ignores transparency.
  { file: "apple-touch-icon.png", size: 180, el: iconTree(180, { safe: 0.74, rounded: false }) },
  // Monochrome (Android themed icons): only the alpha channel is used.
  { file: "monochrome-512.png", size: 512, el: iconTree(512, { safe: 0.6, rounded: false, mono: true }) },
];
for (const { file, size, el } of icons) {
  const png = await render(el, size, size);
  await writeFile(path.join(out.icons, file), png);
  report.push(`icons/${file}  ${size}x${size}  ${png.byteLength} B`);
}
console.log(report.join("\n"));
