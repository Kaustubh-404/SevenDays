// Button primitives (docs/design/ui-brief.md §3 Buttons): VCR keys. Rectangular, 6 px radius, ≥ 48 px tall, a 1 px top
// highlight, pressed = translateY(1px) + a darker fill. PrimaryButton = the lantern key (--ink label on --lantern);
// GhostButton = a dark key with a --bone label. The same exports as before, so behaviour and names never change.
// Commit actions (Accept, I sent it, Vote) use <StampBox> from components/objects/Stamp.
import type { ComponentPropsWithRef, ReactNode } from "react";

type ButtonBase = Omit<ComponentPropsWithRef<"button">, "children"> & {
  children: ReactNode;
  /** Stretch to the container width (phone thumb-zone CTAs). */
  block?: boolean;
  /** Leading icon (decorative). */
  icon?: ReactNode;
  /** Shows a busy state and disables the button. */
  busy?: boolean;
};

function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function PrimaryButton({ children, block, icon, busy = false, className, type = "button", disabled, ...rest }: ButtonBase) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx("key key-lantern", block && "w-full", className)}
      {...rest}
    >
      {icon ? <span aria-hidden="true" className="inline-flex">{icon}</span> : null}
      {children}
    </button>
  );
}

export function GhostButton({ children, block, icon, busy = false, className, type = "button", disabled, ...rest }: ButtonBase) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx("key key-ghost min-h-11 normal-case tracking-normal", block && "w-full", className)}
      {...rest}
    >
      {icon ? <span aria-hidden="true" className="inline-flex">{icon}</span> : null}
      {children}
    </button>
  );
}

type ChipProps = Omit<ComponentPropsWithRef<"button">, "children"> & {
  children: ReactNode;
  /** Toggle state; rendered as aria-pressed plus a visible tick (never colour alone). */
  selected?: boolean;
  icon?: ReactNode;
};

/**
 * A small toggle key (a VCR function button). Prefer SlideSwitch, Sticker or MessageSlip in new screens; this stays
 * for the few multi-select lists (tags, memory hints) where a row of keys is the honest control.
 */
export function Chip({ children, selected, icon, className, type = "button", ...rest }: ChipProps) {
  return (
    <button
      type={type}
      {...(selected === undefined ? {} : { "aria-pressed": selected })}
      className={cx(
        "key min-h-11 px-4 text-sm normal-case tracking-normal",
        selected ? "key-lantern" : "key-ghost",
        className,
      )}
      {...rest}
    >
      {selected ? (
        <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3">
          <path d="M2 6.5 L5 9 L10 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : icon ? (
        <span aria-hidden="true" className="inline-flex">{icon}</span>
      ) : null}
      {children}
    </button>
  );
}
