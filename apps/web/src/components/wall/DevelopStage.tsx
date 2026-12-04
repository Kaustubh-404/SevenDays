"use client";
// DevelopStage (ui-brief §5 H5, §6 /wall/new): the composer's instant camera. Before a photo it is a viewfinder (the
// picker itself stays the existing file input / capture flow in PolaroidComposer). When a processed photo arrives it
// plays H5 from lib/fx/timelines/h5.ts: a 60 ms white flash at 10% (through the FlashLimiter), the shutter and haptic 10,
// the print ejects (0–400 ms), then it develops for 3 s from the blue-grey field with sepia(.6) saturate(.4)
// contrast(.8) easing to none. A tap on the print or a wiggle (DeviceMotion, only after the player asks for it inside
// a tap) halves the remaining time. Then the caption writes in, then the date imprint. Hang: drag the print up to the
// string (the Post button below is the keyboard and button alternative); once posted, H5_HANG pegs it at ±3° with the
// clip sound and haptic 20. Calm: a 200 ms fade, no flash, no movement. Presentational: copy comes from wall strings.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ImagePlus } from "@/components/shared/icons";
import { Placeholder } from "@/components/objects/Placeholder";
import { FlashLimiter } from "@/components/tape/flash-limiter";
import { seedRotation } from "@/lib/fx/seed";
import { at, isCalm } from "@/lib/fx/timeline";
import { H5, H5_DEVELOP_FROM, H5_DEVELOP_MS, H5_FLASH_OPACITY, H5_HANG } from "@/lib/fx/timelines/h5";
import { useTimeline } from "@/lib/fx/useTimeline";
import { sound } from "@/lib/sound";
import { useFeatureT } from "@/lib/i18n";
import { wallStrings } from "@/features/wall/strings";

/** One limiter for every flash this screen makes (WCAG 2.3.1: ≤ 3 in any second). */
const flashes = new FlashLimiter();
/** How far up (px) the print must be dragged to reach the string. */
const HANG_DRAG = 56;
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

type DeviceMotionCtor = { requestPermission?: () => Promise<"granted" | "denied"> };

export interface DevelopStageProps {
  /** The processed photo (blob: URL). Null shows the viewfinder. */
  previewUrl: string | null;
  alt: string;
  caption: string;
  /** Date imprint, already formatted ("▶ 04 DEC 2026"). */
  date: string;
  /** The viewfinder's pick button (opens the gallery picker). */
  onPick: () => void;
  pickDisabled: boolean;
  processingLabel: string | null;
  /** Called when the print is dragged up to the string. */
  onHang: () => void;
  /** Posted: peg the print to the string (plays H5_HANG once). */
  hung: boolean;
  /** Anything to show under the stage (pickers, status lines). */
  children?: ReactNode;
}

