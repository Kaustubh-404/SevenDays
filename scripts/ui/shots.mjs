#!/usr/bin/env node
// Production-build screenshots for the UI overhaul (brief §10). Usage:
//   node scripts/ui/shots.mjs <prefix> <path> [<path> …] [--sizes 390x844,360x740,1280x800] [--calm] [--wait 1500]
//     [--click "Button name"] [--full]
// Writes docs/shots/latest/<prefix>-<n>-<WxH>[-calm].png. Needs a server on :3000 (scripts/ui/prod-up.sh).
import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  if (i < 0) return d;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};
const flag = (k) => {
  const i = argv.indexOf(`--${k}`);
  if (i < 0) return false;
  argv.splice(i, 1);
  return true;
};
const sizes = opt("sizes", "390x844,360x740,1280x800").split(",");
const wait = Number(opt("wait", "1500"));
const click = opt("click", "");
const calm = flag("calm");
const full = flag("full");
const [prefix, ...paths] = argv;
const OUT = join(process.cwd(), "docs/shots/latest");
mkdirSync(OUT, { recursive: true });
const base = process.env.SHOTS_BASE ?? "http://localhost:3000";

const browser = await chromium.launch();
for (const size of sizes) {
  const [w, h] = size.split("x").map(Number);
  const phone = w < 768;
  const ctx = await browser.newContext({
    ...(phone ? devices["Pixel 7"] : {}),
    viewport: { width: w, height: h },
    reducedMotion: calm ? "reduce" : "no-preference",
    serviceWorkers: "block",
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("sd.pref.age-ok", "1");
    } catch {}
  });
  const page = await ctx.newPage();
  let n = 0;
  for (const p of paths) {
    n += 1;
    await page.goto(base + p, { waitUntil: "networkidle" }).catch(() => {});
    if (click) await page.getByRole("button", { name: click }).first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(wait);
    const file = join(OUT, `${prefix}-${n}-${w}x${h}${calm ? "-calm" : ""}.png`);
    await page.screenshot({ path: file, fullPage: full });
    console.log(file.replace(process.cwd() + "/", ""));
  }
  await ctx.close();
}
await browser.close();
