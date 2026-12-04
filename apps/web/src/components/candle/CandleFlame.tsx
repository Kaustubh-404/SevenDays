"use client";
// CandleFlame: the legacy name for a bare candle. It delegates to the one `Candle` (components/objects/Candle.tsx,
// ui-brief §3 "Candle is the only candle"): height = flame/100 eased over 600 ms, the band drives the light, Calm holds
// a static frame. The drawn SVG candle is retired. Colour is never the only signal: pair it with CandleBadge (the band
// word) or pass `label` so the candle itself is announced.
import type { CandleState } from "@sd/contracts";
import { Candle } from "../objects/Candle";

/** The four candle bands (contract enum CANDLE_STATES). */
export type CandleBand = CandleState;

export const BAND_COLOR: Record<CandleBand, string> = {
  lit: "var(--candle-lit)",
  flickering: "var(--candle-flicker)",
  embers: "var(--candle-embers)",
  ghosting: "var(--candle-ghost)",
};

export const BAND_LABEL: Record<CandleBand, string> = {
  lit: "Lit",
  flickering: "Flickering",
  embers: "Embers",
  ghosting: "Ghosting",
};

export interface CandleFlameProps {
  /** 0–100. The flame's height is flame/100 of its full height. */
  flame: number;
  band: CandleBand;
  /** Rendered height in px, snapped to the Candle sizes (40, 64, 112, 180). Default 48. */
  size?: number | undefined;
  /** Accessible name, e.g. "Candle with Kavya: flickering, 52 of 100". Omit when a visible label exists. */
  label?: string | undefined;
  className?: string | undefined;
}

export function clampFlame(flame: number): number {
  return Number.isFinite(flame) ? Math.max(0, Math.min(100, flame)) : 0;
}

/** Pixel height → the nearest Candle size. */
export function candleSize(px: number): "sm" | "md" | "lg" | "xl" {
  return px < 52 ? "sm" : px < 88 ? "md" : px < 146 ? "lg" : "xl";
}

export function CandleFlame({ flame, band, size = 48, label, className }: CandleFlameProps) {
  const candle = <Candle flame={clampFlame(flame)} band={band} size={candleSize(size)} decorative />;
  return label ? (
    <span role="img" aria-label={label} className={`inline-flex ${className ?? ""}`}>
      {candle}
    </span>
  ) : (
    <span aria-hidden="true" className={`inline-flex ${className ?? ""}`}>
      {candle}
    </span>
  );
}
