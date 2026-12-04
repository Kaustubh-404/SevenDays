"use client";
// UI language: English + Hinglish at P0, Hindi (Devanagari) as a stretch toggle (§4.1). Strings come from @sd/copy;
// the choice lives in localStorage only.
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { t as translate, type CopyId } from "@sd/copy";
import type { Lang } from "@sd/contracts";

const KEY = "sd.pref.lang";
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (id: CopyId, vars?: Record<string, string | number>) => string };
const LangContext = createContext<Ctx | null>(null);

const LANG_EVENT = "sd:lang";
function readLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "en" || v === "hinglish" || v === "hi") return v;
  } catch {
    /* storage unavailable */
  }
  return "en";
}
function subscribeLang(cb: () => void) {
  window.addEventListener(LANG_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(LANG_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function LangProvider({ children }: { children: ReactNode }) {
  // server render and hydration use English; the stored choice applies right after (no mismatch)
  const lang = useSyncExternalStore(subscribeLang, readLang, () => "en" as Lang);
  useEffect(() => {
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);
  const t = useCallback((id: CopyId, vars?: Record<string, string | number>) => translate(id, lang, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useT() {
  const c = useContext(LangContext);
  if (!c) return { lang: "en" as Lang, setLang: () => {}, t: (id: CopyId, vars?: Record<string, string | number>) => translate(id, "en", vars) };
  return c;
}

/**
 * Feature-local string tables (features/<name>/strings.ts): `{ en: {...}, hinglish: {...}, hi: {...} }` with the same
 * keys in every language. Used for UI microcopy that isn't in the §17.12 deck, so feature work never edits the shared
 * copy files concurrently. Guard G2 lints these files too (banned words, key parity).
 */
export type FeatureStrings<K extends string> = { en: Record<K, string>; hinglish: Record<K, string>; hi: Record<K, string> };
export function useFeatureT<K extends string>(table: FeatureStrings<K>) {
  const { lang } = useT();
  return useCallback(
    (key: K, vars?: Record<string, string | number>) => {
      const raw = table[lang]?.[key] || table.en[key];
      return vars ? raw.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (w, k: string) => (k in vars ? String(vars[k]) : w)) : raw;
    },
    [lang, table],
  );
}
