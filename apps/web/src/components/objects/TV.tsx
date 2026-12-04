"use client";
// TV (docs/design/ui-brief.md §3, H1, H2): a bezel-masked screen. Children (static canvas, OSD, captions) render inside
// the 18 px screen; a static glass glare (light, so CSS is honest) sits on top. The bezel is a capture (R1 crop or the
// Poly Haven render): until it lands the area around the screen is the cold surface, or the `R1-tv` placeholder with
// `bezel="placeholder"`. Never a drawn TV.
//
// Power-off (H2, 0–500 ms): the picture collapses to a line (scaleY → 0.004, 175 ms), the line pulls to the centre
// (scaleX → 0.02, 125 ms), a dot holds (100 ms) and fades (100 ms). WAAPI on transform/opacity only. Calm: a 300 ms
// opacity fade. Trigger it with the `poweredOff` prop (fires `onPoweredOff` when done) or the `powerOff()` handle.
import { useEffect, useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from "react";
import { haptic } from "@/lib/fx/haptics";
import { sound } from "@/lib/sound";
import { Placeholder } from "./Placeholder";

export interface PowerOffStep {
  /** Start, ms from the tap. */
  at: number;
  /** Duration, ms. */
  ms: number;
  /** Where the picture is at the end of the step. */
  scaleX: number;
  scaleY: number;
  opacity: number;
  easing: string;
}

/** H2's CRT power-off, step by step (pure; the keyframes are derived from it). Total 500 ms. */
export const POWER_OFF_STEPS: readonly PowerOffStep[] = [
  { at: 0, ms: 175, scaleX: 1, scaleY: 0.004, opacity: 1, easing: "cubic-bezier(0.55, 0, 1, 0.45)" }, // collapse to a line
  { at: 175, ms: 125, scaleX: 0.02, scaleY: 0.004, opacity: 1, easing: "cubic-bezier(0.77, 0, 0.175, 1)" }, // pull to the centre
  { at: 300, ms: 100, scaleX: 0.02, scaleY: 0.004, opacity: 1, easing: "linear" }, // the dot holds
  { at: 400, ms: 100, scaleX: 0.02, scaleY: 0.004, opacity: 0, easing: "ease-out" }, // and fades
];

export const POWER_OFF_MS = POWER_OFF_STEPS.reduce((end, s) => Math.max(end, s.at + s.ms), 0);
export const POWER_OFF_CALM_MS = 300;

/** WAAPI keyframes for the power-off (pure). Each keyframe's easing applies to the segment that follows it. */
export function powerOffKeyframes(steps: readonly PowerOffStep[] = POWER_OFF_STEPS): Keyframe[] {
  const total = steps.reduce((end, s) => Math.max(end, s.at + s.ms), 0) || 1;
  const frames: Keyframe[] = [{ offset: 0, transform: "scale(1, 1)", opacity: 1, easing: steps[0]?.easing ?? "linear" }];
  steps.forEach((s, i) => {
    frames.push({
      offset: (s.at + s.ms) / total,
      transform: `scale(${s.scaleX}, ${s.scaleY})`,
      opacity: s.opacity,
      easing: steps[i + 1]?.easing ?? "linear",
    });
  });
  return frames;
}

export interface TVHandle {
  /** Play the power-off; resolves when the screen is dark. */
  powerOff: () => Promise<void>;
  /** Bring the picture back instantly (e.g. a replay). */
  powerOn: () => void;
}

export interface TVProps {
  children?: ReactNode;
  /** Screen width / height. Default 4 / 3; the portrait tape is 9 / 16. */
  ratio?: number | undefined;
  /** Bezel: the plain cold surface (default), the R1-tv capture placeholder, or none (screen only). */
  bezel?: "surface" | "placeholder" | "none" | undefined;
  /** Switch the set off (plays H2's power-off once when this turns true). */
  poweredOff?: boolean | undefined;
  onPoweredOff?: (() => void) | undefined;
  /** Play the power-off sound and haptic (default true; the tap that triggered it unlocked audio). */
  cue?: boolean | undefined;
  /** Accessible name; makes the TV a labelled region. */
  label?: string | undefined;
  className?: string | undefined;
  screenClassName?: string | undefined;
  style?: CSSProperties | undefined;
  ref?: Ref<TVHandle> | undefined;
}

const isCalm = () => typeof document !== "undefined" && document.documentElement.classList.contains("calm");

export function TV({
  children,
  ratio = 4 / 3,
  bezel = "surface",
  poweredOff = false,
  onPoweredOff,
  cue = true,
  label,
  className,
  screenClassName,
  style,
  ref,
}: TVProps) {
  const picture = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const done = useRef(onPoweredOff);
  useEffect(() => {
    done.current = onPoweredOff;
  }, [onPoweredOff]);

  const powerOff = (): Promise<void> => {
    const el = picture.current;
    anim.current?.cancel();
    if (!el || typeof el.animate !== "function") return Promise.resolve();
    if (cue) {
      sound.play("powerOff");
      haptic(20);
    }
    const calm = isCalm();
    const a = el.animate(calm ? [{ opacity: 1 }, { opacity: 0 }] : powerOffKeyframes(), {
      duration: calm ? POWER_OFF_CALM_MS : POWER_OFF_MS,
      easing: calm ? "ease-out" : "linear",
      fill: "forwards",
    });
    anim.current = a;
    return a.finished.then(
      () => undefined,
      () => undefined,
    );
  };
  const powerOn = () => {
    anim.current?.cancel();
    anim.current = null;
  };

  useImperativeHandle(ref, () => ({ powerOff, powerOn }));

  useEffect(() => {
    if (!poweredOff) {
      powerOn();
      return;
    }
    let live = true;
    void powerOff().then(() => {
      if (live) done.current?.();
    });
    return () => {
      live = false;
    };
    // powerOff reads refs only; re-run on the prop alone
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poweredOff]);

  useEffect(() => () => anim.current?.cancel(), []);

  const framed = bezel !== "none";
  return (
    <div
      role={label ? "region" : undefined}
      aria-label={label}
      data-tv={poweredOff ? "off" : "on"}
      className={`relative ${framed ? "rounded-key bg-cold-surface p-3 shadow-object sm:p-4" : ""} ${className ?? ""}`}
      style={style}
    >
      {bezel === "placeholder" ? (
        <span aria-hidden="true" className="absolute inset-0">
          <Placeholder id="R1-tv" ratio={ratio} className="h-full w-full" style={{ aspectRatio: "auto" }} />
        </span>
      ) : null}
      <div
        className={`relative isolate overflow-hidden rounded-screen bg-cold-void shadow-[inset_0_0_0_2px_rgb(0_0_0/0.6),inset_0_0_32px_8px_rgb(0_0_0/0.7)] ${screenClassName ?? ""}`}
        style={{ aspectRatio: String(ratio) }}
      >
        {/* the picture: the only thing the power-off moves */}
        <div ref={picture} className="absolute inset-0 origin-center will-change-transform">
          {children}
        </div>
        {/* glass: a static glare (light, not a drawing) and the tube's inner shadow, above the picture */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-screen"
          style={{
            background:
              "linear-gradient(155deg, color-mix(in oklab, var(--crt-glow) 14%, transparent) 0%, color-mix(in oklab, var(--crt-glow) 5%, transparent) 28%, transparent 46%)",
            boxShadow: "inset 0 0 24px 4px rgb(0 0 0 / 0.55)",
          }}
        />
      </div>
    </div>
  );
}
