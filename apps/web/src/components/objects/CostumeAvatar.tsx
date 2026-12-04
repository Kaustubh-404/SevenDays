"use client";
// CostumeAvatar (docs/design/ui-brief.md §3): the S4 paper-cut costume silhouette on a disc of warm paper, or the
// player's own photo when they chose one (self and bonds only). The silhouette is a capture used as a CSS mask over
// ink; until it lands (no COSTUME_ART entry) the disc holds a round grey Placeholder. Never a drawn costume.
//
// `ghosting` renders the candle band as translucency (FR-CANDLE-007): Ghosting = 45% opacity + 2 px blur + a faint
// ±2 px drift over 6 s. Band changes ease over 1.2 s; relighting from Ghosting plays a 900 ms re-materialise. Under
// Calm there is no drift and no re-materialise (the global `animate-*` kill-switch), and the opacity swaps instantly.
import type { CandleState, CostumeId } from "@sd/contracts";
import { COSTUME_NAMES } from "@sd/contracts/costumes";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Placeholder } from "./Placeholder";
import { COSTUME_ART } from "./ShadowPuppet";

export interface CostumeAvatarProps {
  costumeId: CostumeId;
  /** Square size in px. Default 48. */
  size?: number | undefined;
  /** Candle band → translucency. Omit (or "lit") for a solid avatar. */
  ghosting?: CandleState | undefined;
  /** Signed photo URL (self and bonds only). Falls back to the costume if it fails to load. */
  photoUrl?: string | null | undefined;
  /** Used for the default alt text: "{handle}'s costume: {costume}". */
  handle?: string | undefined;
  /** Override the alt text. Pass "" when a visible name sits right next to the avatar. */
  alt?: string | undefined;
  className?: string | undefined;
}

const BAND_STYLE: Record<CandleState, { opacity: number; blur: number }> = {
  lit: { opacity: 1, blur: 0 },
  flickering: { opacity: 0.92, blur: 0 },
  embers: { opacity: 0.72, blur: 0 },
  ghosting: { opacity: 0.45, blur: 2 },
};

/** "{handle}'s costume: {costume}" (or "Costume: {costume}" without a handle). */
export function costumeAlt(costumeId: CostumeId, handle?: string): string {
  const name = COSTUME_NAMES[costumeId];
  return handle ? `${handle}'s costume: ${name}` : `Costume: ${name}`;
}

export function CostumeAvatar({ costumeId, size = 48, ghosting = "lit", photoUrl, handle, alt, className }: CostumeAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl;
  const [rematerialise, setRematerialise] = useState(false);
  const prevBand = useRef<CandleState>(ghosting);

  useEffect(() => {
    const was = prevBand.current;
    prevBand.current = ghosting;
    if (was === "ghosting" && ghosting !== "ghosting") {
      setRematerialise(true);
      const t = window.setTimeout(() => setRematerialise(false), 900);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [ghosting]);

  const label = alt ?? (showPhoto ? (handle ? `${handle}'s photo` : "Profile photo") : costumeAlt(costumeId, handle));
  const band = BAND_STYLE[ghosting];
  const style: CSSProperties = {
    width: size,
    height: size,
    opacity: band.opacity,
    filter: band.blur ? `blur(${band.blur}px)` : "none",
  };
  const motionClass = rematerialise ? "animate-rematerialise" : ghosting === "ghosting" ? "animate-drift" : "";
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  const art = COSTUME_ART[costumeId];

  return (
    <span
      {...a11y}
      data-band={ghosting}
      data-costume={costumeId}
      className={`relative inline-block shrink-0 overflow-hidden rounded-full transition-[opacity,filter] duration-(--dur-ghost-fade) ease-out calm:transition-none ${
        showPhoto ? "bg-surface-2" : "paper"
      } ${motionClass} ${className ?? ""}`}
      style={style}
    >
      {showPhoto && photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs; no optimiser
        <img
          src={photoUrl}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(photoUrl)}
        />
      ) : art ? (
        <span
          aria-hidden="true"
          className="absolute inset-[10%] bg-ink"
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
        <span aria-hidden="true" className="absolute inset-[14%]">
          <Placeholder id={`S4-${costumeId}`} ratio={1} round className="size-full" />
        </span>
      )}
    </span>
  );
}
