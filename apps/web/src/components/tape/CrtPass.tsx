"use client";
// CrtPass (FR-TAPE-012; spec decision #67): an optional CRT post-process over the playing tape video, behind the
// `pixi` flag (name kept), on the high device tier only (brief §4).
//
// - Lazy: the raw WebGL2 shader (lib/fx/crt-gl.ts, ~4 KB; it replaced Pixi + pixi-filters) arrives through a dynamic
//   import() only once `active` turns on (after INSERT TAPE). TapePlayer never turns it on under Calm tape or reduced
//   motion, and this component also refuses below the high tier.
// - Never blocking: the baked video is already playing underneath and is never touched. The canvas fades in only
//   after the shader has drawn its first frame; if that hasn't happened within 2 s, WebGL2 is missing, the import
//   fails, the context is lost, or anything throws, it is torn down and the plain baked video stays (no retry).
// - `data-crt` = off | loading | on | fallback, for tests and debugging.
import { useEffect, useRef, useState, type RefObject } from "react";
import { currentTier } from "../../lib/tier";
import { CRT_BUDGET_MS, startWithin } from "./crt/budget";

type Status = "idle" | "on" | "fallback";

/** Cheap WebGL2 probe before downloading the shader (a throwaway context, released at once). */
function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export interface CrtPassProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Run the pass now (the caller has already applied the flag, calm and reduced-motion rules). */
  active: boolean;
  /** Called once if the pass falls back, so the caller can stop asking for it. */
  onFallback?: () => void;
}

export function CrtPass({ videoRef, active, onFallback }: CrtPassProps) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const fallbackCb = useRef(onFallback);
  useEffect(() => {
    fallbackCb.current = onFallback;
  });

  useEffect(() => {
    if (!active) return;
    const video = videoRef.current;
    const el = host.current;
    if (!video || !el) return;
    const ctrl = new AbortController();
    let handle: { destroy(): void } | null = null;
    const fallBack = () => {
      if (ctrl.signal.aborted) return;
      ctrl.abort();
      try {
        handle?.destroy();
      } catch {
        // the baked video is showing either way
      }
      handle = null;
      setStatus("fallback");
      fallbackCb.current?.();
    };

    void startWithin(
      async (signal) => {
        if (currentTier() !== "high") throw new Error("not the high tier");
        if (!webglAvailable()) throw new Error("webgl unavailable");
        const { mountCrtGl } = await import("../../lib/fx/crt-gl");
        return mountCrtGl({ host: el, video, signal, onFail: () => fallBack() });
      },
      CRT_BUDGET_MS,
      { signal: ctrl.signal },
    ).then((r) => {
      if (r.ok) {
        handle = r.value;
        setStatus("on");
      } else if (r.reason !== "aborted") {
        fallBack();
      }
    });

    return () => {
      ctrl.abort();
      try {
        handle?.destroy();
      } catch {
        // ignore
      }
      handle = null;
      setStatus((s) => (s === "on" ? "idle" : s));
    };
  }, [active, videoRef]);

  const shown = active && status === "on";
  const label = !active ? (status === "fallback" ? "fallback" : "off") : status === "idle" ? "loading" : status;
  return (
    <div
      ref={host}
      aria-hidden="true"
      data-crt={label}
      className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out ${shown ? "opacity-100" : "opacity-0"}`}
    />
  );
}
