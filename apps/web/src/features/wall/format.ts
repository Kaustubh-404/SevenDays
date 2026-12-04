// Pure formatting helpers for the Memory Wall (no React).
import type { Lang } from "@sd/contracts";

/** FNV-1a 32-bit: a stable hash of the Polaroid id, so each card keeps its own tilt across renders and devices. */
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A 1–2° tilt, left or right, derived from the id (§8.8 "Look"). Calm mode removes it in CSS. */
export function tiltFor(id: string): number {
  const h = fnv1a(id);
  const sign = h & 1 ? 1 : -1;
  const mag = 1 + ((h >>> 1) % 101) / 100; // 1.00 … 2.00
  return Math.round(sign * mag * 100) / 100;
}

/** The OSD date stamp body: "03 DEC 2026" (the copy adds the ▶). Rendered in the viewer's zone. */
export function stampDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month").slice(0, 3).toUpperCase()} ${get("year")}`;
}

const RTF_LOCALE: Record<Lang, string> = { en: "en", hinglish: "en-IN", hi: "hi" };

/** "3 hours ago", "yesterday", "2 weeks ago" — Intl only, in the UI language. */
export function relativeDate(iso: string, now: Date, lang: Lang): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diffS = Math.round((then - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(RTF_LOCALE[lang], { numeric: "auto" });
  const abs = Math.abs(diffS);
  if (abs < 60) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(diffS / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(diffS / 3600), "hour");
  if (abs < 7 * 86_400) return rtf.format(Math.round(diffS / 86_400), "day");
  if (abs < 30 * 86_400) return rtf.format(Math.round(diffS / (7 * 86_400)), "week");
  if (abs < 365 * 86_400) return rtf.format(Math.round(diffS / (30 * 86_400)), "month");
  return rtf.format(Math.round(diffS / (365 * 86_400)), "year");
}

/** An absolute date for tooltips and screen readers: "3 Dec 2026, 7:30 pm". */
export function fullDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

/** NEW RELEASE window (ui-brief §6 /wall): a Polaroid wears the sticker for 24 h after it was posted. */
export const NEW_RELEASE_MS = 24 * 60 * 60 * 1000;

/** True while a Polaroid is under 24 h old (by the server clock). A future or unparsable date is never new. */
export function isNewRelease(createdAtIso: string, now: Date): boolean {
  const then = new Date(createdAtIso).getTime();
  const at = now.getTime();
  if (Number.isNaN(then) || Number.isNaN(at)) return false;
  const age = at - then;
  return age >= 0 && age < NEW_RELEASE_MS;
}
