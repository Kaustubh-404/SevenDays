"use client";
// RentalSlip (docs/design/ui-brief.md §3, §5 H1, §6): ruled slip paper with a printed title and a row of stamp boxes.
// Used for the rules/consent on /t, "Did you send it?" on /curse and the /demo end card. The paper is the S3 slip scan
// via `.paper-card .ruled`; the title is printed (font-spine), the body is real DOM text, the stamps are StampBoxes.
// `enter` slides it up 24 px over 300 ms with the paper-slide sound (a no-op before the first gesture); Calm = a fade.
import { useEffect, useRef, type ReactNode } from "react";
import { seedRotation } from "@/lib/fx/seed";
import { sound } from "@/lib/sound";

export interface RentalSlipProps {
  /** Printed heading on the slip ("RENTAL TERMS"). */
  title: ReactNode;
  children?: ReactNode;
  /** A row of StampBoxes along the bottom of the slip. */
  stamps?: ReactNode | undefined;
  /** Slide the slip up into place when it mounts. */
  enter?: boolean | undefined;
  /** Seed for the slight rotation (stable per slip). */
  seed?: string | undefined;
  /** id for the printed title, so a screen can label a region with it. */
  titleId?: string | undefined;
  className?: string | undefined;
  testId?: string | undefined;
}

export function RentalSlip({
  title,
  children,
  stamps,
  enter = false,
  seed = "rental-slip",
  titleId,
  className,
  testId,
}: RentalSlipProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!enter || !el || typeof el.animate !== "function") return;
    const calm = document.documentElement.classList.contains("calm");
    sound.play("paperSlide");
    const anim = el.animate(
      calm
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { transform: "translateY(24px) rotate(var(--r))", opacity: 0 },
            { transform: "translateY(0) rotate(var(--r))", opacity: 1 },
          ],
      { duration: calm ? 150 : 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" },
    );
    return () => anim.cancel();
  }, [enter]);

  return (
    <section
      ref={ref}
      data-testid={testId}
      aria-labelledby={titleId}
      style={{ ["--r" as string]: `${seedRotation(seed, 1)}deg`, transform: "rotate(var(--r))" }}
      className={`paper-card ruled on-paper flex w-full max-w-md flex-col gap-4 px-4 pb-4 pt-5 sm:px-6 ${className ?? ""}`}
    >
      <h2 id={titleId} className="font-spine text-sm text-ink-soft">
        {title}
      </h2>
      {children ? (
        <div className="flex flex-col gap-3 text-base leading-7 text-ink">{children}</div>
      ) : null}
      {stamps ? <div className="mt-1 flex flex-wrap items-stretch gap-2">{stamps}</div> : null}
    </section>
  );
}
