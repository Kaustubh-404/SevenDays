"use client";
// Cassette (docs/design/ui-brief.md §3, H1, H2): the tape with a LIVE label. The cassette body is a capture (V1 or the
// Blender render): until it lands it's the grey V1 placeholder at 1.6:1, never a drawing. Over it, where the label
// sticker sits, is real paper (`.paper`) holding real DOM text in handwriting.
//
// - `state` slides it into the deck for H1 (out / half / in = translateY 0 / 28 / 56 px, 180 ms). Calm: no transition.
// - `struck` draws a hand-drawn strike over the printed sub-label (stroke-dashoffset, 250 ms); `writeIn` reveals a
//   handwritten line left → right (clip-path, 300 ms). Both animate only when they change after mount; Calm and
//   first paint show them instantly.
// - `children` is an overlay slot over the whole tape (a Candle, a Stamp).
// `BlankLabel` is a full-width blank label (ruled paper) that wraps an input: "name your ghost" writes ON the label.
// The old decorative SVG cassette in components/tape/Cassette.tsx stays for LiftSequence until it is retired.
import { useEffect, useRef, type ReactNode } from "react";
import { Placeholder } from "./Placeholder";
import { CAPTURES } from "@/lib/captures";

export type CassetteState = "out" | "half" | "in";

/** H1 insert travel per state, px (pure). */
export const CASSETTE_TRAVEL: Record<CassetteState, number> = { out: 0, half: 28, in: 56 };
export const CASSETTE_SLIDE_MS = 180;
export const STRIKE_MS = 250;
export const WRITE_IN_MS = 300;

const SIZE = {
  sm: "w-full max-w-[200px]",
  md: "w-full max-w-[280px]",
  lg: "w-full max-w-[328px] sm:max-w-[420px]",
} as const;

const isCalm = () => typeof document !== "undefined" && document.documentElement.classList.contains("calm");

export interface CassetteProps {
  /** The handwritten title on the label. */
  label: ReactNode;
  /** The printed line under it ("CURSED · 7 DAYS"), in the spine face. */
  subLabel?: ReactNode | undefined;
  /** Strike the printed line through by hand. */
  struck?: boolean | undefined;
  /** A handwritten line that writes in after the strike ("rewound with love ✓"). */
  writeIn?: ReactNode | undefined;
  /** Insert position for H1. Default "out". */
  state?: CassetteState | undefined;
  size?: keyof typeof SIZE | undefined;
  /** Only the label slip, no tape body: used where the V1 photo would sit alone in a dark frame (the lift) until the
   * capture lands. The slip carries the frame. */
  bare?: boolean | undefined;
  /** Overlay slot (Candle, Stamp), positioned by the caller inside the tape's box. */
  children?: ReactNode;
  className?: string | undefined;
}

export function Cassette({ label, subLabel, struck = false, writeIn, state = "out", size = "md", bare = false, children, className }: CassetteProps) {
  const strike = useRef<SVGPathElement>(null);
  const write = useRef<HTMLSpanElement>(null);
  const prevStruck = useRef(struck);
  const hadWriteIn = useRef(writeIn != null);
  const hasWriteIn = writeIn != null;

  useEffect(() => {
    const was = prevStruck.current;
    prevStruck.current = struck;
    const el = strike.current;
    if (!struck || was || !el || typeof el.animate !== "function" || isCalm()) return;
    const a = el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: STRIKE_MS,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    });
    return () => a.cancel();
  }, [struck]);

  useEffect(() => {
    const had = hadWriteIn.current;
    hadWriteIn.current = hasWriteIn;
    const el = write.current;
    if (!hasWriteIn || had || !el || typeof el.animate !== "function" || isCalm()) return;
    const a = el.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
      duration: WRITE_IN_MS,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    });
    return () => a.cancel();
  }, [hasWriteIn]);

  return (
    <div
      data-cassette={state}
      className={`relative transition-transform duration-[180ms] ease-out calm:transition-none ${SIZE[size]} ${className ?? ""}`}
      style={{ transform: `translateY(${CASSETTE_TRAVEL[state]}px)` }}
    >
      {bare ? null : CAPTURES.V1 ? (
        <picture className="block w-full">
          <source srcSet={CAPTURES.V1.avif} type="image/avif" />
          <img src={CAPTURES.V1.webp} alt="" className="block w-full drop-shadow-[0_14px_14px_rgb(0_0_0/0.6)]" style={{ aspectRatio: "1.6" }} decoding="async" />
        </picture>
      ) : (
        <Placeholder id="V1" ratio={1.6} className="w-full shadow-object" />
      )}
      {/* the label sticker: real paper, real text */}
      <div
        className={
          bare
            ? "paper relative flex min-h-16 -rotate-1 flex-col justify-center gap-0.5 px-4 py-3"
            : "paper absolute left-[10%] right-[10%] top-[12%] flex min-h-[34%] flex-col justify-center gap-0.5 px-3 py-1 shadow-[0_1px_0_rgb(0_0_0/0.35)]"
        }
      >
        <span className="block truncate font-hand text-hand leading-tight text-ink">{label}</span>
        {subLabel != null ? (
          <span className="relative inline-block self-start font-spine text-xs text-ink-soft">
            {subLabel}
            {/* the strike: an ink line (allowed: ink, not an object) */}
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 100 16"
              preserveAspectRatio="none"
              className="pointer-events-none absolute -inset-x-1 top-1/2 h-3 -translate-y-1/2 overflow-visible"
              style={{ visibility: struck ? "visible" : "hidden" }}
            >
              <path
                ref={strike}
                d="M1 10 C 18 6, 34 11, 52 7 S 84 9, 99 5"
                pathLength={1}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={2}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                style={{ strokeDasharray: 1, strokeDashoffset: struck ? 0 : 1 }}
              />
            </svg>
            {struck ? <span className="sr-only"> (crossed out)</span> : null}
          </span>
        ) : null}
        {hasWriteIn ? (
          <span ref={write} className="block font-hand text-hand leading-tight text-stamp-blue">
            {writeIn}
          </span>
        ) : null}
      </div>
      {children != null ? <div className="absolute inset-0">{children}</div> : null}
    </div>
  );
}

/** Class for an input written ON a BlankLabel: handwriting on the ruled line, no box of its own. */
export const BLANK_LABEL_INPUT =
  "block w-full min-h-11 bg-transparent px-0 py-1 font-hand text-hand text-ink outline-offset-4 placeholder:text-ink-soft";

export interface BlankLabelProps {
  /** The input (or anything written on the label). Use BLANK_LABEL_INPUT for the input's classes. */
  children: ReactNode;
  /** A printed line at the top of the label ("TITLE", "FOR"), in the spine face. Use a <label> for inputs. */
  heading?: ReactNode | undefined;
  /** Something printed or stuck on the right end of the label (e.g. the "stays on this phone" padlock sticker). */
  aside?: ReactNode | undefined;
  className?: string | undefined;
}

/** A full-width blank cassette label: ruled paper that IS the field container. */
export function BlankLabel({ children, heading, aside, className }: BlankLabelProps) {
  return (
    <div className={`paper ruled on-paper w-full px-4 pb-3 pt-2 ${className ?? ""}`}>
      {heading != null ? <div className="font-spine text-xs text-ink-soft">{heading}</div> : null}
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">{children}</div>
        {aside != null ? <div className="shrink-0">{aside}</div> : null}
      </div>
    </div>
  );
}
