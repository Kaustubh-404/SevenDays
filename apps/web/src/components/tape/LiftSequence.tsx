"use client";
// LiftSequence: H2, "the lights go out" (docs/design/ui-brief.md §5 H2; lib/fx/timelines/h2.ts; 2.4 s, spec decision:
// up from 1.8 s). Played on /curse step 5 and the /demo send beat.
//
//    0 ms       SENT stamp; the TV powers off (line → dot → dark, objects/TV); the room dims to black
//    500–750    darkness and silence
//    750–900    a match flares at the wick (admitted by FlashLimiter)
//    900–1300   the candle on the tape catches; the warm world opens from the flame (clip-path circle); onWarm()
//    1300–1700  "CURSED · 7 DAYS" struck through by hand; "rewound with love ✓" writes in
//    1700–1900  REWOUND stamp (1.15 → 1)
//    1900–2400  "LIFTED." at display size; three blank tapes slide in; the chime; onDone at 2400
// Calm (H2.calm): a 300 ms cross-fade from the cold composition to the warm one, stamps without scaling, the chime.
// Sounds and haptics come from the H2 table (useTimeline); the stamps here never play their own.
//
// Reusable props: `play`, `counter` (OSD tape counter), `tapeLabel` (handwritten title on the cassette), `title`
// (the "LIFTED." node; pass a heading), `labels` (translated words), `onWarm` (retint --temp at 900 ms), `onChime`
// (called at the chime step in addition to the table's cue), `onDone`.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Candle } from "../objects/Candle";
import { Cassette } from "../objects/Cassette";
import { Stamp } from "../objects/Stamp";
import { TV } from "../objects/TV";
import { H2 } from "../../lib/fx/timelines/h2";
import { useTimeline } from "../../lib/fx/useTimeline";
import { useCalm } from "../../lib/use-prefs";
import { FlashLimiter } from "./flash-limiter";
import { NoiseCanvas } from "./NoiseCanvas";
import { OsdBar } from "./OsdBar";
import { Scanlines } from "./Scanlines";

export interface LiftLabels {
  /** The printed line that gets struck through. */
  cursed: string;
  /** Written in after the strike. */
  rewound: string;
  /** The SENT stamp. */
  sent: string;
  /** The REWOUND stamp. */
  stamp: string;
  /** Display word when no `title` is passed. */
  lifted: string;
  /** Screen-reader announcement. */
  announce: string;
}

export const DEFAULT_LIFT_LABELS: LiftLabels = {
  cursed: "CURSED · 7 DAYS",
  rewound: "rewound with love ✓",
  sent: "SENT",
  stamp: "REWOUND",
  lifted: "LIFTED.",
  announce: "Curse lifted.",
};

export interface LiftSequenceProps {
  /** Start the sequence when this becomes true (runs once per false → true). */
  play: boolean;
  /** Tape counter shown on the OSD. */
  counter: number;
  /** Called at the chime (the H2 table already plays liftChime). */
  onChime?: (() => void) | undefined;
  /** Called at 900 ms (Calm: at once) when the warm world opens; retint --temp → 1 here. */
  onWarm?: (() => void) | undefined;
  onDone?: (() => void) | undefined;
  /** Hand-written cassette label. */
  tapeLabel?: string;
  /** The "LIFTED." node (e.g. the screen's h1). Default: a display line. */
  title?: ReactNode;
  labels?: Partial<LiftLabels>;
  className?: string;
}

type Flags = {
  sent: boolean;
  tvOff: boolean;
  dim: boolean;
  match: boolean;
  lit: boolean;
  warm: boolean;
  struck: boolean;
  written: boolean;
  rewound: boolean;
  lifted: boolean;
};
const NONE: Flags = { sent: false, tvOff: false, dim: false, match: false, lit: false, warm: false, struck: false, written: false, rewound: false, lifted: false };
const ALL: Flags = { sent: true, tvOff: true, dim: true, match: false, lit: true, warm: true, struck: true, written: true, rewound: true, lifted: true };

/** Press physics for a stamp the timeline lands (scale `from` → 1). Calm: fade only. */
function useLand(on: boolean, from: number, calm: boolean) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || typeof el.animate !== "function") return;
    const a = el.animate(
      calm
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { transform: `scale(${from})`, opacity: 0.2 },
            { transform: "scale(0.98)", opacity: 1, offset: 0.7 },
            { transform: "scale(1)", opacity: 1 },
          ],
      { duration: calm ? 150 : 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "both" },
    );
    return () => a.cancel();
  }, [on, from, calm]);
  return ref;
}

