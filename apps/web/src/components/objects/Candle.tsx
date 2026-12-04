"use client";
// Candle (docs/design/ui-brief.md §3): THE ONLY CANDLE. Used on the Haunt, game headers, /r, the Spread and the lift.
//
// - The flame is the filmed sprite C1 (24 frames, steps(), a feathered alpha cut-out; credits in ASSETS.md); without it the
//   capture slot is a grey placeholder cut to its 9:16 ratio (never a drawing).
// - Height = flame / 100 (the sprite and its slot scale from the base). The band drives the light: lit = a steady
//   full pool, flickering = a baked-noise WAAPI flicker, embers = a slow 0.5 Hz breathe, ghosting = a cold wick and
//   almost no light. Calm: a static frame. Low tier: the breathe only.
// - The flame *is* the status: no visible number. Screen readers get "Candle with Kavya: flickering, 62 of 100"
//   (FR-CANDLE-008), and the visible band word is optional (`showLabel`) for places that need it.
import { useEffect, useRef } from "react";
import type { CandleState } from "@sd/contracts";
import { CANDLE_LABEL } from "@sd/copy";
import { useT } from "@/lib/i18n";
import { currentTier } from "@/lib/tier";
import { Placeholder } from "./Placeholder";
import { CAPTURES } from "@/lib/captures";

export type CandleBand = CandleState;

export const BAND_WORD: Record<CandleBand, string> = { lit: "Lit", flickering: "Flickering", embers: "Embers", ghosting: "Ghosting" };

/** Light strength per band (multiplied by the flame height). */
const BAND_LIGHT: Record<CandleBand, number> = { lit: 1, flickering: 0.85, embers: 0.45, ghosting: 0.08 };

export const clampFlame = (f: number) => (Number.isFinite(f) ? Math.max(0, Math.min(100, f)) : 0);

/** Pure description of how a candle looks; property-tested (UIP-04). */
export function candleLook(flame: number, band: CandleBand) {
  const f = clampFlame(flame);
  const height = f / 100;
  return {
    height,
    light: BAND_LIGHT[band] * (0.35 + 0.65 * height),
    motion: band === "flickering" ? "flicker" : band === "embers" ? "breathe" : band === "lit" ? "steady" : "none",
    wick: band === "ghosting" ? "cold" : "lit",
  } as const;
}

/** The screen-reader sentence (FR-CANDLE-008). The UI shows floor(flame_now) (§8.6). */
export function candleName(band: CandleBand, flame: number, name?: string, word = BAND_WORD[band]): string {
  const value = Math.floor(clampFlame(flame));
  const state = word.toLowerCase();
  return name ? `Candle with ${name}: ${state}, ${value} of 100` : `Candle: ${state}, ${value} of 100`;
}

/** Baked noise for the flicker (playbook §5.5): irregular, compositor-only keyframes on opacity + transform. */
const FLICKER: Keyframe[] = [0, 0.11, 0.19, 0.32, 0.41, 0.55, 0.63, 0.78, 0.86, 1].map((offset, i) => ({
  offset,
  opacity: [1, 0.86, 0.95, 0.8, 1, 0.9, 0.84, 0.97, 0.88, 1][i],
  transform: `scale(${[1, 0.97, 1.02, 0.96, 1.01, 0.98, 0.95, 1.02, 0.97, 1][i]})`,
}));
const BREATHE: Keyframe[] = [
  { opacity: 0.75, transform: "scale(0.97)" },
  { opacity: 1, transform: "scale(1)" },
  { opacity: 0.75, transform: "scale(0.97)" },
];

const SIZES = { sm: 40, md: 64, lg: 112, xl: 180 } as const;

export interface CandleProps {
  flame: number;
  band: CandleBand;
  /** The friend's name for the accessible sentence. */
  name?: string | undefined;
  size?: keyof typeof SIZES | undefined;
  /** Print the band word under the candle (for places with no other label). */
  showLabel?: boolean | undefined;
  /** Hide from assistive tech when a nearby element already says the same thing. */
  decorative?: boolean | undefined;
  className?: string | undefined;
}

