"use client";
// A seat: Lantern (seat 0, the matches mark) or Ghost (seat 1, the ghost mark), with the player's costume (§9.1).
// No card: the avatar, the role in the spine face and the name. Kavya always carries "DEMO GHOST · bot".
import { CostumeAvatar } from "@/components/objects";
import { useFeatureT } from "@/lib/i18n";
import { cx, type SeatInfo } from "./core";
import { ARCADE_STRINGS } from "./strings";
import { Icon } from "@/components/shared/Icon";

/** Seat marks: seat 0 holds the flame, seat 1 the ghost (never colour alone). */
export const SEAT_ICON = ["matches", "ghost"] as const;

/** The honest bot label, word for word (FR-DEMO-003). */
export function BotText({ className }: { className?: string }) {
  return (
    <span className={cx("whitespace-nowrap font-spine text-xs text-bone-dim", className)}>
      DEMO GHOST <span aria-hidden="true">·</span>
      <span className="sr-only">,</span> bot
    </span>
  );
}

export interface SeatBadgeProps {
  info: SeatInfo;
  /** This seat owes a move now. */
  active?: boolean;
  /** Presence on the room channel (live games). */
  online?: boolean;
  align?: "start" | "end";
}

export function SeatBadge({ info, active = false, online, align = "start" }: SeatBadgeProps) {
  const ft = useFeatureT(ARCADE_STRINGS);
  const role = info.seat === 0 ? ft("lantern") : ft("ghost");
  const name = info.isYou
    ? ft("you")
    : info.handle
      ? info.bot
        ? info.handle
        : `@${info.handle}`
      : "…";
  return (
    <div
      className={cx(
        "flex min-w-0 items-center gap-2 py-1",
        align === "end" && "flex-row-reverse text-right",
      )}
    >
      {info.costumeId ? (
        <CostumeAvatar
          costumeId={info.costumeId}
          size={40}
          {...(info.handle ? { handle: info.handle } : {})}
        />
      ) : (
        <span
          aria-hidden="true"
          className="paper flex size-10 shrink-0 items-center justify-center rounded-full"
        >
          <Icon name={SEAT_ICON[info.seat]} className="size-5 text-ink" />
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="flex items-center gap-1 font-spine text-xs text-bone-dim">
          {role} <Icon name={SEAT_ICON[info.seat]} className="size-4" />
        </span>
        <span className={cx("truncate text-base text-bone", active && "font-semibold")}>
          {name}
          {online ? <span className="text-sm text-bone-dim"> · {ft("here")}</span> : null}
        </span>
        {info.bot ? <BotText className="mt-0.5 self-start" /> : null}
      </span>
    </div>
  );
}
