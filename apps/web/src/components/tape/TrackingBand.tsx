"use client";
// Tracking band (§17.6): a band 12% of the tape's height with a slight horizontal smear, sweeping
// once every 5 s; a faster single sweep on events. Its brightness lift stays under 10% (flash
// safety). Off under Calm tape / reduced motion. Bursts must be gated by the FlashLimiter.
import type { CSSProperties } from "react";

export interface TrackingBandProps {
  /** Increment to trigger one fast sweep (already admitted by the FlashLimiter). */
  burstKey?: number;
  /** Keep the slow continuous sweep (high tier). Off = bursts only (H1 sweeps once). Default true. */
  continuous?: boolean;
  className?: string;
}

const bandStyle: CSSProperties = {
  height: "var(--vhs-band-height)",
  // Thin bright/dark striations + a soft edge; peak lift ≈ 7% so luminance change stays < 10%.
  backgroundImage:
    "linear-gradient(to bottom, transparent, rgb(237 230 214 / 0.05) 30%, rgb(237 230 214 / 0.07) 50%, rgb(237 230 214 / 0.05) 70%, transparent)," +
    "repeating-linear-gradient(to right, transparent 0 7px, rgb(237 230 214 / 0.04) 7px 9px, transparent 9px 23px)",
  backdropFilter: "blur(0.6px)",
  WebkitBackdropFilter: "blur(0.6px)",
  willChange: "transform",
};

export function TrackingBand({ burstKey = 0, continuous = true, className }: TrackingBandProps) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden calm:hidden ${className ?? ""}`}>
      {continuous ? <div className="absolute inset-x-[-2%] top-0 animate-band" style={bandStyle} /> : null}
      {burstKey > 0 ? (
        // Keyed remount restarts the one-shot fast sweep.
        <div key={burstKey} className="absolute inset-x-[-3%] top-0 animate-band-fast" style={bandStyle} />
      ) : null}
    </div>
  );
}

/** Head-switching noise: the jittery bottom 4% of a VHS frame. Off in calm mode. */
export function HeadSwitchNoise({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 bottom-0 calm:hidden ${className ?? ""}`}
      style={{
        height: "var(--vhs-head-switch-height)",
        backgroundImage:
          "repeating-linear-gradient(to right, rgb(237 230 214 / 0.10) 0 3px, transparent 3px 11px, rgb(11 10 15 / 0.35) 11px 14px, transparent 14px 19px)",
        transform: "translateX(-1.5%) skewX(-8deg)",
      }}
    />
  );
}
