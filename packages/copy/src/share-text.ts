// Prefilled share texts and WhatsApp / SMS hand-off URLs (§13.9, §17.12 CP-WA-*, §8.9 hand-offs).
// Pure builders. They run only on the device: the server never builds a URL containing a person's message.
import type { Lang, SummonKind } from "@sd/contracts";
import { t } from "./translate";
import type { CopyId } from "./translate";

export const WA_BASE = "https://wa.me/";
/** The whole wa.me URL must stay at or below this many characters (§13.9 rule 4). */
export const WA_URL_MAX = 2000;

// ── Prefilled texts ─────────────────────────────────────────────────────────────────────────────────────────

/** Pass message (CP-WA-01). The link carries `#f=` inside the text; encoding turns `#` into `%23`. */
export const passMessage = (lang: Lang, link: string) => t("CP-WA-01", lang, { link });
/** Self reminder (CP-WA-02). `friendName` is the local ghost name: build this only on the device. */
export const selfReminderMessage = (lang: Lang, friendName: string) =>
  t("CP-WA-02", lang, { friend: friendName });
/** Remembered-link suffix appended to the reach-out (CP-WA-03). */
export const rememberedLinkSuffix = (lang: Lang, link: string) => t("CP-WA-03", lang, { link });
/** Game turn nudge (CP-WA-04). */
export const gameTurnMessage = (lang: Lang, link: string) => t("CP-WA-04", lang, { link });
/** "Tell me more" from Since We Last Spoke (CP-WA-05). */
export const tellMeMoreMessage = (lang: Lang, statement: string) =>
  t("CP-WA-05", lang, { statement });
/** Haunt-me invite (CP-WA-06). */
export const hauntMeMessage = (lang: Lang, link: string) => t("CP-WA-06", lang, { link });
/** Summon confirmed (CP-WA-07). */
export const summonConfirmMessage = (
  lang: Lang,
  v: { title: string; date: string; time: string },
) => t("CP-WA-07", lang, v);
/** Summon invite (§13.9: "You've been summoned 🕯 {title} — pick a time: {url}"). */
export const summonInviteMessage = (lang: Lang, title: string, link: string) =>
  t("CP-WA-summon", lang, { title, link });
/** Relight nudge (§13.9: "🕯 lit a candle for you on Seven Days"). */
export const relightMessage = (lang: Lang) => t("CP-WA-relight", lang);

const HANDOFF: Record<SummonKind, CopyId> = {
  call: "CP-SUMMON-handoff_call",
  meet: "CP-SUMMON-handoff_meet",
  game_night: "CP-SUMMON-handoff_game_night",
  watch: "CP-SUMMON-handoff_watch",
};
/** Per-kind hand-off text after a summon is confirmed (§8.9). */
export const summonHandoffMessage = (
  lang: Lang,
  kind: SummonKind,
  v: { title: string; date: string; time: string },
) => t(HANDOFF[kind], lang, v);

/**
 * The reach-out to a ghost: the user's (edited) opener plus, if the candle toggle is on, the CP-WA-03 suffix.
 * Returns the two parts so `fitWhatsAppUrl` can shorten the opener and never the link.
 */
export function reachOutParts(
  opener: string,
  lang: Lang,
  candleLink?: string | null,
): { text: string; tail: string } {
  return { text: opener, tail: candleLink ? rememberedLinkSuffix(lang, candleLink) : "" };
}

// ── URLs ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Replaces lone UTF-16 surrogates (which `encodeURIComponent` rejects) with U+FFFD. */
export function wellFormed(s: string): string {
  return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "�");
}

function graphemes(s: string): string[] {
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Seg)
    return Array.from(new Seg(undefined, { granularity: "grapheme" }).segment(s), (x) => x.segment);
  return Array.from(s);
}

