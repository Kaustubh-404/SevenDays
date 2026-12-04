"use client";
// TapePlayer (§17.2.2, FR-TAPE-001…007; docs/design/ui-brief.md §5 H1): the baked VHS video on a TV, the cassette half
// in the deck's slot, and the VCR panel under it. Reused by /t/[token] and the /demo cold open.
//
// - Before the tap: the muted `autoplay playsinline loop` preview over its poster inside the TV, the cassette half in
//   the slot, a big INSERT TAPE key. No timer runs before the tap (UI-H1-01).
// - INSERT TAPE plays H1 from lib/fx/timelines/h1.ts exactly: slide-in 0–180 ms, seat + clunk + haptic 25 at 180,
//   black → static 180–480 with OSD PLAY ▶ SP, one tracking band at 700, the odometer rolling 0000 → the chain depth
//   ("⟫⟫ PASSED n TIMES") 1300–1900, four OSD captions 1.7 s each from 1900, the end (`onEnded`) at 8700.
// - SKIP ▶▶ is visible for the whole sequence (FR-TAPE-007 as changed by spec decision #66).
// - Overlays in the DOM (never burned in): OSD, odometer, "DAY n OF 7", optional "from {name}"; captions in the lower
//   third so the cassette in the picture stays visible, Sixtyfour at 14–16 px, on by default, toggleable, always
//   announced through a polite live region.
// - Calm (H1.calm): a still static frame, the final counter, the captions as a list, `onEnded` at once.
// - Every glitch burst goes through the FlashLimiter (≤ 3 in any 1 s; P-TAPE-a).
// - Optional CRT pass (FR-TAPE-012, `pixi` flag): unchanged, high tier only, never under Calm.
//
// Props for reuse (the /demo cold open): `counter` (hands so far), `captions` (atMs from the tap; default the H1
// times), `fromName` (from #f=, device only), `deck` (switches printed on the VCR panel), `cassetteLabel` /
// `cassetteSubLabel` (the live tape label), `passedPre` / `passedPost` / `skipLabel` / `captionsLabel` / `dayLabel`
// (translated copy), `onInsert`, `onEnded`, `onSkip`.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { preload } from "react-dom";
import { Cassette } from "../objects/Cassette";
import { Odometer } from "../objects/Odometer";
import { TV } from "../objects/TV";
import { VCRPanel } from "../objects/VCRPanel";
import { Icon } from "../shared/Icon";
import { flag } from "../../lib/flags";
import { H1, H1_CAPTION_AT } from "../../lib/fx/timelines/h1";
import { useTimeline } from "../../lib/fx/useTimeline";
import { PREF_KEYS, prefersReducedMotion, subscribePrefs } from "../../lib/prefs";
import { sound, type Voice } from "../../lib/sound";
import { useBoolPref, useCalm } from "../../lib/use-prefs";
import { CaptionCard } from "./CaptionCard";
import { CrtPass } from "./CrtPass";
import { crtEligible } from "./crt/budget";
import { FlashLimiter } from "./flash-limiter";
import { NoiseCanvas } from "./NoiseCanvas";
import { OsdBar, type OsdState } from "./OsdBar";
import { Scanlines } from "./Scanlines";
import { HeadSwitchNoise, TrackingBand } from "./TrackingBand";

export interface TapeCaption {
  /** When the caption appears, in ms from the INSERT TAPE tap. */
  atMs: number;
  text: string;
}

export interface TapeSources {
  mp4: string;
  webm: string;
  poster: string;
  /** Bundled 3 s loop used offline. */
  loop: string;
}

export const DEFAULT_TAPE_SOURCES: TapeSources = {
  mp4: "/tape/tape-720x1280.mp4",
  webm: "/tape/tape-720x1280.webm",
  poster: "/tape/tape-poster.jpg",
  loop: "/tape/tape-loop-3s.mp4",
};