export function Candle({ flame, band, name, size = "md", showLabel = false, decorative = false, className }: CandleProps) {
  const { t, lang } = useT();
  const word = lang === "en" ? BAND_WORD[band] : t(CANDLE_LABEL[band]);
  const look = candleLook(flame, band);
  const glow = useRef<HTMLSpanElement>(null);
  const h = SIZES[size];

  useEffect(() => {
    const el = glow.current;
    if (!el || typeof el.animate !== "function") return;
    const tier = currentTier();
    if (tier === "calm" || look.motion === "none" || look.motion === "steady") return;
    const frames = tier === "low" || look.motion === "breathe" ? BREATHE : FLICKER;
    const anim = el.animate(frames, {
      duration: frames === BREATHE ? 2000 : 1700,
      iterations: Infinity,
      easing: frames === BREATHE ? "ease-in-out" : "linear",
      // offset each candle so a shelf of them never pulses in step
      delay: -Math.round((clampFlame(flame) * 37) % 1700),
    });
    return () => anim.cancel();
  }, [look.motion, flame]);

  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : candleName(band, flame, name, BAND_WORD[band])}
      aria-hidden={decorative || undefined}
      data-candle={band}
      className={`relative inline-flex flex-col items-center ${className ?? ""}`}
      style={{ width: h * 0.75 }}
    >
      {/* the light the flame throws: CSS light, never a drawn flame */}
      <span
        ref={glow}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 rounded-full"
        style={{
          width: h * 2.4,
          height: h * 2.4,
          top: -h * 0.7,
          marginLeft: -h * 1.2,
          opacity: look.light,
          background:
            look.wick === "cold"
              ? "radial-gradient(closest-side, color-mix(in oklab, var(--wick) 30%, transparent), transparent)"
              : "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 55%, transparent), color-mix(in oklab, var(--lantern) 18%, transparent) 50%, transparent)",
        }}
      />
      {/* the capture slot (C1 sprite, or the C5 still for the band); height follows the flame */}
      <span aria-hidden="true" className="relative flex items-end" style={{ height: h }}>
        <CandleArt band={band} height={h * (0.45 + 0.55 * look.height)} />
      </span>
      {showLabel ? (
        <span aria-hidden="true" className="relative mt-1 font-hand text-hand leading-none text-bone">
          {word}
        </span>
      ) : null}
    </span>
  );
}

const STILL: Record<CandleBand, keyof typeof CAPTURES | null> = {
  lit: "C5-tall",
  flickering: "C5-lean",
  embers: "C5-glow",
  ghosting: "C5-cold",
};

/**
 * The filmed candle. Lit and flickering candles play the C1 flame sprite (24 frames, `steps()`); the frames are
 * tight cut-outs with a feathered, luminance-keyed alpha (scripts/assets/captures.py), so no rectangle or bokeh shows
 * on any surface. Calm and the low tier hold one frame. Embers and ghosting show their C5 still.
 * Without a capture, the slot is the grey placeholder at the capture's 9:16 ratio.
 */
function CandleArt({ band, height }: { band: CandleBand; height: number }) {
  const sprite = CAPTURES.C1;
  const stillKey = STILL[band];
  const still = stillKey ? (CAPTURES[stillKey] as { webp: string; avif: string } | null) : null;
  const style = { height, width: (height * 9) / 16, transition: "height 600ms var(--motion-ease-out), width 600ms var(--motion-ease-out)" };
  if ((band === "lit" || band === "flickering") && sprite) {
    return (
      <span
        className="candle-sprite block"
        style={{
          ...style,
          backgroundImage: `url(${sprite.src})`,
          backgroundSize: `${sprite.frames * 100}% 100%`,
          ["--frames" as string]: sprite.frames,
        }}
      />
    );
  }
  if (still) {
    return (
      <picture className="block" style={style}>
        <source srcSet={still.avif} type="image/avif" />
        <img src={still.webp} alt="" className="h-full w-full object-contain" />
      </picture>
    );
  }
  return <Placeholder id={band === "ghosting" ? "C5-cold" : "C1"} ratio={9 / 16} style={{ height, transition: style.transition }} />;
}
