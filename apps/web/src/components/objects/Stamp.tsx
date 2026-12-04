"use client";
// Stamp and StampBox (docs/design/ui-brief.md §3, §5): every commit (Accept, I sent it, Vote, Rewound) is a stamp that
// lands on paper with press physics: scale 1.08 → 1 over 120 ms, a thump and a short haptic. Calm: a 150 ms fade.
// Until the team's scanned impressions (S2) land, the stamp is real text in a ruled ink box (type, not a drawing).
import { useEffect, useRef, useState, type ComponentPropsWithRef, type ReactNode } from "react";
import { haptic } from "@/lib/fx/haptics";
import { sound } from "@/lib/sound";
import { seedRotation } from "@/lib/fx/seed";

export type Ink = "red" | "blue" | "ink";

const INK: Record<Ink, string> = {
  red: "text-stamp-red",
  blue: "text-stamp-blue",
  ink: "text-ink",
};

export interface StampProps {
  children: ReactNode;
  ink?: Ink | undefined;
  /** Play the landing (press physics + sound + haptic) when it mounts. */
  land?: boolean | undefined;
  /** Overshoot scale for the landing (H2's REWOUND uses 1.15). */
  from?: number | undefined;
  /** Seed for the slight rotation (stable per object). */
  seed?: string | undefined;
  size?: "sm" | "md" | "lg" | undefined;
  className?: string | undefined;
  /** Haptic pattern for the landing. */
  pattern?: number | number[] | undefined;
}

const SIZE = { sm: "px-2 py-0.5 text-sm", md: "px-3 py-1 text-lg", lg: "px-4 py-2 text-2xl" } as const;

/** An inked impression. Decorative styling, real text: screen readers read the words. */
export function Stamp({ children, ink = "red", land = false, from = 1.08, seed = "stamp", size = "md", className, pattern = 40 }: StampProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!land || !ref.current) return;
    const calm = document.documentElement.classList.contains("calm");
    sound.play("stamp");
    haptic(pattern);
    ref.current.animate(
      calm
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { transform: `rotate(var(--r)) scale(${from})`, opacity: 0.2 },
            { transform: "rotate(var(--r)) scale(1)", opacity: 1 },
          ],
      { duration: calm ? 150 : 120, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "both" },
    );
  }, [land, from, pattern]);
  return (
    <span
      ref={ref}
      style={{ ["--r" as string]: `${seedRotation(seed, 4)}deg`, transform: "rotate(var(--r))" }}
      className={`inline-block border-[3px] border-current font-spine uppercase leading-tight tracking-[0.08em] mix-blend-multiply ${SIZE[size]} ${INK[ink]} ${className ?? ""}`}
    >
      {children}
    </span>
  );
}

type StampBoxProps = Omit<ComponentPropsWithRef<"button">, "children"> & {
  /** The words on the stamp once it lands ("SENT", "RENTED · DUE 11 DEC"). */
  stamp: ReactNode;
  /** The printed label next to the empty box ("I sent it"). This is the button's accessible name. */
  children: ReactNode;
  ink?: Ink | undefined;
  /** Already committed: show the impression without animating. */
  stamped?: boolean | undefined;
  block?: boolean | undefined;
};

/**
 * A stamp box on paper: a ruled square with its printed label. Tapping it lands the stamp, then calls onClick. The
 * <button> keeps its role and accessible name, so tests and assistive tech see the same control as before.
 */
export function StampBox({ stamp, children, ink = "red", stamped = false, block, className, onClick, disabled, type = "button", ...rest }: StampBoxProps) {
  const [tapped, setTapped] = useState(false);
  const landed = stamped || tapped;
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={(e) => {
        if (!landed) setTapped(true);
        onClick?.(e);
      }}
      className={`group relative flex min-h-14 items-center gap-3 rounded-paper px-3 py-2 text-left text-ink transition-transform duration-100 active:translate-y-px disabled:opacity-60 ${block ? "w-full" : ""} ${className ?? ""}`}
      {...rest}
    >
      <span aria-hidden="true" className="relative grid h-12 min-w-24 place-items-center border-2 border-dashed border-ink-soft/70 px-1">
        {landed ? (
          <Stamp ink={ink} land={!stamped} size="sm" seed={String(children)}>
            {stamp}
          </Stamp>
        ) : null}
      </span>
      <span className="text-base font-semibold">{children}</span>
    </button>
  );
}
