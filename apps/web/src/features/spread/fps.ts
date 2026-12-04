// The Spread's frame budget per device tier (brief §4, §5 H7 "Performance"; UI-H7-06). Pure.
// low:  at most 30 fps, and no idle animation (redraw on change only).
// calm: no idle animation (redraw on change only); flights are instant anyway.
// mid / high: the display rate; idle flicker runs at ~20 fps.
import type { Tier } from "@/lib/tier";

/** The smallest gap between two drawn frames (ms). */
export function minFrameMs(tier: Tier): number {
  return tier === "low" ? 1000 / 30 : 0;
}

/** Whether idle effects (static flicker, the "your candle" breathe) keep the canvas redrawing. */
export function idleAnimates(tier: Tier): boolean {
  return tier === "high" || tier === "mid";
}

/** The most frames a canvas with this budget draws in `ms` milliseconds of continuous motion. */
export function maxFrames(tier: Tier, ms: number, displayHz = 60): number {
  const gap = Math.max(minFrameMs(tier), 1000 / displayHz);
  return Math.floor(Math.max(0, ms) / gap) + 1;
}
