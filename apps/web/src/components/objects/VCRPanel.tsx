// VCRPanel (docs/design/ui-brief.md §3, §6 "VCR status"): the front-panel strip of the deck on --cold-surface. A DSEG7
// clock ("6D 04H 12M", the curse left), three copy LEDs (passes made) and the REC dot (the only red in the app).
// Switches and keys go on the right through `children`. The LEDs are light, so CSS is the honest medium; the panel
// itself is a control surface (C3 photo may replace the surface later). State is never colour alone: lit LEDs are
// bright and raised, unlit ones are dark and recessed, the count is printed next to them, and screen readers get a
// sentence for the clock and the copies.
import type { ReactNode } from "react";

export type CopyCount = 0 | 1 | 2 | 3;

export interface VCRClock {
  d: number;
  h: number;
  m: number;
}

const whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const pad2 = (n: number) => String(Math.min(99, whole(n))).padStart(2, "0");

/** "6D 04H 12M": days unpadded, hours and minutes two digits (pure). */
export function formatClock({ d, h, m }: VCRClock): string {
  return `${whole(d)}D ${pad2(h)}H ${pad2(m)}M`;
}

/** English fallback for the clock's accessible text; screens pass translated copy as `clockLabel`. */
export function clockSentence({ d, h, m }: VCRClock): string {
  const part = (n: number, one: string, many: string) => `${whole(n)} ${whole(n) === 1 ? one : many}`;
  return `${part(d, "day", "days")} ${part(h, "hour", "hours")} ${part(m, "minute", "minutes")} left`;
}

export interface VCRPanelProps {
  /** Time left on the curse. Omit to hide the clock. */
  clock?: VCRClock | undefined;
  /** Accessible text for the clock ("6 days 4 hours 12 minutes left"). Defaults to the English sentence. */
  clockLabel?: string | undefined;
  /** Copies passed (lit LEDs). Omit to hide the LEDs. */
  copies?: CopyCount | undefined;
  /** Printed silkscreen over the LEDs. Default "COPIES". */
  copiesTitle?: string | undefined;
  /** Accessible text for the LEDs. Default "copies passed: n of 3". */
  copiesLabel?: string | undefined;
  /** Show the REC dot (never flashing). */
  rec?: boolean | undefined;
  /** Printed word next to the REC dot, also its accessible text. Default "REC". */
  recLabel?: string | undefined;
  /** Switches and keys, right-aligned (they wrap under on 360 px). */
  children?: ReactNode;
  className?: string | undefined;
}

export function VCRPanel({
  clock,
  clockLabel,
  copies,
  copiesTitle = "COPIES",
  copiesLabel,
  rec = false,
  recLabel = "REC",
  children,
  className,
}: VCRPanelProps) {
  const lit = copies === undefined ? 0 : Math.max(0, Math.min(3, copies));
  return (
    <div
      className={`flex flex-wrap items-center gap-x-6 gap-y-3 rounded-key bg-cold-surface px-4 py-3 text-bone shadow-[inset_0_1px_0_rgb(237_230_214/0.08),inset_0_-2px_6px_rgb(0_0_0/0.5)] ${className ?? ""}`}
    >
      {clock ? (
        <span className="inline-flex items-center rounded-paper bg-cold-void px-3 py-1 shadow-[inset_0_2px_4px_rgb(0_0_0/0.8)]">
          <span className="sr-only">{clockLabel ?? clockSentence(clock)}</span>
          <span aria-hidden="true" className="font-clock whitespace-nowrap text-xl leading-none text-lantern sm:text-2xl">
            {formatClock(clock)}
          </span>
        </span>
      ) : null}

      {copies !== undefined ? (
        <span className="inline-flex items-center gap-3">
          <span className="sr-only">{copiesLabel ?? `copies passed: ${lit} of 3`}</span>
          <span aria-hidden="true" className="font-spine text-xs text-bone-dim">
            {copiesTitle}
          </span>
          <span aria-hidden="true" className="inline-flex items-center gap-2" data-copies={lit}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                data-lit={i < lit || undefined}
                className={
                  i < lit
                    ? "inline-block h-2.5 w-4 rounded-[2px] bg-lantern shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_1px_0_rgb(0_0_0/0.6)]"
                    : "inline-block h-2.5 w-4 rounded-[2px] bg-cold-void shadow-[inset_0_1px_2px_rgb(0_0_0/0.9),0_1px_0_rgb(237_230_214/0.08)]"
                }
              />
            ))}
          </span>
          <span aria-hidden="true" className="font-spine text-xs text-bone-dim">
            {lit}/3
          </span>
        </span>
      ) : null}

      {rec ? (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-rec" />
          <span className="font-spine text-xs text-bone-dim">{recLabel}</span>
        </span>
      ) : null}

      {children ? <div className="ml-auto flex flex-wrap items-center gap-3">{children}</div> : null}
    </div>
  );
}
