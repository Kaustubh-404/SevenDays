"use client";
// REWIND ◀◀ (§7.5, FR-SPREAD-005, brief §5 H7, lib/fx/timelines/h7.ts): hold the key and the reel turns backwards,
// putting nodes out newest-first at a steady rate (a full rewind takes ≤ 16 s); let go (or run out of nodes) and the
// spread replays forwards at 4× under a VCR timecode, the counters rolling in sync. A tap or Enter runs the whole
// cycle (≤ 20 s). Calm: a stepped slider instead (RewindSlider); each step swaps the canvas, list and counters in place.
import { motion } from "motion/react";
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { Icon } from "@/components/shared/Icon";
import { sound } from "@/lib/sound";
import { useT, useFeatureT } from "@/lib/i18n";
import { CALM_STEPS, replayAfter, rewindMs } from "@/lib/fx/timelines/h7";
import { countsAt, type Counts, type SNode } from "./model";
import type { SpreadCanvasHandle } from "./SpreadCanvas";
import { spreadStrings } from "./strings";

export type RewindState = {
  phase: "idle" | "rew" | "play" | "done" | "seek";
  at: number | null;
  counts: Counts | null;
  /** The Calm slider's step (0 … CALM_STEPS), when seeking. */
  step?: number | undefined;
};

/** The time shown after `out` of the `ts` (sorted ascending) nodes have gone out newest-first. Pure. */
export function atAfterOut(ts: readonly number[], out: number): number {
  const n = ts.length;
  if (n === 0) return 0;
  const o = Math.max(0, Math.min(n, Math.floor(out)));
  if (o === 0) return ts[n - 1]!;
  // Everything up to (but not including) the newest `o` nodes stays visible.
  const keep = n - o;
  return keep === 0 ? ts[0]! - 1 : ts[keep - 1]!;
}

/** The replay time for Calm slider step `step` of CALM_STEPS: step 0 = the first seed, the last step = live. Pure. */
export function atForStep(ts: readonly number[], step: number, steps = CALM_STEPS): number | null {
  const s = Math.max(0, Math.min(steps, Math.round(step)));
  if (s >= steps || ts.length === 0) return null;
  const t0 = ts[0]!;
  const t1 = ts[ts.length - 1]!;
  return t0 + ((t1 - t0) * s) / steps;
}

type Run = {
  ts: number[];
  deep: number[];
  full: number;
  began: number;
  out: number;
  auto: boolean;
  phase: "rew" | "play";
  playFrom: number;
  playStart: number;
  playMs: number;
};

