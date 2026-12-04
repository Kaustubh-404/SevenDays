"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { type CueEvent, sound } from "./index";

/** [muted, setMuted]; server snapshot is "not muted" (nothing plays before unlock anyway). */
export function useSoundMuted(): readonly [boolean, (muted: boolean) => void] {
  const muted = useSyncExternalStore(
    sound.subscribe,
    () => sound.isMuted(),
    () => false,
  );
  return [muted, (m: boolean) => sound.setMuted(m)] as const;
}

/** The most recent cue caption ("[tape hiss]"), cleared after `holdMs`. For caption mode. */
export function useCueCaption(enabled: boolean, holdMs = 2200): CueEvent | null {
  const [event, setEvent] = useState<CueEvent | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = sound.onCue((e) => {
      if (e.cue === "spreadTick") return; // too frequent to caption one by one
      setEvent(e);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setEvent(null), holdMs);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [enabled, holdMs]);
  return enabled ? event : null;
}