export interface FittedWhatsApp {
  /** The wa.me URL, at most WA_URL_MAX characters. */
  readonly url: string;
  /** True when the opener was trimmed: show "We shortened it to fit WhatsApp" (CP-CURSE-wa_shortened). */
  readonly shortened: boolean;
  /** The exact message the URL carries (after any trimming). */
  readonly message: string;
}

const ELLIPSIS = "…";

/**
 * Builds `https://wa.me/<digits>?text=<encoded>` for `text` followed by `link` (joined by `separator`), keeping
 * the full URL ≤ 2,000 characters by trimming `text` at a grapheme (preferably word) boundary and adding "…".
 * The link is never trimmed. `digits` are E.164 digits without "+" (see `normalisePhoneDigits`); omit them to
 * open WhatsApp's contact chooser. Throws RangeError only if the link alone cannot fit (our links are short).
 */
export function fitWhatsAppUrl(
  text: string,
  link: string | null | undefined,
  base: string = WA_BASE,
  digits?: string,
  separator = "\n\n",
): FittedWhatsApp {
  if (digits !== undefined && !/^\d{1,15}$/.test(digits))
    throw new RangeError("digits must be 1–15 ASCII digits");
  const tail = link ?? "";
  const compose = (body: string) =>
    tail === "" ? body : body === "" ? tail : `${body}${separator}${tail}`;
  const urlFor = (message: string) =>
    `${base}${digits ?? ""}?text=${encodeURIComponent(wellFormed(message))}`;

  const full = compose(text);
  const fullUrl = urlFor(full);
  if (fullUrl.length <= WA_URL_MAX) return { url: fullUrl, shortened: false, message: full };

  const g = graphemes(text);
  const fits = (k: number) =>
    urlFor(compose(g.slice(0, k).join("") + ELLIPSIS)).length <= WA_URL_MAX;
  if (!fits(0)) {
    const bare = urlFor(tail);
    if (tail !== "" && bare.length <= WA_URL_MAX)
      return { url: bare, shortened: true, message: tail };
    throw new RangeError("link is too long for a WhatsApp URL");
  }
  // Largest k with fits(k); encoded length grows with k, so binary search.
  let lo = 0;
  let hi = g.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  let cut = lo;
  // Prefer a word boundary if it doesn't throw away more than 40% of what fits.
  for (let i = lo - 1; i >= Math.floor(lo * 0.6) && i > 0; i--) {
    if (/^\s+$/u.test(g[i] ?? "")) {
      cut = i;
      break;
    }
  }
  const body =
    g
      .slice(0, cut)
      .join("")
      .replace(/[\s,;:–—-]+$/u, "") + ELLIPSIS;
  const message = compose(body);
  return { url: urlFor(message), shortened: true, message };
}

/** `sms:` hand-off (§13.9 rule 5.4): `sms:?&body=` on Android, `sms:&body=` on iOS. */
export function smsUrl(text: string, platform: "android" | "ios"): string {
  return `${platform === "ios" ? "sms:&body=" : "sms:?&body="}${encodeURIComponent(wellFormed(text))}`;
}

/**
 * E.164 digits without "+" (§13.9 rule 3), or null if it can't be a phone number (fewer than 8 or more than
 * 15 digits). A leading "+" or "00" means the number already has a country code. Otherwise a national number is
 * assumed: an 11-digit number with a trunk "0" loses it, and a 10-digit number gets `defaultCountryCode`
 * ("91": "a 10-digit Indian number gets 91 prefixed"). Devanagari digits are accepted.
 */
export function normalisePhoneDigits(input: string, defaultCountryCode = "91"): string | null {
  const ascii = input.replace(/[०-९]/g, (d) => String((d.codePointAt(0) ?? 0x966) - 0x966));
  const international = /^\s*\+/.test(ascii);
  let digits = ascii.replace(/\D/g, "");
  if (!international) {
    if (digits.startsWith("00")) {
      digits = digits.slice(2);
    } else {
      if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
      if (digits.length === 10) digits = `${defaultCountryCode.replace(/\D/g, "")}${digits}`;
    }
  }
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}
