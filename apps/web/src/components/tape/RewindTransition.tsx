"use client";
// RewindTransition (§17.6): horizontal streaks + a reverse slide, 500 ms. Calm tape / reduced
// motion: a 200 ms crossfade. Wrap the content that changes and pass a `transitionKey` that
// changes with it (step id, round number…).
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { sound } from "../../lib/sound";
import { useCalm } from "../../lib/use-prefs";

export interface RewindTransitionProps {
  transitionKey: string | number;
  children: ReactNode;
  /** Play the rewind cue on each transition. Default false. */
  withSound?: boolean;
  onDone?: () => void;
  className?: string;
}

const STREAKS = [8, 19, 27, 41, 48, 63, 71, 84, 92];

export function RewindTransition({ transitionKey, children, withSound = false, onDone, className }: RewindTransitionProps) {
  const [calm] = useCalm();
  const [streakKey, setStreakKey] = useState(0);
  // New key → one streak pass (adjusting state during render, not in an effect).
  const [prevKey, setPrevKey] = useState(transitionKey);
  if (prevKey !== transitionKey) {
    setPrevKey(transitionKey);
    if (!calm) setStreakKey((k) => k + 1);
  }
  const first = useRef(true);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (withSound) sound.play("rewind");
    const t = window.setTimeout(() => done.current?.(), calm ? 200 : 500);
    return () => window.clearTimeout(t);
  }, [transitionKey, calm, withSound]);

  const half = calm ? 0.1 : 0.25;
  return (
    <div className={`relative overflow-hidden ${className ?? ""}`}>
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          key={transitionKey}
          initial={calm ? { opacity: 0 } : { opacity: 0, x: "-14%" }}
          animate={{ opacity: 1, x: 0 }}
          exit={calm ? { opacity: 0 } : { opacity: 0, x: "14%" }}
          transition={{ duration: half, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
      {!calm && streakKey > 0 ? (
        <motion.div
          key={streakKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{ duration: 0.5, times: [0, 0.15, 0.75, 1] }}
        >
          {STREAKS.map((top, i) => (
            <motion.span
              key={top}
              className="absolute left-0 h-px w-2/3 bg-bone/20"
              style={{ top: `${top}%`, height: i % 3 === 0 ? 2 : 1 }}
              initial={{ x: "-70%" }}
              animate={{ x: "160%" }}
              transition={{ duration: 0.5, ease: "linear", delay: (i % 4) * 0.03 }}
            />
          ))}
        </motion.div>
      ) : null}
    </div>
  );
}
