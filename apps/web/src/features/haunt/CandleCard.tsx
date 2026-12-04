"use client";
// CandleCard (§17.2.9, §17.4; ui-brief §6 /haunt): one bond's candle, now a lit row on the shelf (LitRow), not a card.
// The flame is the status: the band word in handwriting and the Candle; no visible number. The screen-reader sentence
// is candleAriaLabel ("Candle with Meera: flickering, 62 of 100"; FR-CANDLE-008). One primary action (Play) plus
// an overflow; HauntHome renders LitRow directly with its friend sheet, this wrapper keeps the old entry point.
// BondActions is the three-key action set used on /u/[handle].
import Link from "next/link";
import type { BondListItem } from "@sd/contracts";
import { CANDLE_LINE } from "@sd/copy";
import { Icon } from "@/components/shared/Icon";
import { useT, useFeatureT } from "@/lib/i18n";
import { hauntStrings } from "./strings";
import { LitRow, type LitRowRelight } from "./LitRow";

export function BondActions({
  handle,
  name,
  bondId,
  disabled,
  busy,
  onRelight,
}: {
  handle: string;
  name: string;
  bondId: string;
  disabled: boolean;
  busy: boolean;
  onRelight: (bondId: string) => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const h = encodeURIComponent(handle);
  const off = disabled ? "pointer-events-none opacity-55" : "";
  return (
    <div className="grid grid-cols-3 gap-2">
      <Link
        href={`/arcade?with=${h}`}
        aria-label={ft("play_aria", { name })}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        className={`key key-lantern min-h-11 min-w-0 px-2 text-sm normal-case tracking-normal no-underline ${off}`}
      >
        <Icon name="game" className="size-4 shrink-0" />
        {t("CP-PROF-play")}
      </Link>
      <Link
        href={`/summons?new=1&with=${h}`}
        aria-label={ft("summon_aria", { name })}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        className={`key key-ghost min-h-11 min-w-0 px-2 text-sm normal-case tracking-normal no-underline ${off}`}
      >
        <Icon name="calendar-plus" className="size-4 shrink-0" />
        {t("CP-PROF-summon")}
      </Link>
      <button
        type="button"
        onClick={() => onRelight(bondId)}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
        aria-label={ft("relight_aria", { name })}
        className="key key-ghost min-h-11 min-w-0 px-2 text-sm normal-case tracking-normal"
      >
        <Icon name="matches" className="size-4 shrink-0" />
        {t("CP-PROF-relight")}
      </button>
    </div>
  );
}

export function CandleCard({
  bond,
  offline,
  busy,
  onRelight,
  onMore,
  relit,
  onRelitToast,
}: {
  bond: BondListItem;
  offline: boolean;
  busy: boolean;
  onRelight: (bondId: string) => void;
  onMore: (bond: BondListItem) => void;
  relit?: LitRowRelight | null;
  onRelitToast?: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const name = bond.other.displayName;
  const h = encodeURIComponent(bond.other.handle);
  return (
    <LitRow
      id={`bond-${bond.id}`}
      name={name}
      handle={bond.other.handle}
      costumeId={bond.other.avatar.costumeId}
      photoUrl={bond.other.avatar.kind === "photo" ? bond.other.avatar.url : null}
      flame={bond.flame}
      band={bond.candle}
      profileHref={`/u/${h}`}
      line={t(CANDLE_LINE[bond.candle], { name })}
      litAgainLabel={ft("lit_again")}
      relit={relit ?? null}
      onRelitToast={onRelitToast}
      candleAction={{
        label: ft("relight_aria", { name }),
        onClick: () => onRelight(bond.id),
        disabled: offline,
        busy,
      }}
      primary={
        <Link
          href={`/arcade?with=${h}`}
          aria-label={ft("play_aria", { name })}
          aria-disabled={offline || undefined}
          tabIndex={offline ? -1 : undefined}
          className={`key key-lantern min-h-11 px-4 text-sm no-underline ${offline ? "pointer-events-none opacity-55" : ""}`}
        >
          <Icon name="game" className="size-4" />
          {t("CP-PROF-play")}
        </Link>
      }
      overflow={
        <button
          type="button"
          onClick={() => onMore(bond)}
          aria-label={ft("row_more", { name })}
          aria-haspopup="dialog"
          className="key key-ghost size-11 min-h-11 px-0"
        >
          <Icon name="more" className="size-5" />
        </button>
      }
    />
  );
}