export function useRewind(
  nodes: readonly SNode[],
  final: Counts | null,
  canvas: RefObject<SpreadCanvasHandle | null>,
  calm: boolean,
) {
  const [state, setState] = useState<RewindState>({ phase: "idle", at: null, counts: null });
  const raf = useRef(0);
  const doneTimer = useRef<number | null>(null);
  const run = useRef<Run | null>(null);

  const clearTimers = () => {
    cancelAnimationFrame(raf.current);
    if (doneTimer.current !== null) window.clearTimeout(doneTimer.current);
    doneTimer.current = null;
  };

  const stop = useCallback(() => {
    clearTimers();
    run.current = null;
    canvas.current?.setReplayTime(null);
    setState({ phase: "idle", at: null, counts: null });
  }, [canvas]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const frame = useCallback(
    function tick(now: number) {
      const r = run.current;
      if (!r) return;
      const n = r.ts.length;
      let at: number;
      let phase: RewindState["phase"];
      if (r.phase === "rew") {
        r.out = Math.min(n, Math.floor((n * (now - r.began)) / r.full));
        at = atAfterOut(r.ts, r.out);
        phase = "rew";
        if (r.out >= n) {
          // Every node is out: replay forwards at 4×.
          r.phase = "play";
          r.playFrom = 0;
          r.playStart = now;
          r.playMs = replayAfter(now - r.began);
        }
      } else {
        const e = r.playMs <= 0 ? 1 : Math.min(1, (now - r.playStart) / r.playMs);
        const back = Math.round(r.playFrom * (1 - e));
        const prevOut = r.out;
        r.out = back;
        at = atAfterOut(r.ts, r.out);
        phase = e >= 1 ? "done" : "play";
        // Spread ticks as nodes burn back in (the sound engine merges ticks < 25 ms apart).
        let deepest = -1;
        for (let i = n - prevOut; i < n - r.out; i++) deepest = Math.max(deepest, r.deep[i] ?? -1);
        if (deepest >= 0) sound.play("spreadTick", { depth: deepest });
      }
      canvas.current?.setReplayTime(phase === "done" ? null : at);
      setState({ phase, at, counts: countsAt(nodes, at, n === 0 ? 1 : (n - r.out) / n, final) });
      if (phase === "done") {
        run.current = null;
        doneTimer.current = window.setTimeout(
          () => setState({ phase: "idle", at: null, counts: null }),
          1600,
        );
        return;
      }
      raf.current = requestAnimationFrame(tick);
    },
    [canvas, nodes, final],
  );

  /** Start rewinding (pointer down). `auto`: run the whole cycle without waiting for a release. */
  const hold = useCallback(
    (auto = false) => {
      const real = nodes.filter((n) => n.demo === 0 && n.s !== "b").sort((a, b) => a.t - b.t);
      if (real.length === 0) return;
      if (run.current?.phase === "rew") {
        run.current.auto = run.current.auto || auto;
        return;
      }
      clearTimers();
      const full = calm ? 0 : rewindMs(real.length);
      run.current = {
        ts: real.map((n) => n.t),
        deep: real.map((n) => n.d),
        full: Math.max(1, full),
        began: performance.now(),
        out: 0,
        auto,
        phase: "rew",
        playFrom: 0,
        playStart: 0,
        playMs: 0,
      };
      sound.play("rewind");
      raf.current = requestAnimationFrame(frame);
    },
    [nodes, calm, frame],
  );

  /** Let go: replay forwards from here at 4×. A tap (auto) keeps rewinding to the first seed. */
  const release = useCallback(() => {
    const r = run.current;
    if (!r || r.phase !== "rew" || r.auto) return;
    const now = performance.now();
    r.phase = "play";
    r.playFrom = r.out;
    r.playStart = now;
    r.playMs = replayAfter(now - r.began);
  }, []);

  /** A tap or Enter: the full cycle. */
  const start = useCallback(() => hold(true), [hold]);

  /** Calm: jump to slider step `step` (CALM_STEPS = live). */
  const seek = useCallback(
    (step: number) => {
      clearTimers();
      run.current = null;
      const ts = nodes
        .filter((n) => n.demo === 0 && n.s !== "b")
        .map((n) => n.t)
        .sort((a, b) => a - b);
      const at = atForStep(ts, step);
      canvas.current?.setReplayTime(at);
      if (at === null) setState({ phase: "idle", at: null, counts: null, step: CALM_STEPS });
      else {
        const shown = ts.filter((t) => t <= at).length;
        setState({
          phase: "seek",
          at,
          counts: countsAt(nodes, at, ts.length === 0 ? 1 : shown / ts.length, final),
          step,
        });
      }
    },
    [nodes, final, canvas],
  );

  return { state, start, stop, hold, release, seek };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** VCR timecode in the viewer's time zone: `03 DEC 2026 10:41:07`. */
export function timecode(unix: number): string {
  const d = new Date(unix * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const STREAKS = [9, 17, 28, 36, 47, 58, 66, 74, 83, 91];

/** The OSD over the canvas while rewinding/replaying: ◀◀ REW or ▶ PLAY + the timecode; tape streaks while rewinding. */
export function RewindOsd({
  state,
  calm,
  onStop,
}: {
  state: RewindState;
  calm: boolean;
  onStop: () => void;
}) {
  const ft = useFeatureT(spreadStrings);
  if (state.phase === "idle" || state.phase === "seek") return null;
  const label = state.phase === "rew" ? "REW" : state.phase === "done" ? "STOP" : "PLAY";
  const icon = state.phase === "rew" ? "tr-rew" : state.phase === "done" ? "tr-stop" : "tr-play";
  const code = state.phase === "done" || state.at === null ? ft("now") : timecode(state.at);
  return (
    <>
      {state.phase === "rew" && !calm ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {STREAKS.map((top, i) => (
            <motion.span
              key={top}
              className="absolute left-0 h-[2px] w-1/2 bg-bone/30"
              style={{ top: `${top}%` }}
              initial={{ x: "-120%", opacity: 0 }}
              animate={{ x: "220%", opacity: [0, 0.6, 0] }}
              transition={{
                duration: 0.45,
                delay: (i % 4) * 0.08,
                repeat: Infinity,
                repeatDelay: 0.4,
                ease: "linear",
              }}
            />
          ))}
        </div>
      ) : null}
      <div className="pointer-events-none absolute inset-x-0 top-[4.5rem] z-20 flex justify-center px-3 lg:top-3">
        <p className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-osd text-xs uppercase text-[color:var(--osd)] sm:text-base">
          <Icon name={icon} className="size-5" />
          <span>{label}</span>
          <span className="tabular-nums">{code}</span>
        </p>
      </div>
      <span className="sr-only" role="status">
        {state.phase === "play" ? ft("rewinding") : ""}
      </span>
      {state.phase === "play" || state.phase === "rew" ? (
        <button
          type="button"
          onClick={onStop}
          className="key key-ghost absolute right-3 top-[7rem] z-20 lg:top-[4.5rem] !min-h-11 !px-4 text-sm"
        >
          <Icon name="tr-stop" className="size-4" />
          {ft("rewind_stop")}
        </button>
      ) : null}
    </>
  );
}

/**
 * The hardware ◀◀ key. Hold it to rewind and let go to replay; a tap or Enter runs the whole cycle. The accessible
 * name stays "REWIND ◀◀" (CP-SPREAD-rewind).
 */
export function RewindButton({
  onClick,
  disabled,
  onHoldStart,
  onHoldEnd,
}: {
  onClick: () => void;
  disabled: boolean;
  /** Pointer down: start rewinding. */
  onHoldStart?: (() => void) | undefined;
  /** Pointer up / cancel: let go (replay from here). */
  onHoldEnd?: (() => void) | undefined;
}) {
  const { t } = useT();
  const ft = useFeatureT(spreadStrings);
  const hintId = useId();
  const downAt = useRef(0);
  const holding = useRef(false);
  const name = t("CP-SPREAD-rewind");
  const word = name.replace(/[◀▶■]/g, "").trim();
  const end = () => {
    if (!holding.current) return;
    holding.current = false;
    // A short press is a tap: the whole cycle runs on its own.
    if (performance.now() - downAt.current < 250) onClick();
    else onHoldEnd?.();
  };
  return (
    <>
      <button
        type="button"
        aria-label={name}
        aria-describedby={hintId}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0 || !onHoldStart) return;
          void sound.unlock();
          holding.current = true;
          downAt.current = performance.now();
          onHoldStart();
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          // Pointer presses are handled above; this is Enter / Space or a pointer without hold support.
          if (onHoldStart && e.detail !== 0) return;
          void sound.unlock();
          onClick();
        }}
        disabled={disabled}
        className="key key-ghost touch-none select-none !px-4"
      >
        <Icon name="tr-rew" className="size-5 text-[color:var(--osd)]" />
        <span className="font-osd text-sm">{word}</span>
      </button>
      <span id={hintId} className="sr-only">
        {ft("rewind_hint")}
      </span>
    </>
  );
}

