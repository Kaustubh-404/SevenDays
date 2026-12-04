"use client";
// Shared room header (brief §6 "/g/[room], shared header"): the friend's lit row shrunk into the header — their
// costume with its shadow on the wall behind, their name, and a small candle — with the turn state in handwriting
// ("your move" / "Meera is thinking…"). Above it a quiet label line: the game, the room version, its expiry and the
// RoomMenu. Kavya carries "DEMO GHOST · bot" next to her name.
//
// The candle is decorative: the room projection carries no bond flame (spec-decision candidate), so it shows a
// middling flame that grows when a game finishes (H6's last step, or the finished state), matching the +25 relight.
import type { ReactNode } from "react";
import { Candle, CostumeAvatar, LightPool, ShadowPuppet } from "@/components/objects";
import { Icon } from "@/components/shared/Icon";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, daysLeft, gameName, opponentOf, seatName, useNow, type ArcadeView } from "./core";
import { useCandleGrown } from "./room-fx";
import { BotText, SEAT_ICON } from "./SeatBadge";
import { TurnIndicator } from "./TurnIndicator";
import { ARCADE_STRINGS } from "./strings";

export interface RoomChromeProps {
  view: ArcadeView;
  /** RoomMenu trigger. */
  menu?: ReactNode;
  /** Opponent presence on the room channel. */
  partnerOnline?: boolean;
  /** Bot games: DEMO GHOST · bot, no expiry. */
  demo?: boolean;
  className?: string;
}

/** The header candle's height: a middling flame, grown by the +25 a finished game adds. Pure. */
export function headerFlame(finished: boolean, grown: boolean): number {
  return finished || grown ? 75 : 50;
}

export function RoomChrome({
  view,
  menu,
  partnerOnline,
  demo = false,
  className,
}: RoomChromeProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const now = useNow();
  const grown = useCandleGrown(view.roomId);
  const days = daysLeft(view.expiresAt, now);
  const opp = opponentOf(view);
  const finished = view.status === "finished";
  const flame = headerFlame(finished, grown);
  const showCandle = view.bonded || opp.bot;
  return (
    <header className={cx("flex flex-col gap-1", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="font-spine text-sm text-bone">
          <span className="sr-only">Playing </span>
          {gameName(view.kind)}
        </p>
        <span className="ml-auto flex items-center gap-3 text-sm text-bone-dim tabular-nums">
          <span>{ft("version", { n: String(view.version).padStart(4, "0") })}</span>
          {!demo && view.status !== "finished" && view.status !== "abandoned" ? (
            <span>{days === 0 ? ft("burnsToday") : t("CP-GAME-burns_out", { n: days })}</span>
          ) : null}
        </span>
        {menu}
      </div>
      <LightPool
        intensity={flame / 100}
        spread={20}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 pl-1 pr-2"
      >
        <span className="relative flex shrink-0 items-end">
          {opp.costumeId ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 left-1/2 -z-10 -translate-x-1/2"
            >
              <ShadowPuppet costumeId={opp.costumeId} flame={flame} size={28} />
            </span>
          ) : null}
          {opp.costumeId ? (
            <CostumeAvatar
              costumeId={opp.costumeId}
              size={44}
              {...(opp.handle ? { handle: opp.handle } : {})}
            />
          ) : (
            <span
              aria-hidden="true"
              className="paper flex size-11 items-center justify-center rounded-full"
            >
              <Icon name={SEAT_ICON[opp.seat]} className="size-5 text-ink" />
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold text-bone">
            <span className="truncate">{opp.handle || opp.bot ? seatName(opp) : "…"}</span>
            {opp.bot ? <BotText /> : null}
          </p>
          <p className="flex items-center gap-1 text-sm text-bone-dim">
            {opp.seat === 0 ? ft("lantern") : ft("ghost")}
            <Icon name={SEAT_ICON[opp.seat]} className="size-4" />
            {partnerOnline ? <span>· {ft("here")}</span> : null}
          </p>
        </div>
        {showCandle ? <Candle flame={flame} band="lit" size="sm" decorative /> : null}
        <TurnIndicator view={view} className="basis-full text-right sm:basis-auto" />
      </LightPool>
    </header>
  );
}
