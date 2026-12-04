// The grey placeholder (docs/design/ui-brief.md §0.1): a capture that hasn't landed yet. A flat neutral rectangle cut
// to the capture's final aspect ratio, never a drawing. In development it prints the asset ID (C1, S3-slip, …) so the
// gap is obvious; in production it is silent. Every slot that uses it is listed in ASSETS.md.
import type { CSSProperties } from "react";

export interface PlaceholderProps {
  /** SHOOT_LIST / ASSETS.md id, e.g. "C1", "R1", "S4-pumpkin_head". */
  id: string;
  /** width / height, e.g. 9 / 16. */
  ratio: number;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  /** Round (avatars are discs of paper). */
  round?: boolean | undefined;
}

const SHOW_ID = process.env.NODE_ENV !== "production";

export function Placeholder({ id, ratio, className, style, round }: PlaceholderProps) {
  return (
    <span
      aria-hidden="true"
      data-placeholder={id}
      className={`placeholder-slot relative block overflow-hidden ${round ? "rounded-full" : "rounded-photo"} ${className ?? ""}`}
      style={{ aspectRatio: String(ratio), ...style }}
    >
      {SHOW_ID ? (
        <span className="absolute left-1 top-1 font-spine text-xs text-bone-dim/80">{id}</span>
      ) : null}
    </span>
  );
}
