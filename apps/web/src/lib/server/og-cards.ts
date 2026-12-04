// The OG card layouts (ui-brief §6 "OG images", §0: no drawn objects). Flexbox-only element trees for next/og, built
// with createElement so both the request-time routes (lib/server/og.tsx) and the static generator
// (scripts/make-static-assets.tsx) render the same cards. Every capture (the cassette V1, the candle C1, the game box,
// the shelf spine) is a flat grey placeholder slot cut to its aspect ratio until the photo lands; the words are type.
// Flat colours and one light pool each, so the JPEGs stay well under 200 KB. Never a name: the tape card takes only
// (depth, city). Pure: no I/O.
import { createElement, type ReactElement } from "react";

type Style = Record<string, string | number>;
type Child = ReactElement | string | null;
const h = (type: string, style: Style, ...children: Child[]) => createElement(type, { style }, ...children);
const box = (style: Style, ...children: Child[]) => h("div", { display: "flex", ...style }, ...children);

/** Token hex values (apps/web/src/styles/tokens.css); images can't read CSS variables. */
export const OG = {
  coldVoid: "#06080D",
  coldSurface: "#0E131C",
  warmVoid: "#110C09",
  warmSurface: "#1C1410",
  flameCore: "#FFE7B0",
  lantern: "#FFB347",
  bone: "#EDE6D6",
  boneDim: "#B8AF9E",
  paper: "#EDE3CF",
  paperShade: "#D9CCB0",
  kraft: "#B98F5E",
  ink: "#1A1410",
  inkSoft: "#4A3F35",
  stampRed: "#B4282C",
  osd: "#5AC8FA",
  rec: "#FF3B5C",
  placeholderWarm: "#2A2622",
  placeholderCold: "#1A1F28",
} as const;

const FULL: Style = { width: "100%", height: "100%", position: "relative", fontFamily: "Anek" };
const pool = (x: string, y: string, r: number, a = 0.22) =>
  box({
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
    backgroundImage: `radial-gradient(circle ${r}px at ${x} ${y}, rgba(255,231,176,${a}), rgba(255,179,71,${a / 3}) 55%, rgba(255,179,71,0))`,
  });
/** A capture slot: flat grey, cut to the capture's ratio (ui-brief §0.1). */
const slot = (w: number, hgt: number, color: string, radius = 4, extra: Style = {}, ...children: Child[]) =>
  box({ width: w, height: hgt, backgroundColor: color, borderRadius: radius, ...extra }, ...children);
const wordmark = (color: string = OG.bone, size = 40) =>
  box({ fontFamily: "Anek", fontWeight: 700, fontSize: size, color, letterSpacing: 4 }, "SEVEN DAYS");
const promise = (color: string = OG.boneDim) => box({ fontFamily: "Anek", fontSize: 28, color }, "Nothing bad happens. Promise.");

/** "PASSED ONCE" / "PASSED 12 TIMES" for a recipient of a pass from a node at `depth` (they'd be hand depth + 1). */
export function passedLine(depth: number): string {
  const n = depth + 1;
  return n === 1 ? "PASSED ONCE" : `PASSED ${n} TIMES`;
}

/** /t: the cassette slot with its label, the OSD line and "⟫⟫ PASSED n TIMES". Never a name. */
export function tapeTree(opts: { depth: number | null; city: string | null }): ReactElement {
  return box(
    { ...FULL, backgroundColor: OG.coldVoid, padding: 64, gap: 56, alignItems: "center" },
    // The cassette (V1 capture slot, 16:10) with its paper label; the label words are type, not a drawing.
    slot(
      470,
      294,
      OG.placeholderCold,
      10,
      { flexDirection: "column", alignItems: "center", paddingTop: 30, boxShadow: "0 14px 28px -10px rgba(0,0,0,0.75)" },
      box(
        { width: 400, height: 96, backgroundColor: OG.paper, borderRadius: 3, alignItems: "center", justifyContent: "center" },
        box({ fontFamily: "Shantell", fontSize: 44, color: OG.ink, whiteSpace: "nowrap" }, "7 DAYS"),
      ),
    ),
    box(
      { flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between" },
      box(
        { alignItems: "center", gap: 14, fontFamily: "Sixtyfour", fontSize: 24, color: OG.osd },
        box({}, "PLAY SP"),
        box({ width: 16, height: 16, borderRadius: 8, backgroundColor: OG.rec }),
        box({ color: OG.bone }, "REC"),
      ),
      box(
        { flexDirection: "column", gap: 14 },
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 64, lineHeight: 1.02, color: OG.bone }, "YOU'VE BEEN CURSED."),
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 32, color: OG.lantern }, "7 DAYS · ONLY KINDNESS LIFTS IT"),
        opts.depth !== null
          ? box(
              { alignItems: "center", gap: 14, fontFamily: "Sixtyfour", fontSize: 22, color: OG.bone, marginTop: 6 },
              // The ⟫⟫ fast-forward glyph (two play triangles, as in the Pixelarticons sprite): no font has it.
              createElement(
                "svg",
                { width: 34, height: 20, viewBox: "0 0 34 20" },
                createElement("path", { d: "M0 0 L16 10 L0 20 Z M17 0 L33 10 L17 20 Z", fill: OG.osd }),
              ),
              box({}, passedLine(opts.depth)),
            )
          : null,
        opts.depth !== null && opts.city
          ? box({ fontFamily: "Anek", fontWeight: 700, fontSize: 28, lineHeight: 1.2, color: OG.boneDim }, `FROM ${opts.city.toUpperCase()}`)
          : null,
      ),
      box({ flexDirection: "column", gap: 6 }, wordmark(), promise()),
    ),
  );
}

