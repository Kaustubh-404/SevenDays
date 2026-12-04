"use client";
// CRT static (§17.6, brief §4 tiers): a 160×90 canvas upscaled with `image-rendering: pixelated`. Eight frames are
// baked once and cycled (no per-frame noise generation): 15 fps on the high tier, 12 fps on mid, one still frame on
// low. Calm tape / reduced motion → one static grain frame, never animated. Pauses when the tab is hidden or the canvas
// scrolls out of view. Cold world only: warm routes never mount it.
import { useEffect, useRef } from "react";
import { currentTier } from "../../lib/tier";
import { useCalm } from "../../lib/use-prefs";

export interface NoiseCanvasProps {
  /** Frames per second, clamped to 12–15. */
  fps?: number;
  /** Overall opacity of the static (0–1). Default 0.16: texture, not a wall of snow. */
  opacity?: number;
  /** Static density multiplier (0–1); LiftSequence fades it to 0. */
  density?: number;
  /** Portrait tapes use a 90×160 buffer (same pixel count) so pixels stay square. */
  portrait?: boolean;
  /** Force-pause (e.g. while the tape is stopped). */
  paused?: boolean;
  /** Override calm detection (defaults to the Calm tape preference). */
  calm?: boolean;
  className?: string;
}

const W = 160;
const H = 90;

const BAKED = 8;

function bake(ctx: CanvasRenderingContext2D, w: number, h: number): ImageData[] {
  const frames: ImageData[] = [];
  for (let f = 0; f < BAKED; f++) {
    const img = ctx.createImageData(w, h);
    fill(img, f * 11);
    frames.push(img);
  }
  return frames;
}

function fill(img: ImageData, frame: number): void {
  const d = img.data;
  // A faint drifting horizontal line keeps the static from looking like plain white noise.
  const rollRow = Math.floor((frame * 3) % img.height);
  for (let y = 0; y < img.height; y++) {
    const rowBoost = Math.abs(y - rollRow) < 2 ? 40 : 0;
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const v = Math.min(255, ((Math.random() * 255) | 0) + rowBoost);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
}

export function NoiseCanvas({
  fps = 14,
  opacity = 0.16,
  density = 1,
  portrait = false,
  paused = false,
  calm: calmOverride,
  className,
}: NoiseCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [calmPref] = useCalm();
  const calm = calmOverride ?? calmPref;
  const width = portrait ? H : W;
  const height = portrait ? W : H;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const frames = bake(ctx, width, height);
    let frame = 0;
    ctx.putImageData(frames[0]!, 0, 0);
    const tier = currentTier();
    if (calm || paused || tier === "low" || tier === "calm") return; // one still frame only

    const interval = 1000 / (tier === "high" ? Math.min(15, Math.max(12, fps)) : 12);
    let raf = 0;
    let last = 0;
    let visible = document.visibilityState !== "hidden";
    let onScreen = true;

    const tick = (now: number) => {
      raf = 0;
      if (!visible || !onScreen) return;
      if (now - last >= interval) {
        last = now;
        frame = (frame + 1) % BAKED;
        ctx.putImageData(frames[frame]!, 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!raf && visible && onScreen) raf = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      visible = document.visibilityState !== "hidden";
      kick();
    };
    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => {
            onScreen = entries.some((e) => e.isIntersecting);
            kick();
          })
        : null;
    io?.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);
    kick();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [calm, paused, fps, width, height]);

  const shown = Math.max(0, Math.min(1, opacity * Math.max(0, Math.min(1, density))));
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      aria-hidden="true"
      className={`pixelated pointer-events-none absolute inset-0 h-full w-full mix-blend-screen ${className ?? ""}`}
      style={{ opacity: shown, transition: "opacity 600ms linear" }}
    />
  );
}
