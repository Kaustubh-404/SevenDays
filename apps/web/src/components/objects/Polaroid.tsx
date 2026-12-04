"use client";
// Polaroid (docs/design/ui-brief.md §3, §5 H5): a scanned instant frame (`.polaroid`: the paper-card scan, 2 px radius,
// the contact shadow) with the photo in its window, the caption handwritten in the bottom band and a date-back imprint
// (DSEG7, ember) in the photo's bottom-right corner. It hangs at ±3° from its own seed (flat in Calm). The frame is
// generic: no trade dress. Grain never goes over the photo: the window sits above the frame's texture.
//
// `src` + `alt` render the photo; without `src` the window is the P1 grey placeholder. `children` replaces the window
// contents for callers that manage their own <img> (load/failed states, develop-in); `overlay` floats over the photo
// (a menu, a sticker). Real DOM text only.
import type { CSSProperties, ReactNode } from "react";
import { seedRotation } from "@/lib/fx/seed";
import { Placeholder } from "./Placeholder";

export interface PolaroidProps {
  /** The photo URL. Omit for the P1 placeholder. */
  src?: string | undefined;
  /** The author's description of the photo (required; FR-A11Y image alt rule). */
  alt: string;
  /** Handwritten caption in the bottom band. */
  caption?: ReactNode | undefined;
  /** The date-back imprint, already formatted (e.g. "▶ 03 DEC 2026"). Decorative: the real date is elsewhere. */
  date?: string | undefined;
  /** Stable id for the ±3° tilt. */
  seed: string;
  /** A state sticker over the print (NEW RELEASE). */
  sticker?: ReactNode | undefined;
  /** Floats over the photo's top-right corner (e.g. an overflow menu). */
  overlay?: ReactNode | undefined;
  /** Replaces the window contents (the caller's own <img> or missing-image state). */
  children?: ReactNode | undefined;
  /** Hang straight (no tilt). */
  flat?: boolean | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
}

export function Polaroid({ src, alt, caption, date, seed, sticker, overlay, children, flat, className, style }: PolaroidProps) {
  const tilt = flat ? 0 : seedRotation(seed, 3);
  return (
    <figure
      data-polaroid={seed}
      className={`polaroid relative m-0 rotate-(--tilt) transition-[rotate] duration-200 calm:rotate-0 ${className ?? ""}`}
      style={{ "--tilt": `${tilt}deg`, ...style } as CSSProperties}
    >
      <div className="polaroid-photo relative overflow-hidden">
        {children ??
          (src ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs; no optimiser
            <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />
          ) : (
            <span role="img" aria-label={alt} className="block size-full">
              <Placeholder id="P1" ratio={1} className="size-full" />
            </span>
          ))}
        {date ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-2 font-clock text-xs leading-none text-ember"
          >
            {date}
          </span>
        ) : null}
        {overlay ? <div className="absolute right-1 top-1">{overlay}</div> : null}
      </div>
      {caption ? <figcaption className="polaroid-caption font-hand">{caption}</figcaption> : null}
      {sticker ? <div className="pointer-events-none absolute -right-2 -top-2">{sticker}</div> : null}
    </figure>
  );
}