export function DevelopStage({ previewUrl, alt, caption, date, onPick, pickDisabled, processingLabel, onHang, hung, children }: DevelopStageProps) {
  const ft = useFeatureT(wallStrings);
  const printRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  const developRef = useRef<Animation | null>(null);
  const [developing, setDeveloping] = useState(false);
  const [showCaption, setShowCaption] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [pegged, setPegged] = useState(false);
  const [motionOn, setMotionOn] = useState(false);
  const [canShake, setCanShake] = useState(false);
  const drag = useRef<{ id: number; y: number; dy: number; moved: boolean } | null>(null);
  const tilt = seedRotation(previewUrl ?? "print", 3) || 2;

  useEffect(() => {
    const id = window.setTimeout(() => {
      setCanShake("DeviceMotionEvent" in window && window.matchMedia("(pointer: coarse)").matches);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  /** A tap or a wiggle: halve whatever develop time is left. */
  const speedUp = useCallback(() => {
    const a = developRef.current;
    if (!a || a.playState !== "running") return;
    a.updatePlaybackRate((a.playbackRate || 1) * 2);
  }, []);

  const finishDevelop = useCallback(() => {
    setDeveloping(false);
    setShowCaption(true);
    const gap = at(H5.full, "date") - at(H5.full, "caption");
    window.setTimeout(() => setShowDate(true), isCalm() ? 0 : gap);
  }, []);

  const develop = useTimeline(H5, {
    flash: () => {
      const el = flashRef.current;
      if (!el || !flashes.tryAdmit(performance.now())) return;
      el.animate([{ opacity: H5_FLASH_OPACITY }, { opacity: 0 }], { duration: 60, easing: "linear" });
    },
    eject: (s) => {
      printRef.current?.animate([{ transform: "translateY(100%)" }, { transform: "translateY(0)" }], {
        duration: s.ms,
        easing: EASE_OUT,
        fill: "backwards",
      });
    },
    develop: (s) => {
      const img = photoRef.current;
      if (!img) return finishDevelop();
      const calm = isCalm();
      setDeveloping(!calm);
      const a = img.animate(
        calm
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, filter: H5_DEVELOP_FROM },
              { opacity: 1, filter: "none" },
            ],
        { duration: calm ? s.ms : H5_DEVELOP_MS, easing: "ease-out", fill: "both" },
      );
      developRef.current = a;
      a.finished.then(finishDevelop, () => undefined);
    },
  });

  const playDevelop = develop.play;
  const hang = useTimeline(H5_HANG, {
    rise: (s) => {
      printRef.current?.animate([{ transform: "translateY(0) rotate(0deg)" }, { transform: `translateY(-20px) rotate(${tilt}deg)` }], {
        duration: s.ms,
        easing: EASE_OUT,
        fill: "forwards",
      });
    },
    peg: () => setPegged(true),
  });
  const playHang = hang.play;

  // A new photo: start H5 from the top.
  useEffect(() => {
    if (!previewUrl) return;
    const id = window.setTimeout(() => {
      developRef.current?.cancel();
      setShowCaption(false);
      setShowDate(false);
      setPegged(false);
      void playDevelop();
    }, 0);
    return () => window.clearTimeout(id);
  }, [previewUrl, playDevelop]);

  useEffect(() => {
    if (hung) void playHang();
  }, [hung, playHang]);

  // The wiggle: only after the player asked for it, only while developing.
  useEffect(() => {
    if (!motionOn || !developing) return;
    let last = 0;
    let prev: { x: number; y: number; z: number } | null = null;
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x === null || g.y === null || g.z === null) return;
      const cur = { x: g.x, y: g.y, z: g.z };
      if (prev) {
        const jolt = Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y) + Math.abs(cur.z - prev.z);
        const now = performance.now();
        if (jolt > 18 && now - last > 400) {
          last = now;
          speedUp();
        }
      }
      prev = cur;
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [motionOn, developing, speedUp]);

  async function askMotion() {
    // Inside the tap: iOS needs the permission request here; Android has no prompt.
    const ctor = (window as unknown as { DeviceMotionEvent?: DeviceMotionCtor }).DeviceMotionEvent;
    try {
      const res = typeof ctor?.requestPermission === "function" ? await ctor.requestPermission() : "granted";
      setMotionOn(res === "granted");
    } catch {
      setMotionOn(false);
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!previewUrl || hung) return;
    drag.current = { id: e.pointerId, y: e.clientY, dy: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.min(0, Math.max(-HANG_DRAG - 16, e.clientY - d.y));
    if (Math.abs(e.clientY - d.y) > 6) d.moved = true;
    if (d.moved) e.currentTarget.style.transform = `translateY(${d.dy}px)`;
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const el = e.currentTarget;
    el.style.transition = "transform 200ms cubic-bezier(0.23, 1, 0.32, 1)";
    el.style.transform = "";
    window.setTimeout(() => (el.style.transition = ""), 220);
    if (!d.moved) return speedUp();
    if (d.dy <= -HANG_DRAG) onHang();
  }

  return (
    <div className="flex flex-col gap-3">
      {/* The string the print hangs from (W5 capture slot) and its clothespin once pegged. */}
      <div aria-hidden="true" className="relative mx-auto h-8 w-full max-w-[300px] sm:max-w-[360px]">
        <span className="absolute -inset-x-4 top-3 block">
          <Placeholder id="W5-string" ratio={1} className="h-[3px] w-full" style={{ aspectRatio: "auto" }} />
        </span>
        <span
          className={`absolute left-1/2 top-0 z-20 block w-4 -translate-x-1/2 transition-opacity duration-150 ${pegged ? "opacity-100" : "opacity-0"}`}
        >
          <Placeholder id="W5-peg" ratio={0.35} />
        </span>
      </div>

      {/* The camera's slot: the print ejects up out of it. */}
      <div className="relative mx-auto w-full max-w-[300px] sm:max-w-[360px] overflow-y-clip pb-2">
        {previewUrl ? (
          <div
            ref={printRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="relative origin-top cursor-grab touch-none select-none active:cursor-grabbing"
          >
            <figure className="polaroid m-0" data-testid="develop-print">
              <div className="polaroid-photo relative overflow-hidden bg-develop-field">
                {/* A blob: URL of the re-encoded image (never uploaded until Post). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={photoRef} src={previewUrl} alt={alt} draggable={false} className="size-full object-cover" />
                {showDate && date ? (
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 animate-fade-in font-clock text-xs leading-none text-ember">
                    {date}
                  </span>
                ) : null}
              </div>
              {showCaption && caption.trim() ? (
                <figcaption className="polaroid-caption animate-fade-in font-hand">{caption}</figcaption>
              ) : null}
            </figure>
          </div>
        ) : (
          // The viewfinder: framing marks around the empty frame; the button opens the gallery picker.
          <button
            type="button"
            onClick={onPick}
            disabled={pickDisabled}
            className="relative flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-paper bg-surface-2 text-bone-dim hover-fine:text-bone"
          >
            <span className="sr-only">{ft("viewfinder")}: </span>
            {(["left-3 top-3 border-l-2 border-t-2", "right-3 top-3 border-r-2 border-t-2", "bottom-3 left-3 border-b-2 border-l-2", "bottom-3 right-3 border-b-2 border-r-2"] as const).map((c) => (
              <span key={c} aria-hidden="true" className={`absolute size-6 border-bone-dim ${c}`} />
            ))}
            <ImagePlus aria-hidden="true" className="size-10" strokeWidth={1.5} />
            <span className="text-base">{processingLabel ?? ft("pick_gallery")}</span>
          </button>
        )}
        {/* The shutter flash (60 ms at 10%, FlashLimiter-gated). */}
        <span ref={flashRef} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-bone opacity-0" />
      </div>

      {developing ? (
        <div className="mx-auto flex w-full max-w-[300px] sm:max-w-[360px] flex-col items-center gap-2 text-center">
          <p className="font-hand text-hand text-bone">{ft("shake_hint")}</p>
          <p className="text-sm text-bone-dim">{ft("speed_tap")}</p>
          {canShake && !motionOn ? (
            <button type="button" onClick={() => void askMotion()} className="key key-ghost min-h-11 normal-case tracking-normal">
              {ft("shake_allow")}
            </button>
          ) : null}
        </div>
      ) : previewUrl && !hung ? (
        <p className="mx-auto max-w-[300px] sm:max-w-[360px] text-center text-sm text-bone-dim">{ft("hang_hint")}</p>
      ) : null}
      <p role="status" aria-live="polite" className="sr-only">
        {hung && pegged ? ft("hung") : previewUrl && showCaption ? ft("developed") : ""}
      </p>
      {children}
    </div>
  );
}

/** Unlock sound inside the pick tap so the shutter can play when the processed photo arrives. */
export function unlockForShutter(): void {
  void sound.unlock();
}