/** /r: one lit candle (C1 capture slot) in a warm pool. No curse words, no static, no names. */
export function ghostTree(): ReactElement {
  return box(
    { ...FULL, backgroundColor: OG.warmVoid, flexDirection: "column", alignItems: "center", justifyContent: "center" },
    pool("50%", "36%", 360, 0.26),
    slot(96, 170, OG.placeholderWarm, 4),
    box({ fontFamily: "Anek", fontWeight: 700, fontSize: 68, color: OG.bone, marginTop: 40 }, "Someone remembered you"),
    box({ fontFamily: "Anek", fontSize: 34, color: OG.lantern, marginTop: 10 }, "Tap to light it"),
  );
}

/** The static cards (public/og/*.jpg): default, /g, /h, /s. */
export function staticTrees(): Record<"og-default" | "og-game" | "og-haunt" | "og-summon", ReactElement> {
  return {
    // The default: the cassette slot and the promise.
    "og-default": box(
      { ...FULL, backgroundColor: OG.coldVoid, padding: 64, gap: 56, alignItems: "center" },
      slot(
        470,
        294,
        OG.placeholderCold,
        10,
        { flexDirection: "column", alignItems: "center", paddingTop: 30 },
        box(
          { width: 400, height: 96, backgroundColor: OG.paper, borderRadius: 3, alignItems: "center", justifyContent: "center" },
          box({ fontFamily: "Shantell", fontSize: 34, color: OG.ink, whiteSpace: "nowrap" }, "BE KIND. REWIND."),
        ),
      ),
      box(
        { flexDirection: "column", flex: 1, gap: 22 },
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 96, lineHeight: 1, color: OG.bone, letterSpacing: 4 }, "SEVEN DAYS"),
        box({ fontFamily: "Anek", fontSize: 34, lineHeight: 1.3, color: OG.bone }, "A cursed tape that only lifts when you text a friend you've lost touch with."),
        promise(OG.lantern),
      ),
    ),
    // /g: a game box (kraft-box capture slot) with its paper lid label, in a warm pool.
    "og-game": box(
      { ...FULL, backgroundColor: OG.warmVoid, padding: 64, gap: 56, alignItems: "center" },
      pool("28%", "50%", 380),
      slot(
        440,
        330,
        OG.placeholderWarm,
        4,
        { alignItems: "center", justifyContent: "center", boxShadow: "0 14px 28px -10px rgba(0,0,0,0.75)" },
        box(
          { width: 360, height: 128, backgroundColor: OG.paper, borderRadius: 3, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6 },
          box({ fontFamily: "Shantell", fontSize: 30, color: OG.ink, whiteSpace: "nowrap" }, "A GAME FOR TWO"),
          box({ fontFamily: "Anek", fontSize: 24, color: OG.inkSoft }, "2 players · 2 min"),
        ),
      ),
      box(
        { flexDirection: "column", flex: 1, gap: 20 },
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 104, lineHeight: 1, color: OG.bone }, "Your move"),
        box({ fontFamily: "Anek", fontSize: 34, lineHeight: 1.3, color: OG.bone }, "A friend made their move. The board is waiting in The Haunt."),
        wordmark(OG.lantern, 34),
      ),
    ),
    // /h: a tape lying on the shelf, spine out (W4 capture slot), its label and a candle slot at the right end.
    "og-haunt": box(
      { ...FULL, backgroundColor: OG.warmVoid, padding: 64, flexDirection: "column", justifyContent: "center", gap: 40 },
      pool("82%", "44%", 360),
      box(
        { alignItems: "flex-end", gap: 24 },
        slot(
          880,
          110,
          OG.placeholderWarm,
          4,
          { alignItems: "center", paddingLeft: 24, boxShadow: "0 14px 28px -10px rgba(0,0,0,0.75)" },
          box(
            { width: 560, height: 66, backgroundColor: OG.paper, borderRadius: 3, alignItems: "center", paddingLeft: 22 },
            box({ fontFamily: "Shantell", fontSize: 38, color: OG.ink }, "reserved for you"),
          ),
        ),
        slot(64, 114, OG.placeholderWarm, 4),
      ),
      box({ height: 14, width: 1072, backgroundColor: OG.warmSurface, borderRadius: 2 }),
      box(
        { flexDirection: "column", gap: 12 },
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 72, lineHeight: 1.02, color: OG.bone }, "You're invited to a Haunt"),
        box({ fontFamily: "Anek", fontSize: 32, color: OG.bone }, "A friends-only place to keep the people you found again."),
      ),
    ),
    // /s: the NOW SHOWING poster on newsprint (Yatra One is the card's one signage element).
    "og-summon": box(
      { ...FULL, backgroundColor: OG.warmVoid, alignItems: "center", justifyContent: "center", gap: 64, padding: 56 },
      pool("36%", "50%", 420),
      box(
        {
          width: 520,
          height: 518,
          backgroundColor: OG.paperShade,
          borderRadius: 3,
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
          padding: 36,
          boxShadow: "0 14px 28px -10px rgba(0,0,0,0.75)",
        },
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 26, letterSpacing: 4, color: OG.inkSoft }, "NOW SHOWING"),
        box({ fontFamily: "Yatra One", fontSize: 78, lineHeight: 1.05, color: OG.ink, textAlign: "center" }, "You've been summoned"),
        box({ width: 300, height: 4, backgroundColor: OG.ink }),
        box({ fontFamily: "Anek", fontWeight: 700, fontSize: 30, color: OG.ink }, "Pick a showtime"),
        box(
          { borderWidth: 4, borderStyle: "solid", borderColor: OG.stampRed, color: OG.stampRed, padding: "4px 14px", fontFamily: "Anek", fontWeight: 700, fontSize: 26, letterSpacing: 3, transform: "rotate(-4deg)" },
          "ADMIT ONE",
        ),
      ),
      box(
        { flexDirection: "column", gap: 18, width: 480 },
        box({ fontFamily: "Anek", fontSize: 36, lineHeight: 1.3, color: OG.bone }, "Your friends want to get together. Vote for a time."),
        wordmark(OG.lantern, 34),
      ),
    ),
  };
}

