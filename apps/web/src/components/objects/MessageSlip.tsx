"use client";
// MessageSlip (docs/design/ui-brief.md §3, §6 /curse 3): an index card holding one AI draft. The slips ARE the selector
// (the duplicate chip row is gone), so each slip is a real radio input wrapped in its label: arrow keys move between
// slips in the screen's role="radiogroup", Space selects, and screen readers hear "radio, checked". `{friend}` is a
// hand-ruled blank (an ink rule, with the friend word for screen readers): the name is filled in on the phone later.
// Selected = lifted 2 px with a stronger contact shadow AND an ink tick in the box: never colour alone.
import { Fragment, useId, type ReactNode } from "react";
import { Icon } from "@/components/shared/Icon";
import { seedRotation } from "@/lib/fx/seed";

export const FRIEND_TOKEN = "{friend}";

/** Splits a draft into text runs around `{friend}` placeholders. Pure: `parts.length - 1` blanks. */
export function splitFriend(text: string): string[] {
  return text.split(FRIEND_TOKEN);
}

export interface MessageSlipProps {
  /** The draft, with `{friend}` where the name goes. */
  text: string;
  selected: boolean;
  onSelect: () => void;
  /** Position in the stack (seeds the tilt; first slip gets 0). */
  index: number;
  /** Radio group name shared by the slips in one stack. */
  name?: string | undefined;
  /** Spoken word for the blank ("your friend"). Pass the localised copy. */
  friendLabel?: string | undefined;
  /** The name to write on the blank, in handwriting (on this device only; e.g. the ghost's first name). */
  friendName?: string | undefined;
  /** A small printed line above the draft (tone, "OFFLINE DRAFTS"). */
  meta?: ReactNode | undefined;
  /** BCP 47 tag for the draft text (`hi` switches to Devanagari). */
  lang?: string | undefined;
  testId?: string | undefined;
  className?: string | undefined;
  disabled?: boolean | undefined;
}

export function MessageSlip({
  text,
  selected,
  onSelect,
  index,
  name = "message-slip",
  friendLabel = "your friend",
  friendName,
  meta,
  lang,
  testId,
  className,
  disabled,
}: MessageSlipProps) {
  const id = useId();
  const parts = splitFriend(text);
  const tilt = seedRotation(`message-slip-${index}`, 1);
  return (
    <label
      htmlFor={id}
      data-testid={testId}
      data-selected={selected || undefined}
      style={{ transform: `translateY(${selected ? -2 : 0}px) rotate(${tilt}deg)` }}
      className={`paper-card ruled on-paper relative flex min-h-11 cursor-pointer gap-3 px-4 pb-4 pt-3 transition-[transform,box-shadow] duration-200 ease-out calm:transition-none has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus-paper has-[input:disabled]:cursor-default has-[input:disabled]:opacity-70 ${selected ? "shadow-[0_2px_0_rgb(0_0_0/0.55),0_20px_32px_-10px_rgb(0_0_0/0.85)]" : ""} ${className ?? ""}`}
    >
      <input
        id={id}
        type="radio"
        name={name}
        checked={selected}
        disabled={disabled}
        onChange={() => onSelect()}
        className="peer sr-only"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {meta ? <span className="font-spine text-xs text-ink-soft">{meta}</span> : null}
        <span className="measure text-lg leading-7 text-ink text-pretty" lang={lang}>
          {parts.map((p, i) => (
            <Fragment key={i}>
              {p}
              {i < parts.length - 1 ? (
                friendName ? (
                  <span className="inline-block min-w-[5ch] border-b-2 border-ink px-0.5 align-baseline font-hand text-hand leading-6 text-stamp-blue">
                    {friendName}
                  </span>
                ) : (
                  <span className="mx-0.5 inline-block min-w-[5ch] border-b-2 border-ink align-baseline">
                    <span aria-hidden="true">&nbsp;</span>
                    <span className="sr-only">{friendLabel}</span>
                  </span>
                )
              ) : null}
            </Fragment>
          ))}
        </span>
      </span>
      {/* the tick box: an inked square, ticked when chosen (shape + mark, not colour) */}
      <span
        aria-hidden="true"
        className="mt-1 grid size-7 shrink-0 place-items-center border-2 border-ink-soft"
      >
        {selected ? <Icon name="check" size={22} className="text-ink" /> : null}
      </span>
    </label>
  );
}
