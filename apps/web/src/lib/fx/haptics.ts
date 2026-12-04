// Haptics (docs/design/ui-brief.md §4): Android navigator.vibrate only, after the first gesture, with their own
// preference, and off whenever sound is muted. iOS has no programmatic haptics (real switch toggles vibrate on their
// own). Every hero-moment pattern comes from the brief §5 tables.

import { sound } from "../sound";

export const HAPTICS_KEY = "sd.pref.haptics";

export function hapticsOn(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  if (!sound.isUnlocked() || sound.isMuted()) return false;
  try {
    return window.localStorage.getItem(HAPTICS_KEY) !== "0";
  } catch {
    return true;
  }
}

/** Fire a vibrate pattern if haptics are allowed right now. Never throws. */
export function haptic(pattern: number | number[]): void {
  if (!hapticsOn()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // unsupported
  }
}




