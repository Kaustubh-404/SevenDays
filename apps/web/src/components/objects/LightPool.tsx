// LightPool (brief §2.3, §3): the warm world's container. A radial light from --flame-core through --lantern to
// transparent, sized and brightened by a candle's flame (or the TV's glow in the cold world). Light, not an object, so
// CSS is the honest medium. Text inside never dims; only the light does.
import type { CSSProperties, ElementType, ReactNode } from "react";

export interface LightPoolProps {
  /** 0–1: how strong the light is (a candle passes flame / 100). */
  intensity?: number | undefined;
  /** How far the light spills past the content, px. Default 48. */
  spread?: number | undefined;
  children?: ReactNode;
  className?: string | undefined;
  as?: ElementType | undefined;
  style?: CSSProperties | undefined;
}

export function LightPool({ intensity = 1, spread = 48, children, className, as: As = "div", style }: LightPoolProps) {
  const i = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
  return (
    <As
      className={`light-pool ${className ?? ""}`}
      style={{ ["--pool-i" as string]: 0.25 + i * 0.75, ["--pool-spread" as string]: `${spread}px`, ...style }}
    >
      {children}
    </As>
  );
}
