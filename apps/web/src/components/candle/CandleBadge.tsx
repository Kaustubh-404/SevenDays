"use client";
// CandleBadge: candle state as a small `Candle` plus the band WORD, never colour alone (§17.4, §17.9). No visible number
// (ui-brief §6 /haunt, §8.3 "No 'Lit 86'"): the flame is the status, and the value lives only in the screen-reader
// sentence, "Candle with Kavya: flickering, 62 of 100" (FR-CANDLE-008). Plain text on the void: no pill, no border.
import { Flame, FlameKindling, Ghost, Sparkle, type LucideIcon } from "@/components/shared/icons";
import { CANDLE_LABEL } from "@sd/copy";
import { useT } from "@/lib/i18n";
import { Candle } from "../objects/Candle";
import { BAND_LABEL, type CandleBand, clampFlame } from "./CandleFlame";

/** Lucide icons per band (kept for callers that list bands in menus). The badge itself shows the Candle. */
export const BAND_ICON: Record<CandleBand, LucideIcon> = {
  lit: Flame,
  flickering: FlameKindling,
  embers: Sparkle,
  ghosting: Ghost,
};

export interface CandleBadgeProps {
  band: CandleBand;
  flame: number;
  /** The friend's display name or handle, for the screen-reader sentence. */
  name?: string | undefined;
  /** Kept for compatibility. The number is never shown; it is always in the screen-reader sentence. */
  showValue?: boolean | undefined;
  /** Kept for compatibility. The badge always shows its small Candle. */
  showFlame?: boolean | undefined;
  size?: "sm" | "md" | undefined;
  className?: string | undefined;
}

export function candleSentence(band: CandleBand, flame: number, name?: string): string {
  // the UI shows floor(flame_now) (§8.6)
  const value = Math.floor(clampFlame(flame));
  const state = BAND_LABEL[band].toLowerCase();
  return name ? `Candle with ${name}: ${state}, ${value} of 100` : `Candle: ${state}, ${value} of 100`;
}

export function CandleBadge({ band, flame, name, size = "md", className }: CandleBadgeProps) {
  const { t, lang } = useT();
  const label = lang === "en" ? BAND_LABEL[band] : t(CANDLE_LABEL[band]);
  return (
    <span
      data-candle-badge={band}
      className={`inline-flex items-end gap-2 text-bone ${size === "sm" ? "text-sm" : "text-base"} ${className ?? ""}`}
    >
      <span className="sr-only">{candleSentence(band, flame, name)}</span>
      <Candle flame={clampFlame(flame)} band={band} size="sm" decorative />
      <span aria-hidden="true" className="font-semibold leading-tight">
        {label}
      </span>
    </span>
  );
}
