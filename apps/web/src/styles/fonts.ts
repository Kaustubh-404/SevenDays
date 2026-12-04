// Self-hosted UI faces (docs/design/ui-brief.md §2.2), subset by scripts/assets/fonts.py. Each declaration exposes a
// CSS variable that tokens.css stacks into --font-*-stack. Only the body face is preloaded; the others download
// when a glyph on the page needs them (next/font emits unicode-range from the subset).
import localFont from "next/font/local";

export const anek = localFont({
  src: [{ path: "./fonts/AnekLatin-var.woff2", weight: "400 700", style: "normal" }],
  variable: "--font-anek",
  display: "swap",
  preload: true,
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
  fallback: ["system-ui", "Segoe UI", "Roboto", "sans-serif"],
  adjustFontFallback: "Arial",
});

export const anekDeva = localFont({
  src: [
    { path: "./fonts/AnekDevanagari-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/AnekDevanagari-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-anek-deva",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+25CC, U+A830-A839, U+A8E0-A8FF" }],
});

export const yatra = localFont({
  src: [
    { path: "./fonts/YatraOne-latin.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-yatra",
  display: "swap",
  preload: false,
});

export const yatraDeva = localFont({
  src: [{ path: "./fonts/YatraOne-deva.woff2", weight: "400", style: "normal" }],
  variable: "--font-yatra-deva",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+200C-200D, U+25CC, U+A8E0-A8FF" }],
});

export const sixtyfour = localFont({
  src: [{ path: "./fonts/Sixtyfour-var.woff2", weight: "400", style: "normal" }],
  variable: "--font-sixtyfour",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "monospace"],
});

export const dseg7 = localFont({
  src: [
    { path: "./fonts/DSEG7Classic-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/DSEG7Classic-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-dseg7",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "monospace"],
});

export const shantell = localFont({
  src: [{ path: "./fonts/ShantellSans-hand.woff2", weight: "500", style: "normal" }],
  variable: "--font-shantell",
  display: "swap",
  preload: false,
  fallback: ["Segoe Print", "Bradley Hand", "cursive"],
});

export const kalam = localFont({
  src: [
    { path: "./fonts/Kalam-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/Kalam-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-kalam",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+25CC, U+A830-A839, U+A8E0-A8FF" }],
});

/** Every font variable, for <html className>. */
export const fontVariables = [anek, anekDeva, yatra, yatraDeva, sixtyfour, dseg7, shantell, kalam]
  .map((f) => f.variable)
  .join(" ");