/** Calm: the stepped slider (first seed → now). */
export function RewindSlider({
  step,
  onStep,
  disabled,
  label,
  at = null,
}: {
  step: number;
  onStep: (s: number) => void;
  disabled: boolean;
  label: string;
  at?: number | null;
}) {
  const ft = useFeatureT(spreadStrings);
  const id = useId();
  return (
    <div className="flex min-w-0 flex-1 basis-56 flex-wrap items-center gap-x-3 rounded-key bg-cold-surface px-3 py-1 shadow-[inset_0_1px_0_rgb(237_230_214/0.08),inset_0_-2px_6px_rgb(0_0_0/0.5)]">
      <label
        htmlFor={id}
        className="inline-flex shrink-0 items-center gap-2 font-osd text-sm uppercase text-bone"
      >
        <Icon name="tr-rew" className="size-5 text-[color:var(--osd)]" />
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={CALM_STEPS}
        step={1}
        value={step}
        disabled={disabled}
        onChange={(e) => onStep(Number(e.target.value))}
        aria-valuetext={
          step >= CALM_STEPS ? ft("now") : ft("rewind_step", { n: step, of: CALM_STEPS })
        }
        className="h-11 min-w-32 flex-1 cursor-pointer accent-[var(--lantern)]"
      />
      <output htmlFor={id} className="w-full pb-1 font-osd text-xs uppercase text-bone sm:w-auto">
        {step >= CALM_STEPS || at === null ? ft("now") : timecode(at)}
      </output>
    </div>
  );
}
