// Small pure helpers shared by The Haunt screens.
import { DISPLAY_NAME_PATTERN, type BondEventKind, type Lang } from "@sd/contracts";
import { displayFlame } from "@sd/haunt-core";
import type { HauntKey } from "./strings";

export type FT = (key: HauntKey, vars?: Record<string, string | number>) => string;

/** "3 days ago", "yesterday", "just now"… relative to `nowMs` (server-corrected where possible). */
export function ago(iso: string, nowMs: number, ft: FT): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const diff = Math.max(0, nowMs - then);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return ft("ago_now");
  if (min < 60) return ft("ago_min", { n: min });
  const hours = Math.floor(min / 60);
  if (hours < 24) return ft("ago_hour", { n: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return ft("ago_yesterday");
  return ft("ago_days", { n: days });
}

/** Days-granularity version for candles ("today", "yesterday", "4 days ago"). */
export function agoDays(iso: string, nowMs: number, ft: FT): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const days = Math.floor(Math.max(0, nowMs - then) / 86_400_000);
  if (days === 0) return ft("ago_today");
  if (days === 1) return ft("ago_yesterday");
  return ft("ago_days", { n: days });
}

export const KIND_KEY: Record<BondEventKind, HauntKey> = {
  formed: "kind_formed",
  game_move: "kind_game_move",
  game_finished: "kind_game_finished",
  polaroid_tag: "kind_polaroid_tag",
  reaction: "kind_reaction",
  summon_vote: "kind_summon_vote",
  summon_confirmed: "kind_summon_confirmed",
  relight: "kind_relight",
};

/** The value the UI shows for a flame (§8.6: floor). */
export const shownFlame = (flame: number): number => displayFlame(flame);

const NEXT_PREFIXES = ["/r/", "/h/", "/g/", "/s/", "/haunt", "/u/"];

/**
 * `?next=` after claiming a Haunt: only same-origin paths under /r/, /h/, /g/, /s/, /haunt or /u/ are honoured. A
 * `#…` fragment encoded inside `next` is kept (it never reaches our server once decoded client-side).
 */
export function safeNext(raw: string | null | undefined, origin: string): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname;
  const ok = NEXT_PREFIXES.some((p) =>
    p.endsWith("/")
      ? path.startsWith(p) && path.length > p.length
      : path === p || path.startsWith(`${p}/`),
  );
  if (!ok) return null;
  return `${path}${url.search}${url.hash}`;
}

/** Reads `next` from `?next=` or, for links that must keep secrets off the query string, `#next=`. */
export function readNextParam(): string | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("next");
  if (q) return q;
  const h = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("next");
  return h;
}

export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return d.toDateString();
  }
}

export const browserTz = (): string | undefined => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && /^[A-Za-z0-9_+\-/]+$/.test(tz) ? tz : undefined;
  } catch {
    return undefined;
  }
};

/** sessionStorage key the /curse flow reads to pre-label a new tape's ghost (FR-CANDLE-007). Local UI state only. */
export const PENDING_GHOST_KEY = "sd.pendingGhost";

/** FR-PROF-005: 2–30 characters, letters (any script), spaces, ' and -. Mirrors the contract's DisplayName. */
export function validDisplayName(v: string): boolean {
  const s = v.trim();
  return s.length >= 2 && s.length <= 30 && DISPLAY_NAME_PATTERN.test(s);
}
