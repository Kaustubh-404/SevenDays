"use client";
// LitRow (ui-brief §6 /haunt, §5 H4): one friendship as a lit row on the shelf, not a card. The friend's tape lies on
// the shelf spine-out (Spine) with their name in handwriting, their Candle at the right end, and their paper-cut
// costume (ShadowPuppet) thrown on the wall behind it, all in a LightPool sized by the flame. The flame *is* the
// status: no visible number (the screen-reader sentence keeps it, FR-CANDLE-008). One primary action + an overflow.
//
// H4 plays when `relit` changes: a match flare at the wick (0–300 ms), the flame, pool and shadow grow and sharpen
// (300–900 ms), the "lit again" hand label replaces the band word (900–1300 ms), then `onRelitToast`. Calm: instant.
// Presentational: no data fetching, copy comes in as props. Reused by the /demo Haunt peek.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { CostumeId } from "@sd/contracts";
import { candleAriaLabel, candleState } from "@sd/haunt-core";
import { CANDLE_LABEL } from "@sd/copy";
import { Candle, BAND_WORD, type CandleBand } from "@/components/objects/Candle";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import { LightPool } from "@/components/objects/LightPool";
import { ShadowPuppet } from "@/components/objects/ShadowPuppet";
import { Spine } from "@/components/objects/Spine";
import { useT } from "@/lib/i18n";
import { useTimeline } from "@/lib/fx/useTimeline";
import { H4, H4_PUPPET_RISE_PX } from "@/lib/fx/timelines/h4";

export interface LitRowRelight {
  from: number;
  to: number;
  /** Bump to replay H4 (e.g. Date.now()). */
  seq: number;
}

export interface LitRowProps {
  /** DOM id of the row (the Haunt uses `bond-<id>` so "needs you" can scroll to it). */
  id?: string | undefined;
  /** The friend's display name: the spine label and the screen-reader sentence. */
  name: string;
  /** Their @handle, for the avatar's alt text. Never shown on the row. */
  handle?: string | undefined;
  costumeId: CostumeId;
  /** Signed photo URL (bonds only); the costume is used when absent. */
  photoUrl?: string | null | undefined;
  /** 0–100; the screen-reader sentence shows floor(flame). */
  flame: number;
  band: CandleBand;
  /** Makes the name a link (to /u/<handle>). */
  profileHref?: string | undefined;
  /** A Sticker on the spine label (e.g. the demo bot's "DEMO GHOST · bot"). */
  sticker?: ReactNode;
  /** One plain line under the spine (the candle line). No digits: no "4 days ago", no handles. */
  line?: ReactNode;
  /** The one primary action (Play). */
  primary?: ReactNode;
  /** The overflow trigger (⋯) that opens the friend's sheet. */
  overflow?: ReactNode;
  /** Makes the candle itself a button ("strike a match"), e.g. Relight. */
  candleAction?:
    | {
        label: string;
        onClick: () => void;
        disabled?: boolean | undefined;
        busy?: boolean | undefined;
      }
    | undefined;
  /** H4 trigger: the flame rose from → to. */
  relit?: LitRowRelight | null | undefined;
  /** Called at H4's toast beat (1300 ms; 0 under Calm). */
  onRelitToast?: (() => void) | undefined;
  /** Hand label shown after a relight ("lit again"). */
  litAgainLabel?: string | undefined;
  as?: "li" | "div" | undefined;
  className?: string | undefined;
}

const EASE = "cubic-bezier(0.23,1,0.32,1)";

/** The hand label under a row: the band word, lower-case (pure, for tests and the demo). */
export function bandHand(band: CandleBand, word = BAND_WORD[band]): string {
  return word.toLocaleLowerCase();
}

