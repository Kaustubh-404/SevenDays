// The one icon component (docs/design/ui-brief.md §2.3): a <use> into public/icons/sprite.svg (Phosphor duotone +
// Pixelarticons transport glyphs, built by scripts/assets/icons.mjs). One stroke weight everywhere; decorative by
// default. Pass `label` to make it a meaningful image.
import type { CSSProperties, SVGProps } from "react";
import type { IconName } from "./icon-names";

export type { IconName } from "./icon-names";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name" | "children"> {
  name: IconName;
  /** Pixel size (width = height). Default 1em via CSS when className sets size-*; else 20. */
  size?: number | string;
  /** Accessible name; without it the icon is aria-hidden. */
  label?: string;
  /** Ignored: kept so call sites that passed Lucide's strokeWidth still type-check. One weight everywhere. */
  strokeWidth?: number | string;
}

export function Icon({ name, size, label, className, style, strokeWidth: _sw, ...rest }: IconProps) {
  const dim = size ?? (className && /\bsize-/.test(className) ? undefined : 20);
  return (
    <svg
      width={dim}
      height={dim}
      viewBox={name.startsWith("tr-") ? "0 0 24 24" : "0 0 256 256"}
      fill="currentColor"
      focusable="false"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-block shrink-0 ${className ?? ""}`}
      style={style as CSSProperties}
      {...rest}
    >
      <use href={`/icons/sprite.svg#${name}`} />
    </svg>
  );
}
