"use client";
// TicketStub (docs/design/ui-brief.md §3, §6 /summons): an ADMIT ONE stub (`.paper-card`; the S5 stub scan replaces
// the texture later) for one showtime. A perforated edge separates the stub half from the ticket: a CSS mask of
// radial holes on the real paper. Voting tears it: the stub half slides 8 px away and turns 3° with the `tear` cue
// (a no-op before the first gesture); Calm moves it instantly. With `onTear` the ticket is one <button> whose
// accessible name is its label ("Vote for Saturday 7 pm" passed in as `ariaLabel`, or the visible label);
// aria-pressed says whether it is torn, so the vote state is in words, not only in the motion.
import type { ReactNode } from "react";
import { haptic } from "@/lib/fx/haptics";
import { sound } from "@/lib/sound";

export interface TicketStubProps {
  /** The showtime ("Sat 7 pm"). */
  label: ReactNode;
  /** Printed on the stub half ("ADMIT ONE"; pass localised copy). */
  admit?: ReactNode | undefined;
  /** The voter's CostumeAvatar. */
  costume?: ReactNode | undefined;
  torn?: boolean | undefined;
  /** Makes the ticket a button: called when an untorn ticket is tapped. */
  onTear?: (() => void) | undefined;
  /** Full accessible name when the visible label is terse ("Vote for Saturday 7 pm"). */
  ariaLabel?: string | undefined;
  /** Extra line (e.g. "3 going"). */
  children?: ReactNode;
  disabled?: boolean | undefined;
  className?: string | undefined;
  testId?: string | undefined;
}

/** A vertical perforation: a column of round holes cut out of the paper at the stub's left edge. */
const PERFORATION =
  "radial-gradient(circle at 0 50%, transparent 3px, #000 3.5px) 0 0 / 100% 12px repeat-y";

export function TicketStub({
  label,
  admit = "ADMIT ONE",
  costume,
  torn = false,
  onTear,
  ariaLabel,
  children,
  disabled,
  className,
  testId,
}: TicketStubProps) {
  const ticket = (
    <span className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2">
      {costume ? <span className="shrink-0">{costume}</span> : null}
      <span className="flex min-w-0 flex-col">
        <span className="break-words text-lg font-semibold text-ink">{label}</span>
        {children ? <span className="text-sm text-ink-soft">{children}</span> : null}
      </span>
    </span>
  );
  const stub = (
    <span
      aria-hidden={onTear ? true : undefined}
      className="paper-card on-paper flex w-16 shrink-0 items-center justify-center py-2 transition-transform duration-200 ease-out calm:transition-none"
      style={{
        mask: PERFORATION,
        WebkitMask: PERFORATION,
        transform: torn ? "translateX(8px) rotate(3deg)" : "none",
        boxShadow: "none",
      }}
    >
      <span className="font-spine text-xs text-ink [writing-mode:vertical-rl] rotate-180">
        {admit}
      </span>
    </span>
  );
  const shared = {
    "data-testid": testId,
    "data-torn": torn || undefined,
    className: `relative flex min-h-14 w-full max-w-sm items-stretch text-left ${className ?? ""}`,
  } as const;
  const inner = (
    <>
      <span className="paper-card on-paper flex min-w-0 flex-1">{ticket}</span>
      {stub}
    </>
  );

  if (!onTear) return <div {...shared}>{inner}</div>;
  return (
    <button
      type="button"
      {...shared}
      aria-label={ariaLabel}
      aria-pressed={torn}
      disabled={disabled}
      onClick={() => {
        if (torn) return;
        sound.play("tear");
        haptic(15);
        onTear();
      }}
      className={`${shared.className} cursor-pointer rounded-paper active:translate-y-px disabled:cursor-default disabled:opacity-70`}
    >
      {inner}
    </button>
  );
}