/** The cold-open caption cards (§17.2.2) at the H1 times. Pass copy from packages/copy in production. */
export const DEFAULT_TAPE_CAPTIONS: readonly TapeCaption[] = [
  { atMs: H1_CAPTION_AT[0], text: "SOMEONE PASSED YOU A TAPE." },
  { atMs: H1_CAPTION_AT[1], text: "YOU HAVE 7 DAYS." },
  { atMs: H1_CAPTION_AT[2], text: "THE ONLY CURE IS KINDNESS." },
  { atMs: H1_CAPTION_AT[3], text: "NOTHING BAD HAPPENS. PROMISE." },
];

export interface TapePlayerProps {
  /** Tape counter = chain depth of the parent + 1 (the odometer rolls to it). */
  counter: number;
  /** "DAY n OF 7". Default 1. */
  day?: number;
  /** First name from the `#f=` fragment; read on the device, never sent to the server. */
  fromName?: string | undefined;
  captions?: readonly TapeCaption[];
  sources?: TapeSources;
  /** Use the bundled 3 s loop (offline shell). */
  offline?: boolean;
  /** Kept for older callers; the sequence length is H1's (8.7 s). */
  durationMs?: number;
  /** Kept for older callers; SKIP is visible from the tap (spec decision #66). */
  skipAfterMs?: number;
  insertLabel?: string;
  onInsert?: () => void;
  onEnded?: () => void;
  onSkip?: () => void;
  /** Switches and keys printed on the VCR panel (Language, Calm). */
  deck?: ReactNode;
  /** VCR panel readouts: the rental term (a still "7D 00H 00M", nothing counts down before you accept) and the
   * copy LEDs (passes made, 0 of 3 on a fresh tape). Accessible text in the viewer's language. */
  vcrClockLabel?: string;
  vcrCopiesTitle?: string;
  vcrCopiesLabel?: string;
  /** Handwritten title on the cassette label. */
  cassetteLabel?: ReactNode;
  /** Printed line on the cassette label ("CURSED · 7 DAYS"). */
  cassetteSubLabel?: ReactNode;
  /** The odometer's words: "⟫⟫ PASSED" {n} "TIMES". */
  passedPre?: string;
  passedPost?: string;
  /** The word after the counter when it is 1 ("TIME"). Default "TIME". */
  passedPostOne?: string;
  skipLabel?: string;
  captionsLabel?: string;
  /** "DAY {n} OF 7" with {n}. */
  dayLabel?: string;
  /** "from {name}" with {name}. */
  fromLabel?: string;
  className?: string;
}

type Phase = "preview" | "playing" | "ended";

const CRT_FLAG = flag("pixi");

