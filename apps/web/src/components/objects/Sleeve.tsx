// Sleeve (docs/design/ui-brief.md §3, §6 /about, /demo laptop right panel, empty states): the back of a VHS sleeve.
// Kraft card stock outside (`.paper-kraft`; the S3 sleeve scan replaces the texture later) with printed paper panels
// inside (`.paper`) for the synopsis and the boxes ("Technical specifications", "IN THIS SCREENER"). Credits run along
// the bottom in the spine face. Children are the panels' content; wrap extra boxes in <SleevePanel>.
import type { ReactNode } from "react";

export interface SleeveProps {
  /** Printed title at the top of the sleeve back. */
  title: ReactNode;
  children?: ReactNode;
  /** Small print along the bottom (font-spine, text-xs). */
  credits?: ReactNode | undefined;
  /** id on the title so a screen can name a region with it. */
  titleId?: string | undefined;
  as?: "section" | "aside" | "article" | undefined;
  className?: string | undefined;
  testId?: string | undefined;
}

export function Sleeve({
  title,
  children,
  credits,
  titleId,
  as: As = "section",
  className,
  testId,
}: SleeveProps) {
  return (
    <As
      data-testid={testId}
      aria-labelledby={titleId}
      className={`paper-kraft on-paper flex w-full flex-col gap-4 px-4 py-5 sm:px-6 ${className ?? ""}`}
    >
      <h2 id={titleId} className="font-spine text-lg text-ink">
        {title}
      </h2>
      {children ? <div className="flex flex-col gap-3">{children}</div> : null}
      {credits ? (
        <div className="mt-1 border-t-2 border-ink/40 pt-2 font-spine text-xs leading-4 text-ink">
          {credits}
        </div>
      ) : null}
    </As>
  );
}

export interface SleevePanelProps {
  /** Printed heading of the box ("TECHNICAL SPECIFICATIONS"). */
  heading?: ReactNode | undefined;
  children?: ReactNode;
  className?: string | undefined;
}

/** A printed paper panel on the sleeve (one level deep only: never put a panel in a panel). */
export function SleevePanel({ heading, children, className }: SleevePanelProps) {
  return (
    <div
      className={`paper on-paper flex flex-col gap-2 px-4 py-3 ${className ?? ""}`}
      style={{ boxShadow: "none" }}
    >
      {heading ? <h3 className="font-spine text-sm text-ink-soft">{heading}</h3> : null}
      <div className="flex flex-col gap-2 text-base text-ink">{children}</div>
    </div>
  );
}
