"use client";
// React bindings for lib/prefs.ts. Server snapshots are conservative defaults; the real values
// arrive on hydration (useSyncExternalStore re-renders with the client snapshot).
import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  type PrefKey,
  applyCalm,
  getCalm,
  readBoolPref,
  setCalm,
  subscribePrefs,
  writeBoolPref,
} from "./prefs";

/** [calm, setCalm]. Server snapshot is `false`; CALM_INIT_SCRIPT already set <html class="calm">. */
export function useCalm(): readonly [boolean, (on: boolean) => void] {
  const calm = useSyncExternalStore(subscribePrefs, getCalm, () => false);
  useEffect(() => {
    applyCalm(calm);
  }, [calm]);
  return [calm, setCalm] as const;
}

/** A boolean preference persisted in localStorage ("1"/"0"). */
export function useBoolPref(key: PrefKey, fallback: boolean): readonly [boolean, (v: boolean) => void] {
  const getSnapshot = useCallback(() => readBoolPref(key, fallback), [key, fallback]);
  const value = useSyncExternalStore(subscribePrefs, getSnapshot, () => fallback);
  const set = useCallback((v: boolean) => writeBoolPref(key, v), [key]);
  return [value, set] as const;
}