export function TapePlayer({
  counter,
  day = 1,
  fromName,
  captions = DEFAULT_TAPE_CAPTIONS,
  sources = DEFAULT_TAPE_SOURCES,
  offline = false,
  insertLabel = "INSERT TAPE",
  onInsert,
  onEnded,
  onSkip,
  deck,
  vcrClockLabel = "7 days on the rental, from when you accept",
  vcrCopiesTitle = "COPIES",
  vcrCopiesLabel = "Copies passed: 0 of 3",
  cassetteLabel = "for you",
  cassetteSubLabel = "CURSED · 7 DAYS",
  passedPre = "⟫⟫ PASSED",
  passedPost = "TIMES",
  passedPostOne = "TIME",
  skipLabel = "Skip",
  captionsLabel = "Captions",
  dayLabel = "DAY {n} OF 7",
  fromLabel = "from {name}",
  className,
}: TapePlayerProps) {
  const [calm] = useCalm();
  const [captionsOn, setCaptionsOn] = useBoolPref(PREF_KEYS.tapeCaptions, true);
  const [phase, setPhase] = useState<Phase>("preview");
  const [elapsed, setElapsed] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [burst, setBurst] = useState(0);
  const [crtFellBack, setCrtFellBack] = useState(false);
  // H1 state, driven by the timeline table.
  const [inserted, setInserted] = useState(false);
  const [seated, setSeated] = useState(false);
  const [black, setBlack] = useState(false);
  const [rolled, setRolled] = useState(false);
  const [settled, setSettled] = useState(false);
  const [listAll, setListAll] = useState(false);
  // Server snapshot `true`: no CRT pass is ever considered before hydration.
  const reducedMotion = useSyncExternalStore(subscribePrefs, prefersReducedMotion, () => true);

  const rootRef = useRef<HTMLDivElement>(null);
  // The poster is the LCP image on /t and /demo: hint it into <head> so it isn't discovered late in the stream.
  preload(sources.poster, { as: "image", fetchPriority: "high" });
  const videoRef = useRef<HTMLVideoElement>(null);
  // Brief §7: the tape video loads after first paint, so the poster (the LCP) never competes with 2 MB of video.
  // The <video> and its attributes render at once; its <source>s attach after the window's load event + idle.
  const [mediaReady, setMediaReady] = useState(false);
  useEffect(() => {
    let idle = 0;
    const go = () => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
        .requestIdleCallback;
      idle = ric ? ric(() => setMediaReady(true), { timeout: 1500 }) : window.setTimeout(() => setMediaReady(true), 300);
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
      window.removeEventListener("load", go);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (cic) cic(idle);
      else window.clearTimeout(idle);
    };
  }, []);
  useEffect(() => {
    if (mediaReady) videoRef.current?.load();
  }, [mediaReady]);
  const startedAt = useRef(0);
  const beds = useRef<Voice[]>([]);
  const limiter = useMemo(() => new FlashLimiter(), []);
  const ended = useRef(false);
  const callbacks = useRef({ onEnded, onSkip });
  useEffect(() => {
    callbacks.current = { onEnded, onSkip };
  });

  const videoDriven = !calm && !offline && !videoFailed;

  const glitch = useCallback(() => {
    if (calm) return;
    if (limiter.tryAdmit(performance.now())) setBurst((b) => b + 1);
  }, [calm, limiter]);

  const stopBeds = useCallback(() => {
    for (const v of beds.current) v.stop(250);
    beds.current = [];
  }, []);

  const settle = () => {
    setInserted(true);
    setSeated(true);
    setBlack(false);
    setRolled(true);
    setSettled(true);
  };

  const finish = useCallback(
    (how: "ended" | "skipped") => {
      if (ended.current) return;
      ended.current = true;
      stopBeds();
      const v = videoRef.current;
      if (v && how === "skipped") v.pause();
      setInserted(true);
      setSeated(true);
      setBlack(false);
      setRolled(true);
      setSettled(true);
      setPhase("ended");
      if (how === "ended") callbacks.current.onEnded?.();
      else callbacks.current.onSkip?.();
    },
    [stopBeds],
  );

  const timeline = useTimeline(H1, {
    cassette: () => setInserted(true),
    seat: () => setSeated(true),
    static: () => setBlack(false),
    tracking: () => glitch(),
    odometer: (s) => {
      setRolled(true);
      if (s.kind === "state") setSettled(true);
    },
    "caption-1": () => {
      setSettled(true);
      glitch();
    },
    "caption-2": () => glitch(),
    "caption-3": () => glitch(),
    "caption-4": () => glitch(),
    captions: () => {
      settle();
      setListAll(true);
    },
    slip: () => finish("ended"),
  });

  // Keep the video's own audio in step with the mute toggle.
  useEffect(
    () =>
      sound.subscribe(() => {
        const v = videoRef.current;
        if (v && phase === "playing") v.muted = sound.isMuted();
      }),
    [phase],
  );

  // Caption clock: wall time from the tap (the same clock as the H1 table).
  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(() => setElapsed(performance.now() - startedAt.current), 100);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => () => stopBeds(), [stopBeds]);

  const caption = useMemo(() => {
    if (phase === "preview") return captions[0]?.text ?? null;
    if (phase === "ended") return null;
    let current: string | null = null;
    for (const c of captions) if (c.atMs <= elapsed) current = c.text;
    return current;
  }, [captions, elapsed, phase]);

  const insert = () => {
    // Inside the tap handler: unlock audio first (autoplay policy), then restart from 0 with sound.
    void sound.unlock();
    ended.current = false;
    startedAt.current = performance.now();
    setElapsed(0);
    setPhase("playing");
    if (!calm) setBlack(true);
    const v = videoRef.current;
    if (v && videoDriven) {
      const start = () => {
        v.loop = false;
        v.currentTime = 0;
        v.muted = sound.isMuted();
        v.play().catch(() => {
          // Sound refused on this device: keep playing muted rather than stall.
          v.muted = true;
          void v.play().catch(() => setVideoFailed(true));
        });
      };
      if (v.currentSrc) start();
      else {
        // tapped before the deferred sources attached: attach now, start once data arrives
        setMediaReady(true);
        v.addEventListener("loadeddata", start, { once: true });
      }
    } else if (!calm) {
      // Offline / no video: the tape still sounds like a tape.
      beds.current = [sound.play("tapeHiss"), sound.play("mainsHum")];
      if (v && offline) void v.play().catch(() => {});
    }
    void timeline.play();
    onInsert?.();
    rootRef.current?.focus({ preventScroll: true });
  };

  const crtActive = crtEligible({
    flag: CRT_FLAG,
    playing: phase === "playing",
    videoDriven,
    calm,
    reducedMotion,
    fellBack: crtFellBack,
  });
  const osdState: OsdState = phase === "ended" ? "stop" : seated ? "play" : "stop";
  const showVideo = !calm && !videoFailed;
  const src = offline ? sources.loop : null;

  const dayN = Math.max(1, Math.min(7, Math.floor(day)));
  const showList = listAll && captionsOn;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="region"
      aria-label="The tape"
      aria-roledescription="video player"
      data-phase={phase}
      className={`relative isolate flex flex-col gap-3 outline-none ${className ?? ""}`}
    >
      <TV ratio={4 / 5} cue={false} className="w-full">
        {/* Poster: always underneath, so slow networks show a frame + the first caption within 1 s. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sources.poster}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          decoding="async"
          fetchPriority="high"
        />
        {showVideo ? (
          <video
            ref={videoRef}
            className="absolute inset-0 h-full w-full object-cover calm:hidden"
            poster={sources.poster}
            muted
            autoPlay
            playsInline
            loop
            preload="metadata"
            disablePictureInPicture
            disableRemotePlayback
            aria-hidden="true"
            tabIndex={-1}
            onError={() => setVideoFailed(true)}
            {...(src ? { src } : {})}
          >
            {src || !mediaReady ? null : (
              // MP4 first: the H.264 encode reuses repeated grain frames and looks sharper than VP9.
              <>
                <source src={sources.mp4} type="video/mp4" />
                <source src={sources.webm} type="video/webm" />
              </>
            )}
          </video>
        ) : null}
        {CRT_FLAG && showVideo && !offline ? (
          <CrtPass videoRef={videoRef} active={crtActive} onFallback={() => setCrtFellBack(true)} />
        ) : null}

        <NoiseCanvas portrait opacity={phase === "ended" ? 0.05 : 0.14} calm={calm} />
        {calm ? null : <TrackingBand burstKey={burst} continuous={false} />}
        {calm ? null : <HeadSwitchNoise />}
        <Scanlines />
        {/* Black → static after the seat (H1 180–480 ms). Opacity only. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cold-void transition-opacity duration-300 ease-out calm:transition-none"
          style={{ opacity: black ? 1 : 0 }}
        />

        {/* OSD + odometer (FR-TAPE-003): the counter is the chain depth, one number, rolling 0000 → n. */}
        <div className="absolute inset-x-0 top-0 flex flex-col items-start gap-1 p-3 sm:p-4">
          <OsdBar state={osdState} counter={counter} stopLabel="" hideCounter />
          <span
            aria-hidden="true"
            data-testid="tape-odometer"
            data-value={rolled ? counter : 0}
            className="flex flex-wrap items-baseline gap-x-2 font-osd text-sm leading-6 text-osd chroma"
          >
            {rolled ? <span>{passedPre}</span> : null}
            <Odometer value={rolled ? counter : 0} minDigits={settled ? 0 : 4} label="" size="sm" />
            {rolled ? <span>{counter === 1 && passedPostOne ? passedPostOne : passedPost}</span> : null}
          </span>
        </div>

        {showList ? (
          <ol className="absolute inset-x-0 bottom-[calc(var(--vhs-head-switch-height)+44px)] flex flex-col gap-1.5 px-3 sm:px-4">
            {captions.map((c) => (
              <li key={c.text} className="font-osd text-sm leading-5 text-bone text-balance">
                <p>{c.text}</p>
              </li>
            ))}
          </ol>
        ) : (
          <CaptionCard
            text={captionsOn ? caption : null}
            visible={captionsOn}
            announce={false}
            className="absolute inset-x-0 bottom-[calc(var(--vhs-head-switch-height)+48px)]"
          />
        )}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 pb-[calc(var(--vhs-head-switch-height)+10px)] sm:p-4">
          <span className="whitespace-nowrap font-osd text-sm uppercase text-bone chroma">{dayLabel.replace("{n}", String(dayN))}</span>
          {fromName ? (
            <span className="paper max-w-[55%] -rotate-2 truncate px-2 py-0.5 font-hand text-hand text-ink">
              {fromLabel.replace("{name}", fromName)}
            </span>
          ) : null}
        </div>
      </TV>

      {/* Screen-reader captions: always on (they are the content). */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {phase === "playing" ? caption : listAll ? captions.map((c) => c.text).join(" ") : ""}
      </div>

      {/* The deck: the cassette half in the slot (it slides in on the tap), the panel under it. */}
      <div className="flex flex-col">
        <div aria-hidden="true" className="relative mx-auto -mt-4 h-[97px] w-full max-w-[200px] overflow-hidden">
          <Cassette
            label={cassetteLabel}
            subLabel={cassetteSubLabel}
            state={inserted ? "in" : "half"}
            size="md"
            className="mx-auto max-w-[200px]"
          />
        </div>
        <VCRPanel
          className="relative z-[1] -mt-px"
          clock={{ d: 7, h: 0, m: 0 }}
          clockLabel={vcrClockLabel}
          copies={0}
          copiesTitle={vcrCopiesTitle}
          copiesLabel={vcrCopiesLabel}
        >
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-3 rounded-[2px] transition-opacity duration-200 calm:transition-none ${seated && phase !== "ended" ? "bg-lantern" : "bg-cold-void shadow-[inset_0_1px_2px_rgb(0_0_0/0.9)]"}`}
            />
            <span className="font-spine text-xs text-bone-dim">{phase === "ended" ? "STOP" : seated ? "PLAY" : "STANDBY"}</span>
          </span>
          {deck}
        </VCRPanel>
      </div>

      <div className="flex items-stretch gap-3">
        {phase === "preview" ? (
          <button type="button" onClick={insert} className="key key-lantern min-h-14 flex-1 text-base">
            {insertLabel}
          </button>
        ) : phase === "playing" ? (
          <button
            type="button"
            aria-label={skipLabel}
            onClick={() => {
              timeline.stop();
              finish("skipped");
            }}
            className="key key-ghost min-h-12 flex-1 font-osd text-sm"
          >
            <span aria-hidden="true">{skipLabel.toUpperCase()}</span>
            <Icon name="tr-ff" className="size-5" />
          </button>
        ) : (
          <div className="flex-1" />
        )}
        <button
          type="button"
          aria-pressed={captionsOn}
          onClick={() => setCaptionsOn(!captionsOn)}
          className="key key-ghost min-h-12 shrink-0 gap-2 px-4 text-sm normal-case tracking-normal"
        >
          <span className="font-spine">{captionsLabel}</span>
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-3 rounded-[2px] ${captionsOn ? "bg-lantern" : "bg-cold-void shadow-[inset_0_1px_2px_rgb(0_0_0/0.9)]"}`}
          />
          <span aria-hidden="true" className="font-spine text-xs text-bone-dim">
            {captionsOn ? "ON" : "OFF"}
          </span>
        </button>
      </div>
    </div>
  );
}