/**
 * App icon (ui-brief §6 "App icon"): the cassette is a capture (V1 + the hand-lettered S1 label), so until it lands
 * the icon is a flat composition: the V1 grey slot on the void with an amber rim light and a "7" set in Shantell Sans
 * on a paper label (type, not a drawing). `safe` is the fraction of the canvas the cassette may use (maskable: 0.6).
 * `mono` draws the monochrome variant: a white outline and "7" on transparency (only the alpha is used).
 */
export function iconTree(size: number, opts: { safe: number; rounded: boolean; mono?: boolean }): ReactElement {
  const w = size * opts.safe;
  const hgt = w * 0.64;
  const rim = Math.max(2, Math.round(size / 64));
  if (opts.mono)
    return box(
      { width: size, height: size, alignItems: "center", justifyContent: "center" },
      box(
        { width: w, height: hgt, borderRadius: w * 0.06, borderWidth: rim * 2, borderStyle: "solid", borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
        box({ fontFamily: "Shantell", fontSize: hgt * 0.62, lineHeight: 1, color: "#FFFFFF" }, "7"),
      ),
    );
  return box(
    { width: size, height: size, alignItems: "center", justifyContent: "center", backgroundColor: OG.warmVoid, borderRadius: opts.rounded ? size * 0.22 : 0 },
    box(
      {
        width: w,
        height: hgt,
        backgroundColor: OG.placeholderCold,
        borderRadius: w * 0.06,
        borderTopWidth: rim,
        borderRightWidth: rim,
        borderBottomWidth: 0,
        borderLeftWidth: 0,
        borderStyle: "solid",
        borderColor: OG.lantern,
        alignItems: "center",
        justifyContent: "center",
      },
      box(
        { width: w * 0.72, height: hgt * 0.56, backgroundColor: OG.paper, borderRadius: Math.max(2, w * 0.015), alignItems: "center", justifyContent: "center" },
        box({ fontFamily: "Shantell", fontSize: hgt * 0.5, lineHeight: 1, color: OG.ink }, "7"),
      ),
    ),
  );
}
