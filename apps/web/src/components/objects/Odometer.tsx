"use client";
// Odometer (docs/design/ui-brief.md §3, H1, H7): DSEG7 digits that roll, with a visible word next to them (never a bare
// number). The digits come from formatCount (UIP-07): the one number format, locale grouping, no zero padding unless a
// caller asks for `minDigits`. Each digit is a vertical strip 0–9 moved with transform; a change rolls with a 40 ms
// stagger per digit from the right (the ones wheel turns first). Calm: no transition. Screen readers get
// "{value} {label}" once, and only announce changes when `live` is set.
import { formatCount } from "@/features/spread/format";

export const ODOMETER_ROLL_MS = 450;
export const ODOMETER_STAGGER_MS = 40;

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export type OdometerCell = { kind: "digit"; digit: number; place: number } | { kind: "sep"; char: string; place: number };

/**
 * The cells to render (pure): digits with their place from the right (0 = ones), and grouping separators.
 * `minDigits` left-pads with zeros (default 0: none).
 */
export function odometerCells(value: number, minDigits = 0, locale = "en-IN"): OdometerCell[] {
  let text = formatCount(value, locale);
  const digitCount = text.replace(/\D/g, "").length;
  const pad = Math.max(0, Math.floor(Number.isFinite(minDigits) ? minDigits : 0) - digitCount);
  if (pad > 0) text = "0".repeat(pad) + text;
  const cells: OdometerCell[] = [];
  let place = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    const ch = text[i]!;
    if (ch >= "0" && ch <= "9") cells.unshift({ kind: "digit", digit: ch.charCodeAt(0) - 48, place: place++ });
    else cells.unshift({ kind: "sep", char: ch, place });
  }
  return cells;
}

const SIZE = { sm: "text-xl", md: "text-2xl", lg: "text-3xl" } as const;

export interface OdometerProps {
  value: number;
  /** The visible word next to the digits ("hands", "PASSED TIMES"); also read by screen readers. */
  label: string;
  /** Zero-pad to this many digits. Default 0 (no padding: never "0134" next to "12"). */
  minDigits?: number | undefined;
  size?: keyof typeof SIZE | undefined;
  /** Announce changes politely. Off by default. */
  live?: boolean | undefined;
  /** Put the word before the digits ("PASSED" + 14). Default after. */
  labelFirst?: boolean | undefined;
  locale?: string | undefined;
  className?: string | undefined;
}

export function Odometer({ value, label, minDigits = 0, size = "md", live = false, labelFirst = false, locale = "en-IN", className }: OdometerProps) {
  const cells = odometerCells(value, minDigits, locale);
  const word = (
    <span aria-hidden="true" className="font-body text-base text-bone-dim">
      {label}
    </span>
  );
  return (
    <span className={`inline-flex items-baseline gap-2 ${className ?? ""}`}>
      <span className="sr-only" aria-live={live ? "polite" : undefined} aria-atomic={live || undefined}>
        {`${formatCount(value, locale)} ${label}`}
      </span>
      {labelFirst ? word : null}
      <span aria-hidden="true" className={`font-clock inline-flex leading-none text-lantern ${SIZE[size]}`}>
        {cells.map((c) =>
          c.kind === "sep" ? (
            <span key={`s${c.place}`} className="font-body">
              {c.char}
            </span>
          ) : (
            <span key={`d${c.place}`} className="relative inline-block h-[1em] overflow-hidden" style={{ width: "1ch" }}>
              <span
                className="absolute inset-x-0 top-0 flex flex-col transition-transform ease-out calm:transition-none"
                style={{
                  transform: `translateY(${-c.digit}em)`,
                  transitionDuration: `${ODOMETER_ROLL_MS}ms`,
                  transitionDelay: `${c.place * ODOMETER_STAGGER_MS}ms`,
                }}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="block h-[1em] leading-none">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          ),
        )}
      </span>
      {labelFirst ? null : word}
    </span>
  );
}
