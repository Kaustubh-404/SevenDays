"use client";
// Lantern (§17.2.5, ui-brief §5 H3): the one warm light on the ghost landing (/r) and The Haunt. It is the one `Candle`
// in a `LightPool` (ui-brief §3 "Candle is the only candle"); the drawn lantern SVG is retired. Unlit = the cold wick
// in a faint pool. On mount with `ignite`, the flame grows from the wick and the pool widens (600 ms height ease), and
// `onIgnited` fires after 2 s. No static, no flicker burst, no glitch here: the person who was remembered lands
// somewhere calm. Calm tape: the lit state at once and `onIgnited` immediately.
import { useEffect, useState } from "react";
import { useCalm } from "../../lib/use-prefs";
import { Candle } from "../objects/Candle";
import { LightPool } from "../objects/LightPool";
import { candleSize } from "./CandleFlame";

export interface LanternProps {
  /** Width of the lit area in px; the candle is sized from it. Default 160. */
  size?: number | undefined;
  /** Lit (a flame in a warm pool) or unlit (a cold wick). Default true. */
  lit?: boolean | undefined;
  /** Grow the flame on mount. Default true. */
  ignite?: boolean | undefined;
  /** Called when the ignite finishes (immediately under Calm tape). */
  onIgnited?: (() => void) | undefined;
  /** Accessible name. Omit for a decorative lantern. */
  label?: string | undefined;
  className?: string | undefined;
}

export function Lantern({ size = 160, lit = true, ignite = true, onIgnited, label, className }: LanternProps) {
  const [calm] = useCalm();
  // Before the ignite the wick is cold; Calm (or ignite={false}) shows the lit state at once.
  const [caught, setCaught] = useState(!ignite);

  useEffect(() => {
    if (!lit || calm || !ignite) return;
    const raf = window.requestAnimationFrame(() => setCaught(true));
    return () => window.cancelAnimationFrame(raf);
  }, [lit, ignite, calm]);

  useEffect(() => {
    if (!lit) return;
    const t = window.setTimeout(() => onIgnited?.(), ignite && !calm ? 2000 : 0);
    return () => window.clearTimeout(t);
    // onIgnited is a notification; re-running on identity change would re-fire it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lit, ignite, calm]);

  const on = lit && (caught || calm || !ignite);
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };

  return (
    <LightPool
      intensity={on ? 1 : 0.08}
      spread={Math.round(size * 0.35)}
      className={`inline-flex items-end justify-center ${className ?? ""}`}
      style={{ minWidth: Math.min(size, 328), minHeight: size }}
    >
      <span {...a11y} className="inline-flex">
        <Candle flame={on ? 100 : 0} band={on ? "lit" : "ghosting"} size={candleSize(size * 0.85)} decorative />
      </span>
    </LightPool>
  );
}
