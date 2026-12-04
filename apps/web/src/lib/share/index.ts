"use client";
// Share hand-off builders (§13.9). They run only in the browser; the server never builds a URL holding message text.
import { fitWhatsAppUrl, normalisePhoneDigits } from "@sd/copy/share-text";

export type Channel = "share" | "whatsapp" | "copy" | "sms";

export function isInAppBrowser(ua = typeof navigator !== "undefined" ? navigator.userAgent : ""): boolean {
  return /Instagram|FBAN|FBAV|FB_IAB|LinkedInApp|Line\/|Snapchat|Twitter for/i.test(ua) || /; wv\)/.test(ua);
}
export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
export const isIOS = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
export const canWebShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function" && !isInAppBrowser();

/** wa.me URL capped at 2,000 chars: trims the opener, never the link (§13.9 rule 4). */
export function whatsappUrl(text: string, link?: string, phone?: string | null) {
  const digits = phone ? normalisePhoneDigits(phone) : undefined;
  return fitWhatsAppUrl(text, link ?? "", "https://wa.me/", digits ?? undefined);
}
export function smsUrl(text: string) {
  const body = encodeURIComponent(text);
  return isIOS() ? `sms:&body=${body}` : `sms:?&body=${body}`;
}
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Open the best available channel. Returns the channel used (for whitelisted analytics only). */
export async function shareVia(channel: Channel, text: string, link?: string, phone?: string | null): Promise<{ ok: boolean; shortened?: boolean }> {
  const full = link ? `${text} ${link}`.trim() : text;
  switch (channel) {
    case "share":
      try {
        await navigator.share({ text: full });
        return { ok: true };
      } catch {
        return { ok: false };
      }
    case "whatsapp": {
      const { url, shortened } = whatsappUrl(text, link, phone);
      window.open(url, "_blank", "noopener");
      return { ok: true, shortened };
    }
    case "copy":
      return { ok: await copyText(full) };
    case "sms":
      window.location.href = smsUrl(full);
      return { ok: true };
  }
}

/** Fragment values (#f=, #k=) are read on the device only; browsers never send fragments to servers (§15.4 layer 5). */
export function readFragment(key: "f" | "k"): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const v = params.get(key);
  return v ? v.slice(0, 64) : null;
}
export function withNameFragment(url: string, displayName: string | null | undefined): string {
  const n = displayName?.trim();
  return n ? `${url}#f=${encodeURIComponent(n.slice(0, 30))}` : url;
}
