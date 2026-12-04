// Device-local display preferences (Calm tape, captions, sound). No React here, so server code may
// import the constants (e.g. CALM_INIT_SCRIPT) safely; the hooks live in ./use-prefs.ts.
//
// Every storage access is wrapped in try/catch: Safari private mode, disabled storage and embedded
// webviews all throw on localStorage. Preferences never leave the device.

export const PREF_KEYS = {
  /** "on" | "off"; absent = follow `prefers-reduced-motion`. */
  calm: "sd.pref.calm",
  /** "1" | "0"; tape captions (FR-TAPE-004, on by default). */
  tapeCaptions: "sd.pref.tape-captions",
  /** "1" | "0"; text captions for sound cues ("[tape hiss]"). */
  soundCaptions: "sd.pref.sound-captions",
  /** "1" | "0"; persisted mute (lib/sound). */
  soundMuted: "sd.pref.sound-muted",
  /** "1" | "0"; the summon-rise bell is muted by default (§17.7). */
  summonSound: "sd.pref.summon-sound",
} as const;
export type PrefKey = (typeof PREF_KEYS)[keyof typeof PREF_KEYS];

const PREF_EVENT = "sd:prefs";
/** lib/tier.ts caches the measured device tier here; the pre-paint script copies it onto <html data-tier>. */
export const TIER_STORAGE_KEY = "sd.fxTier";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function readPref(key: PrefKey): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: PrefKey, value: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the preference lives for this page view only.
  }
  notifyPrefs();
}

export function readBoolPref(key: PrefKey, fallback: boolean): boolean {
  const raw = readPref(key);
  if (raw === "1") return true;
  if (raw === "0") return false;
  return fallback;
}

export function writeBoolPref(key: PrefKey, value: boolean): void {
  writePref(key, value ? "1" : "0");
}

export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(REDUCED_MOTION_QUERY).matches
      : false;
  } catch {
    return false;
  }
}

/** Calm tape: the stored choice wins; otherwise it is on when the OS asks for reduced motion. */
export function getCalm(): boolean {
  const stored = readPref(PREF_KEYS.calm);
  if (stored === "on") return true;
  if (stored === "off") return false;
  return prefersReducedMotion();
}

/** Reflects calm mode on <html>: `class="calm"` plus `data-calm="on|off"` (see globals.css). */
export function applyCalm(on: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("calm", on);
  root.setAttribute("data-calm", on ? "on" : "off");
}

export function setCalm(on: boolean): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(PREF_KEYS.calm, on ? "on" : "off");
  } catch {
    // ignore
  }
  applyCalm(on);
  notifyPrefs();
}

export function notifyPrefs(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(PREF_EVENT));
  } catch {
    // ignore
  }
}

/**
 * Subscribe to any preference change: this tab (custom event), other tabs (`storage`) and the OS
 * reduced-motion setting. Returns an unsubscribe function (useSyncExternalStore-compatible).
 */
export function subscribePrefs(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onMotion = () => {
    applyCalm(getCalm());
    listener();
  };
  let mql: MediaQueryList | null = null;
  try {
    mql = typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION_QUERY) : null;
  } catch {
    mql = null;
  }
  window.addEventListener(PREF_EVENT, listener);
  window.addEventListener("storage", listener);
  mql?.addEventListener("change", onMotion);
  return () => {
    window.removeEventListener(PREF_EVENT, listener);
    window.removeEventListener("storage", listener);
    mql?.removeEventListener("change", onMotion);
  };
}

/**
 * Run this before first paint so calm mode applies without a flash of motion. In the root layout
 * (the lint config bans dangerouslySetInnerHTML):
 *   import Script from "next/script";
 *   <Script id="sd-calm" strategy="beforeInteractive" nonce={nonce}>{CALM_INIT_SCRIPT}</Script>
 * and put `suppressHydrationWarning` on <html>, because the class is set before React hydrates.
 */
export const CALM_INIT_SCRIPT = `(function(){try{var d=document.documentElement,s=null;try{s=localStorage.getItem(${JSON.stringify(
  PREF_KEYS.calm,
)})}catch(e){}var r=!!(window.matchMedia&&window.matchMedia(${JSON.stringify(
  REDUCED_MOTION_QUERY,
)}).matches);var on=s==="on"||(s!=="off"&&r);if(on)d.classList.add("calm");d.setAttribute("data-calm",on?"on":"off");var t=null;try{t=localStorage.getItem(${JSON.stringify(
  TIER_STORAGE_KEY,
)})}catch(e){}d.setAttribute("data-tier",on?"calm":t==="high"||t==="low"?t:"mid")}catch(e){}})();`;
