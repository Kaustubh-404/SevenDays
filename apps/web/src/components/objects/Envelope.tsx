"use client";
// Envelope (docs/design/ui-brief.md §3, §6 Trick or Treat, sealed rounds): a paper envelope (`.paper`, ~1.6:1) whose
// flap is a clip-path triangle of the same paper. Sealing is shown in words, a red-ink SEALED Stamp on the flap, not a
// drawn wax seal (no code-drawn imitations of real objects; the S3 seal capture can replace the stamp later).
// With `onSeal` the whole envelope is one <button>: its accessible name is the label, aria-pressed says whether it is
// sealed. Sealing plays the `seal` cue (a no-op before the first gesture) and haptic 20; the stamp itself does not
// land with its own thump, so there is one sound per seal.
import type { ReactNode } from "react";
import { haptic } from "@/lib/fx/haptics";
import { seedRotation } from "@/lib/fx/seed";
import { sound } from "@/lib/sound";
import { Stamp } from "./Stamp";

export interface EnvelopeProps {
  /** Printed on the front ("Trick", "Round 2"). Also the button's accessible name. */
  label: ReactNode;
  sealed: boolean;
  /** Makes the envelope a button; called when an unsealed envelope is tapped. */
  onSeal?: (() => void) | undefined;
  /** Words on the seal stamp (pass localised copy). */
  sealedText?: ReactNode | undefined;
  /** Extra text under the label (e.g. "Meera has sealed hers"). */
  children?: ReactNode;
  disabled?: boolean | undefined;
  seed?: string | undefined;
  className?: string | undefined;
  testId?: string | undefined;
}

const FLAP = "polygon(0 0, 100% 0, 50% 56%)";

export function Envelope({
  label,
  sealed,
  onSeal,
  sealedText = "SEALED",
  children,
  disabled,
  seed = "envelope",
  className,
  testId,
}: EnvelopeProps) {
  const body = (
    <>
      {/* the flap: the same paper, cut to a triangle, in the paper's fold shade */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [filter:drop-shadow(0_2px_1.5px_rgb(0_0_0/0.35))]"
      >
        <span
          className="paper absolute inset-0 bg-paper-shade"
          style={{ clipPath: FLAP, boxShadow: "none" }}
        />
      </span>
      <span className="relative z-[1] mt-auto flex flex-col items-center gap-1 px-3 pb-3 text-center">
        <span className="text-lg font-semibold text-ink">{label}</span>
        {children ? <span className="text-sm text-ink-soft">{children}</span> : null}
      </span>
      {sealed ? (
        <span className="absolute left-1/2 top-[38%] z-[2] -translate-x-1/2 -translate-y-1/2">
          <Stamp ink="red" size="sm" seed={`${seed}-seal`}>
            {sealedText}
          </Stamp>
        </span>
      ) : null}
    </>
  );
  const shared = {
    "data-testid": testId,
    "data-sealed": sealed || undefined,
    style: { aspectRatio: "1.6", transform: `rotate(${seedRotation(seed, 1.5)}deg)` },
    className: `paper on-paper relative flex w-full max-w-xs flex-col overflow-hidden ${className ?? ""}`,
  } as const;

  if (!onSeal) return <div {...shared}>{body}</div>;
  return (
    <button
      type="button"
      {...shared}
      aria-pressed={sealed}
      disabled={disabled}
      onClick={() => {
        if (sealed) return;
        sound.play("seal");
        haptic(20);
        onSeal();
      }}
      className={`${shared.className} min-h-11 cursor-pointer text-left transition-transform duration-100 active:translate-y-px disabled:cursor-default disabled:opacity-70`}
    >
      {body}
    </button>
  );
}
