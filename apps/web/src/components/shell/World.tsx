// The world wrapper (docs/design/ui-brief.md §1): sets --temp and data-world for everything inside it, paints the
// void, and adds the world's one fixed texture layer (scanlines + vignette when cold, film grain when warm).
// AppChrome wraps every route with the route's world; /curse nests a second <World> per step, and H2 animates
// --temp itself (it is a registered <number>, so it transitions).
import type { CSSProperties, ReactNode } from "react";
import { worldOf } from "@/lib/world";

export interface WorldProps {
  temp: number;
  children: ReactNode;
  /** Transition --temp over this many ms (H2 uses 400). 0 = instant. */
  transitionMs?: number | undefined;
  className?: string | undefined;
  /** Paint the void and the texture layer (default). Off for nested worlds that only retint. */
  paint?: boolean | undefined;
}

export function World({ temp, children, transitionMs = 0, className, paint = true }: WorldProps) {
  const world = worldOf(temp);
  const style = {
    "--temp": temp,
    transition: transitionMs ? `--temp ${transitionMs}ms var(--motion-ease-in-out)` : undefined,
  } as CSSProperties;
  const texture = !paint ? "" : world === "warm" ? "grain-void" : "crt-room";
  return (
    <div
      data-world={world}
      style={style}
      className={`${paint ? "min-h-dvh bg-void text-bone" : ""} ${texture} ${className ?? ""}`}
    >
      {children}
    </div>
  );
}
