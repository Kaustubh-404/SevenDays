"use client";
// SlideSwitch (docs/design/ui-brief.md §3): a VCR hardware slide switch. CSS on --cold-surface is fine here: it's a
// control, not an imitation of a photographed object. Real radio inputs underneath, so arrow keys, Home/End, labels
// and screen readers all behave like a native radio group. The only pill shape in the app.
import { useId, type ReactNode } from "react";

export interface SlideOption<V extends string> {
  value: V;
  /** Short label printed on the panel ("SP", "EN"). */
  label: ReactNode;
  /** Longer accessible label when the printed one is an abbreviation ("SP: warm"). */
  ariaLabel?: string | undefined;
  lang?: string | undefined;
}

export interface SlideSwitchProps<V extends string> {
  /** The group's visible label (printed above the switch, like panel silkscreen). */
  label: ReactNode;
  options: readonly SlideOption<V>[];
  value: V;
  onChange: (v: V) => void;
  /** Hide the printed group label (still read by screen readers). */
  hideLabel?: boolean | undefined;
  className?: string | undefined;
  name?: string | undefined;
  disabled?: boolean | undefined;
}

/** Next option index for a key press, wrapping like a radio group. Pure; exported for the property test. */
export function stepIndex(i: number, n: number, key: string): number {
  if (n <= 0) return 0;
  const cur = Math.min(n - 1, Math.max(0, i));
  if (key === "ArrowRight" || key === "ArrowDown") return (cur + 1) % n;
  if (key === "ArrowLeft" || key === "ArrowUp") return (cur - 1 + n) % n;
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  return cur;
}

export function SlideSwitch<V extends string>({ label, options, value, onChange, hideLabel, className, name, disabled }: SlideSwitchProps<V>) {
  const id = useId();
  const n = options.length;
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <fieldset className={`flex flex-col gap-1 ${className ?? ""}`} disabled={disabled}>
      <legend className={hideLabel ? "sr-only" : "font-spine mb-1 text-xs text-bone-dim"}>{label}</legend>
      <div
        className="relative grid rounded-pill bg-cold-surface p-1 shadow-[inset_0_2px_4px_rgb(0_0_0/0.7),0_1px_0_rgb(237_230_214/0.08)]"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {/* the slider knob: a ridged block that slides under the chosen position */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 rounded-pill bg-bone-dim shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_2px_3px_rgb(0_0_0/0.6)] transition-transform duration-200 ease-out calm:transition-none"
          style={{ width: `calc((100% - 8px) / ${n})`, transform: `translateX(${idx * 100}%)` }}
        />
        {options.map((o, i) => {
          const oid = `${id}-${i}`;
          const checked = o.value === value;
          return (
            <label key={o.value} htmlFor={oid} className="relative z-[1] flex min-h-11 cursor-pointer items-center justify-center px-3">
              <input
                id={oid}
                type="radio"
                name={name ?? id}
                value={o.value}
                checked={checked}
                aria-label={o.ariaLabel}
                onChange={() => onChange(o.value)}
                onKeyDown={(e) => {
                  if (e.key === "Home" || e.key === "End") {
                    e.preventDefault();
                    onChange(options[stepIndex(i, n, e.key)]!.value);
                  }
                }}
                className="peer sr-only"
              />
              <span
                lang={o.lang}
                className={`font-spine text-sm transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-focus-dark ${checked ? "text-ink" : "text-bone"}`}
              >
                {o.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export interface ToggleSwitchProps {
  label: ReactNode;
  description?: ReactNode | undefined;
  on: boolean;
  onChange: (on: boolean) => void;
  /** Printed ends of the switch. Default OFF / ON. */
  offLabel?: string | undefined;
  onLabel?: string | undefined;
  className?: string | undefined;
}

/**
 * A two-position slide switch with role="switch" (Calm, Sound, Haptics). A real checkbox underneath (iOS vibrates on
 * real switch toggles); the whole row is the target.
 */
export function ToggleSwitch({ label, description, on, onChange, offLabel = "OFF", onLabel = "ON", className }: ToggleSwitchProps) {
  const id = useId();
  return (
    <label htmlFor={id} className={`flex min-h-11 w-full cursor-pointer items-center gap-3 py-2 text-left ${className ?? ""}`}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base text-bone">{label}</span>
        {description ? <span className="text-sm text-bone-dim">{description}</span> : null}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        aria-checked={on}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative grid w-[104px] shrink-0 grid-cols-2 rounded-pill bg-cold-surface p-1 shadow-[inset_0_2px_4px_rgb(0_0_0/0.7)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-dark"
      >
        <span
          className="pointer-events-none absolute inset-y-1 left-1 w-[48px] rounded-pill bg-bone-dim shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_2px_3px_rgb(0_0_0/0.6)] transition-transform duration-200 ease-out calm:transition-none"
          style={{ transform: on ? "translateX(100%)" : "none" }}
        />
        <span className={`relative z-[1] py-1 text-center font-spine text-xs ${on ? "text-bone-dim" : "text-ink"}`}>{offLabel}</span>
        <span className={`relative z-[1] py-1 text-center font-spine text-xs ${on ? "text-ink" : "text-bone-dim"}`}>{onLabel}</span>
      </span>
    </label>
  );
}