export function LiftSequence({ play, counter, onChime, onWarm, onDone, tapeLabel, title, labels, className }: LiftSequenceProps) {
  const [calm] = useCalm();
  const L = { ...DEFAULT_LIFT_LABELS, ...labels };
  const [f, setF] = useState<Flags>(NONE);
  const limiter = useMemo(() => new FlashLimiter(), []);
  const cbs = useRef({ onChime, onDone, onWarm });
  useEffect(() => {
    cbs.current = { onChime, onDone, onWarm };
  });
  const set = (patch: Partial<Flags>) => setF((x) => ({ ...x, ...patch }));

  const timeline = useTimeline(H2, {
    sent: () => set({ sent: true }),
    tv: () => set({ tvOff: true }),
    room: () => set({ dim: true }),
    match: () => {
      if (!limiter.tryAdmit(performance.now())) return;
      set({ match: true });
      window.setTimeout(() => set({ match: false }), 150);
    },
    candle: () => set({ lit: true }),
    warm: () => {
      set({ warm: true });
      cbs.current.onWarm?.();
    },
    crossfade: () => set({ ...ALL }),
    strike: () => set({ struck: true }),
    write: () => set({ written: true }),
    rewound: () => set({ rewound: true }),
    lifted: () => set({ lifted: true }),
    chime: () => cbs.current.onChime?.(),
  });

  // Restart (or reset) when `play` flips.
  const [prevPlay, setPrevPlay] = useState(play);
  if (play !== prevPlay) {
    setPrevPlay(play);
    if (!play) setF(NONE);
  }
  useEffect(() => {
    if (!play) return;
    let live = true;
    void timeline.play().then(() => {
      if (live) cbs.current.onDone?.();
    });
    return () => {
      live = false;
      timeline.stop();
    };
    // the table is static; re-run on `play` only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);

  const sentRef = useLand(f.sent, 1.08, calm);
  const rewoundRef = useLand(f.rewound, 1.15, calm);
  const fade = calm ? "duration-300" : "duration-[400ms]";

  return (
    <div
      data-lift={f.lifted ? "lifted" : f.warm ? "warm" : f.sent ? "dark" : "idle"}
      className={`relative isolate flex min-h-[min(68dvh,560px)] w-full flex-col items-center justify-center py-8 ${className ?? ""}`}
    >
      {/* The cold composition: the TV still playing the tape. It powers off at 0 ms. */}
      <div
        className={`absolute inset-0 flex items-start justify-center rounded-key bg-cold-void px-4 pt-4 transition-opacity ease-out ${fade}`}
        style={{ opacity: calm ? (f.warm ? 0 : 1) : f.warm ? 0 : 1 }}
      >
        <TV ratio={4 / 3} cue={false} poweredOff={f.tvOff} className="w-full max-w-sm">
          <NoiseCanvas opacity={0.2} calm={calm} />
          <Scanlines />
          <div className="absolute inset-x-0 top-0 p-3">
            <OsdBar state="play" counter={counter} />
          </div>
        </TV>
        {f.sent ? (
          <span ref={sentRef} className="absolute right-6 top-6 sm:right-10">
            <Stamp ink="red" size="md" seed="lift-sent">
              {L.sent}
            </Stamp>
          </span>
        ) : null}
        {/* The room dims to black behind the dying picture. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-500 ease-in calm:hidden"
          style={{ opacity: f.dim ? 0.92 : 0 }}
        />
      </div>

      {/* The warm composition: a pool of candlelight on the room's own void, opened from the flame outwards. No box:
          until the R2 photo lands, the light and the slip carry the frame. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-x-16 -inset-y-10 transition-opacity ease-out ${fade}`}
        style={{
          opacity: f.warm ? 1 : 0,
          clipPath: calm ? undefined : f.warm ? "circle(150% at 50% 44%)" : "circle(0% at 50% 44%)",
          transition: calm ? undefined : "clip-path 400ms cubic-bezier(0.23, 1, 0.32, 1), opacity 120ms linear",
          backgroundImage:
            "radial-gradient(closest-side at 50% 44%, color-mix(in oklab, var(--flame-core) 24%, transparent), color-mix(in oklab, var(--lantern) 9%, transparent) 50%, transparent)",
        }}
      />
      {/* The match flare at the wick (one admitted flash, low luminance). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[38%] size-40 -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-150 calm:hidden"
        style={{
          opacity: f.match ? 0.9 : 0,
          background: "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 55%, transparent), transparent)",
          mixBlendMode: "screen",
        }}
      />

      {/* The tape on the table, its candle, the label being rewritten, the stamp. */}
      <div
        className={`relative flex w-full flex-col items-center gap-4 px-4 transition-opacity ${fade}`}
        style={{ opacity: f.lit || f.warm ? 1 : 0 }}
      >
        <div className={`transition-opacity duration-300 ${f.lit ? "opacity-100" : "opacity-0"}`}>
          <Candle flame={f.lit ? 100 : 0} band="lit" size="md" decorative />
        </div>
        <div className="relative w-full max-w-[300px]">
          <Cassette
            label={tapeLabel ?? "\u00a0"}
            subLabel={L.cursed}
            struck={f.struck}
            writeIn={f.written ? L.rewound : undefined}
            size="md"
            bare
            className="mx-auto"
          />
          {f.rewound ? (
            <span ref={rewoundRef} className="absolute -bottom-9 right-1">
              <Stamp ink="red" size="lg" seed="lift-rewound">
                {L.stamp}
              </Stamp>
            </span>
          ) : null}
        </div>
        <div className={`transition-opacity duration-300 ${f.lifted ? "opacity-100" : "opacity-0"}`}>
          {title ?? (
            <p aria-hidden="true" className="font-osd text-display uppercase text-lantern sm:text-display-lg">
              {L.lifted}
            </p>
          )}
        </div>
        {/* Three blank tapes for "pass to 3". */}
        <div aria-hidden="true" className="grid w-full max-w-sm grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="transition-[opacity,transform] duration-500 ease-out calm:transition-opacity"
              style={{
                opacity: f.lifted ? 1 : 0,
                transform: calm || f.lifted ? undefined : "translateY(16px)",
                transitionDelay: calm ? undefined : `${i * 80}ms`,
              }}
            >
              <Cassette label={"\u00a0"} size="sm" bare />
            </div>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {f.lifted ? L.announce : ""}
      </p>
    </div>
  );
}
