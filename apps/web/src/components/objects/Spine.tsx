// Spine (docs/design/ui-brief.md §3, §6 /haunt): a tape lying flat, spine out. The spine is a capture (W4 crop or
// render): until it lands, a grey placeholder strip (~7.5:1) behind the row, never a drawing. A real paper label holds
// the title in handwriting (or the spine face when `printed`), an optional sticker, and the right end holds a Candle.
// `empty` is a reserved slot ("Reserved for ______", passed in as `title`). Height ≥ 56 px; full width; fine at 360 px.
import type { ReactNode } from "react";
import { Placeholder } from "./Placeholder";

export const SPINE_RATIO = 7.5;

export interface SpineProps {
  /** The name on the label (or "Reserved for ______" when `empty`). */
  title: ReactNode;
  /** Print the title in the spine face instead of handwriting. */
  printed?: boolean | undefined;
  /** A rental sticker on the label (NEW RELEASE, needs you). */
  sticker?: ReactNode | undefined;
  /** A blank, reserved spine: quieter ink, no sticker. */
  empty?: boolean | undefined;
  /** Right end slot: the friend's Candle. */
  children?: ReactNode;
  className?: string | undefined;
}

export function Spine({ title, printed = false, sticker, empty = false, children, className }: SpineProps) {
  return (
    <div data-spine={empty ? "empty" : "tape"} className={`relative flex min-h-14 w-full items-center gap-3 py-2 pl-[6%] pr-3 ${className ?? ""}`}>
      <span aria-hidden="true" className="absolute inset-0">
        <Placeholder id="W4" ratio={SPINE_RATIO} className="h-full w-full shadow-object" style={{ aspectRatio: "auto" }} />
      </span>
      <div className="paper relative flex min-h-10 min-w-0 flex-1 items-center gap-2 px-3 py-1 shadow-[0_1px_0_rgb(0_0_0/0.35)]">
        <span
          className={`min-w-0 flex-1 truncate leading-tight ${printed ? "font-spine text-sm" : "font-hand text-hand"} ${empty ? "text-ink-soft" : "text-ink"}`}
        >
          {title}
        </span>
        {sticker != null && !empty ? <span className="shrink-0">{sticker}</span> : null}
      </div>
      {children != null ? <div className="relative flex shrink-0 items-center">{children}</div> : null}
    </div>
  );
}
