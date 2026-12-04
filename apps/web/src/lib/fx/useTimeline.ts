"use client";
// Plays a hero timeline: schedules each step's callback at its `at`, fires sounds and haptics from the table, and
// picks the Calm variant when Calm is on. Components pass handlers per target; anything without a handler is skipped.
import { useCallback, useEffect, useRef } from "react";
import { sound, type SoundCue } from "../sound";
import { haptic } from "./haptics";
import { isCalm, type HeroTimeline, type Step } from "./timeline";

export type StepHandlers = Partial<Record<string, (step: Step) => void>>;

export function useTimeline(hero: HeroTimeline, handlers: StepHandlers) {
  const timers = useRef<number[]>([]);
  const h = useRef(handlers);
  useEffect(() => {
    h.current = handlers;
  });
  const clear = () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  };
  useEffect(() => clear, []);
  /** Start from t = 0. Resolves when the timeline's total has elapsed. */
  const play = useCallback(
    () =>
      new Promise<void>((resolve) => {
        clear();
        const t = isCalm() ? hero.calm : hero.full;
        for (const s of t.steps) {
          timers.current.push(
            window.setTimeout(() => {
              if (s.kind === "sound" && s.cue) sound.play(s.cue as SoundCue);
              else if (s.kind === "haptic" && s.pattern !== undefined) haptic(s.pattern);
              h.current[s.target]?.(s);
            }, s.at),
          );
        }
        timers.current.push(window.setTimeout(resolve, t.total));
      }),
    [hero],
  );
  return { play, stop: clear };
}
