import { z } from "zod";

export const Uuid = z.uuid();
export type Uuid = string;
/** 128-bit link token, base64url, 22 chars (§13.1.7). */
export const LinkToken = z.string().regex(/^[A-Za-z0-9_-]{22}$/, "Invalid link token");
export const ClientEventId = z.uuid();
export const IsoDate = z.iso.datetime({ offset: true });

/** Handle rules (§8.2, FR-PROF-002). Stored lowercase; compared case-insensitively. */
export const HANDLE_PATTERN = /^[a-z][a-z0-9_.]{2,19}$/;
export function normaliseHandleInput(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}
export function isHandleShapeValid(h: string): boolean {
  return HANDLE_PATTERN.test(h) && !h.includes("..") && !h.endsWith(".");
}
export const Handle = z
  .string()
  .transform((s) => normaliseHandleInput(s))
  .refine(isHandleShapeValid, { message: "Invalid handle" });

/** Display name: 2–30 chars, any script, letters/spaces/'/- (FR-PROF-005). */
export const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} '’\-]{0,28}[\p{L}\p{M}]$/u;
export const DisplayName = z
  .string()
  .trim()
  .min(2)
  .max(30)
  .refine((s) => DISPLAY_NAME_PATTERN.test(s), { message: "Letters, spaces, ' and - only" });
/** One-line epitaph ≤ 80 chars. */
export const Epitaph = z
  .string()
  .trim()
  .max(80)
  .refine((s) => !/[\r\n]/.test(s), { message: "One line only" });

export const IanaTz = z.string().min(1).max(64).regex(/^[A-Za-z0-9_+\-/]+$/);

/** URL / email / phone detectors shared by the AI re-check, captions and statements (§14.2, §15). */
export const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|in|org|net|io|app|co|me|ly|gg|xyz|dev|ai)\b(?:\/\S*)?/i;
export const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
export function hasLongDigitRun(s: string, min = 7): boolean {
  const collapsed = s.replace(/[\s\-.()+]/g, "");
  return new RegExp(`\\d{${min},}`).test(collapsed);
}
export function containsPii(s: string): boolean {
  return hasLongDigitRun(s) || EMAIL_RE.test(s) || URL_RE.test(s);
}

export const Cursor = z.string().max(200);
