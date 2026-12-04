"use client";
// Small, device-local UI state for the curse area. Never sent anywhere.
// - localStorage: the player's OWN first name for `#f=` (FR-LINK-007), the once-per-device 18+ answer (§10.5.1
//   step 3), and "reminder seen today" flags (FR-TAPE-010).
// - sessionStorage: short-lived UI state (which node is mid-flow, the pass / candle link of this visit, and the
//   ghost name handed over by The Haunt's "Send them a tape").
// Ghost names, numbers, memories and pass labels are NOT stored here: they live only in lib/ghosts.
import { useCallback, useSyncExternalStore } from "react";

const EVT = "sd:local";

export const LOCAL_KEYS = {
  displayName: "sd.local.displayName",
  ageOk: "sd.local.ageOk",
  reminderSeen: "sd.curse.reminderSeen",
} as const;

export const SESSION_KEYS = {
  flow: "sd.curse.flow",
  pendingGhost: "sd.pendingGhost",
  passUrl: (nodeId: string, n: number) => `sd.curse.pass.${nodeId}.${n}`,
  candleUrl: (nodeId: string) => `sd.curse.candle.${nodeId}`,
} as const;

function store(kind: "local" | "session"): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStore(kind: "local" | "session", key: string): string | null {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeStore(kind: "local" | "session", key: string, value: string | null): void {
  try {
    const s = store(kind);
    if (!s) return;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    // storage unavailable (private mode, WebView): the value lives for this view only
  }
  try {
    window.dispatchEvent(new Event(EVT));
  } catch {
    // ignore
  }
}

function subscribe(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** A localStorage/sessionStorage string as React state (server snapshot: null, so hydration never mismatches). */
export function useStoredString(kind: "local" | "session", key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => readStore(kind, key),
    () => null,
  );
}

export const useDisplayName = () => useStoredString("local", LOCAL_KEYS.displayName) ?? "";
export const setDisplayName = (v: string) =>
  writeStore("local", LOCAL_KEYS.displayName, v.trim() ? v.slice(0, 30) : null);

export const useDeviceAgeOk = () => useStoredString("local", LOCAL_KEYS.ageOk) === "1";
export const rememberAgeOk = () => writeStore("local", LOCAL_KEYS.ageOk, "1");

/** Marks a node as "mid-flow" for this visit, so /curse opens on the step instead of the VCR overview. */
export const markFlow = (nodeId: string) => writeStore("session", SESSION_KEYS.flow, nodeId);
export const flowNodeId = () => readStore("session", SESSION_KEYS.flow);

/** `/t/<token>` from a pasted link (full URL, path or bare 22-char token). Keeps a `#f=` fragment if present. */
export function parseTapeLink(input: string): { token: string; hash: string } | null {
  const s = input.trim();
  if (!s) return null;
  const bare = /^([A-Za-z0-9_-]{22})$/.exec(s);
  if (bare?.[1]) return { token: bare[1], hash: "" };
  const m = /\/t\/([A-Za-z0-9_-]{22})(?:[/?][^#\s]*)?(#\S*)?/.exec(s);
  if (m?.[1]) return { token: m[1], hash: m[2] && /^#f=/.test(m[2]) ? m[2] : "" };
  return null;
}

/** Client-only booleans (in-app browser, URL hash) without hydration mismatches. */
export function useClientValue<T>(get: () => T, server: T, events: readonly string[] = []): T {
  const key = events.join(",");
  const sub = useCallback(
    (cb: () => void) => {
      if (typeof window === "undefined" || !key) return () => {};
      const list = key.split(",");
      for (const e of list) window.addEventListener(e, cb);
      return () => {
        for (const e of list) window.removeEventListener(e, cb);
      };
    },
    [key],
  );
  return useSyncExternalStore(sub, get, () => server);
}

/** Contact Picker API (Android Chrome only; FR-LINK-008). Reads only the chosen contact's name and number. */
type ContactsManagerLike = {
  select: (
    props: string[],
    opts?: { multiple?: boolean },
  ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
};
export function contactsApi(): ContactsManagerLike | null {
  if (typeof window === "undefined" || !("ContactsManager" in window)) return null;
  const n = navigator as Navigator & { contacts?: ContactsManagerLike };
  return n.contacts ?? null;
}
export const hasContactPicker = () => contactsApi() !== null;

/** "Tue 19:40" style time for "your next tape is ready …". */
export function formatWhen(iso: string, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
