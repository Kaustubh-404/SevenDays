"use client";
// ShadowPuppet (docs/design/ui-brief.md §3, §5 H4): the friend's S4 paper-cut costume silhouette, thrown 2.5× onto the
// wall behind their candle. The flame sets how present the shadow is: flame 100 → blur 2 px, opacity 0.6; flame 0 →
// blur 6 px, opacity 0.15 (a relight sharpens it, H4). It wobbles ≤ 2 px with a flickering candle (WAAPI translate,
// compositor-only); Calm and the low tier hold it still, and Calm swaps instantly.
//
// The silhouette is a capture (S4 SVG cut-outs), used as a CSS mask over a dark fill. Until a costume's capture lands
// it has no entry in COSTUME_ART and the slot is a grey Placeholder cut to 3:4. Always decorative (aria-hidden): the
// candle next to it carries the accessible sentence.
import { useEffect, useRef } from "react";
import type { CostumeId } from "@sd/contracts";
import { type CandleBand, clampFlame } from "./Candle";
import { currentTier } from "@/lib/tier";
import { Placeholder } from "./Placeholder";
import { CAPTURES } from "@/lib/captures";

/**
 * S4 silhouette captures per costume (`/costumes/<costumeId>.svg`). Empty until the scans land (P3 fills it); a
 * costume without an entry renders its Placeholder. Shared with CostumeAvatar.
 */
export const COSTUME_ART: Partial<Record<CostumeId, string>> = CAPTURES.S4;

/** Pure: how the shadow looks at a flame value (0–100). Linear between the two ends; out-of-range values clamp. */
export function puppetLook(flame: number): { blur: number; opacity: number } {
  const h = clampFlame(flame) / 100;
  return {
    blur: Math.round((6 - 4 * h) * 100) / 100,
    opacity: Math.round((0.15 + 0.45 * h) * 1000) / 1000,
  };
}

/** Baked-noise wobble, ≤ 2 px either way (translate only). */
const WOBBLE: Keyframe[] = [0, 0.17, 0.31, 0.46, 0.6, 0.74, 0.88, 1].map((offset, i) => ({
  offset,
  transform: `translate(${[0, 1.2, -0.8, 2, -1.5, 0.6, -2, 0][i]}px, ${[0, -0.6, 0.4, -1, 0.8, -0.4, 0.5, 0][i]}px)`,
}));

export interface ShadowPuppetProps {
  costumeId: CostumeId;
  /** 0–100, the bond's flame. */
  flame: number;
  /** The candle band; only a flickering candle makes the shadow wobble. */
  band?: CandleBand | undefined;
  /** The height of the thing it stands behind (the candle or avatar), px. The shadow is 2.5× that. Default 64. */
  size?: number | undefined;
  className?: string | undefined;
}

export function ShadowPuppet({ costumeId, flame, band = "lit", size = 64, className }: ShadowPuppetProps) {
  const look = puppetLook(flame);
  const wobble = useRef<HTMLSpanElement>(null);
  const art = COSTUME_ART[costumeId];
  const height = size * 2.5;

  useEffect(() => {
    const el = wobble.current;
    if (!el || typeof el.animate !== "function" || band !== "flickering") return;
    const tier = currentTier();
    if (tier === "calm" || tier === "low") return;
    const anim = el.animate(WOBBLE, {
      duration: 1700,
      iterations: Infinity,
      easing: "linear",
      // the same offset as the candle's flicker, so the shadow moves with its own flame
      delay: -Math.round((clampFlame(flame) * 37) % 1700),
    });
    return () => anim.cancel();
  }, [band, flame]);

  return (
    <span
      aria-hidden="true"
      data-puppet={costumeId}
      className={`pointer-events-none block transition-[opacity,filter] duration-600 ease-out calm:transition-none ${className ?? ""}`}
      style={{ height, width: height * 0.75, opacity: look.opacity, filter: `blur(${look.blur}px)` }}
    >
      <span ref={wobble} className="block size-full">
        {art ? (
          <span
            className="block size-full bg-ink"
            style={{
              maskImage: `url(${art})`,
              WebkitMaskImage: `url(${art})`,
              maskSize: "contain",
              WebkitMaskSize: "contain",
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
              maskPosition: "center bottom",
              WebkitMaskPosition: "center bottom",
            }}
          />
        ) : (
          <Placeholder id={`S4-${costumeId}`} ratio={3 / 4} className="size-full" />
        )}
      </span>
    </span>
  );
}
