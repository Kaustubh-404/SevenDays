// Reel (docs/design/ui-brief.md §3, H7): the Spread's host. A square with the top-down tape-reel capture behind a slot
// for the canvas. The reel is a render or photo (X-reel): until it lands, a round grey placeholder, never a drawn reel.
// `stamp` is a corner slot for the demo reel's SCREENER COPY stamp.
import type { ReactNode } from "react";
import { Placeholder } from "./Placeholder";

export interface ReelProps {
  /** The canvas (or the list fallback) drawn over the reel. */
  children?: ReactNode;
  /** Corner slot, top right (SCREENER COPY on the demo reel). */
  stamp?: ReactNode | undefined;
  /** Accessible name; makes the reel a labelled region. */
  label?: string | undefined;
  className?: string | undefined;
}

export function Reel({ children, stamp, label, className }: ReelProps) {
  return (
    <div
      role={label ? "region" : undefined}
      aria-label={label}
      className={`relative aspect-square w-full ${className ?? ""}`}
    >
      <span aria-hidden="true" className="absolute inset-0">
        <Placeholder id="X-reel" ratio={1} round className="h-full w-full" />
      </span>
      <div className="absolute inset-0">{children}</div>
      {stamp != null ? <div className="absolute right-2 top-2 z-[1]">{stamp}</div> : null}
    </div>
  );
}