export function LitRow({
  id,
  name,
  handle,
  costumeId,
  photoUrl,
  flame,
  band,
  profileHref,
  sticker,
  line,
  primary,
  overflow,
  candleAction,
  relit,
  onRelitToast,
  litAgainLabel = "lit again",
  as: As = "li",
  className,
}: LitRowProps) {
  const { t, lang } = useT();
  // During H4 the row shows the old flame until the 300 ms beat; otherwise it follows the prop.
  const [anim, setAnim] = useState<{ flame: number; rising: boolean } | null>(null);
  const [litAgain, setLitAgain] = useState(false);
  const flare = useRef<HTMLSpanElement>(null);
  const toastRef = useRef(onRelitToast);
  useEffect(() => {
    toastRef.current = onRelitToast;
  });

  const h4 = useTimeline(H4, {
    match: () =>
      flare.current?.animate(
        [
          { opacity: 0, transform: "scale(0.6)" },
          { opacity: 1, transform: "scale(1)", offset: 0.35 },
          { opacity: 0, transform: "scale(1.15)" },
        ],
        { duration: 300, easing: "ease-out" },
      ),
    flame: () => setAnim((a) => (a ? { flame: relit?.to ?? flame, rising: true } : null)),
    label: () => setLitAgain(true),
    toast: () => {
      setAnim(null);
      toastRef.current?.();
    },
  });

  const seq = relit?.seq;
  useEffect(() => {
    if (seq === undefined || !relit) return;
    queueMicrotask(() => {
      setLitAgain(false);
      setAnim({ flame: relit.from, rising: false });
      void h4.play();
    });
    // replay only when the trigger changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);

  const shown = anim ? anim.flame : flame;
  const shownBand: CandleBand = anim ? candleState(shown) : band;
  const h = Math.max(0, Math.min(100, shown)) / 100;
  const word = lang === "en" ? BAND_WORD[shownBand] : t(CANDLE_LABEL[shownBand]);
  const hand = litAgain && band !== "ghosting" ? litAgainLabel : bandHand(shownBand, word);
  const rise = anim && !anim.rising ? H4_PUPPET_RISE_PX : 0;

  const candle = (
    <span className="relative inline-flex items-end">
      {/* the pool right at the flame; grows with it (transform + opacity only) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-36 rounded-full calm:transition-none"
        style={{
          transform: `translate(-50%, -50%) scale(${0.55 + 0.45 * h})`,
          opacity: shownBand === "ghosting" ? 0.15 : 0.35 + 0.65 * h,
          transition: `transform 600ms ${EASE}, opacity 600ms ${EASE}`,
          background:
            "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 26%, transparent), color-mix(in oklab, var(--lantern) 10%, transparent) 55%, transparent)",
        }}
      />
      <Candle flame={shown} band={shownBand} size="md" decorative />
      <span
        ref={flare}
        aria-hidden="true"
        className="pointer-events-none absolute -top-5 left-1/2 -ml-6 size-12 rounded-full opacity-0"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 75%, transparent), transparent)",
        }}
      />
    </span>
  );

  return (
    <As id={id} data-band={band} className={`relative scroll-mt-24 pt-12 ${className ?? ""}`}>
      <LightPool intensity={shownBand === "ghosting" ? 0.05 : h} spread={12} className="relative">
        <div className="relative">
          {/* the paper-cut costume on the wall behind the candle; follows the flame (blur 6→2, opacity .15→.6) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 right-0 z-0 calm:transition-none"
            style={{ transform: `translateY(${rise}px)`, transition: `transform 600ms ${EASE}` }}
          >
            <ShadowPuppet costumeId={costumeId} flame={shown} band={shownBand} size={40} />
          </span>
          <Spine
            className="z-[1]"
            sticker={sticker}
            title={
              <span className="flex min-w-0 items-center gap-2">
                <CostumeAvatar
                  costumeId={costumeId}
                  photoUrl={photoUrl}
                  ghosting={shownBand}
                  handle={handle}
                  size={32}
                  alt=""
                />
                {profileHref ? (
                  <Link
                    href={profileHref}
                    className="inline-flex min-h-11 min-w-0 items-center truncate text-ink no-underline hover-fine:underline"
                  >
                    {name}
                  </Link>
                ) : (
                  <span className="truncate">{name}</span>
                )}
              </span>
            }
          >
            <span className="relative inline-flex min-h-11 min-w-11 items-end justify-center">
              {candle}
              {candleAction ? (
                // the candle itself strikes a match: a 44 px hit area over it (no text inside, so the name is the label)
                <button
                  type="button"
                  onClick={candleAction.onClick}
                  disabled={candleAction.disabled || candleAction.busy}
                  aria-busy={candleAction.busy || undefined}
                  aria-label={candleAction.label}
                  className="absolute inset-0 min-h-11 min-w-11 rounded-key disabled:cursor-not-allowed"
                />
              ) : null}
            </span>
          </Spine>
        </div>
        <p className="sr-only">{candleAriaLabel(band, flame, name)}</p>
        <div className="relative z-[1] mt-2 flex items-center gap-3 pl-2">
          <div className="min-w-0 flex-1">
            <p
              aria-hidden="true"
              data-hand-label
              className="font-hand text-hand leading-6 text-bone transition-opacity duration-200 calm:transition-none"
            >
              {hand}
            </p>
            {line ? <p className="text-sm text-bone-dim [text-wrap:pretty]">{line}</p> : null}
          </div>
          {primary || overflow ? (
            <div className="flex shrink-0 items-center gap-2">
              {primary}
              {overflow}
            </div>
          ) : null}
        </div>
      </LightPool>
    </As>
  );
}

/** An empty slot on the shelf: a blank spine, "Reserved for ______" (brief §6 /haunt, empty Haunt). */
export function ReservedSpine({
  label,
  srLabel,
  as: As = "li",
}: {
  label: string;
  srLabel: string;
  as?: "li" | "div";
}) {
  return (
    <As className="relative pt-6" data-reserved>
      <Spine empty title={<span aria-hidden="true">{label}</span>} />
      <span className="sr-only">{srLabel}</span>
    </As>
  );
}
