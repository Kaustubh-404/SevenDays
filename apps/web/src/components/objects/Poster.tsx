// Poster (docs/design/ui-brief.md §3, §6 /summons, /s): a hand-painted "NOW SHOWING" poster on newsprint. The paper
// is `.paper` toned to newsprint with bg-paper-shade under the scanned texture (the S3 newsprint scan replaces the
// texture later). The title is the screen's one Yatra One signage element (`font-sign`); the kicker is printed
// (font-spine). The showtimes (TicketStubs) come in as children; `stamp` is a corner slot for HOUSEFULL.
import type { ReactNode } from "react";
import { seedRotation } from "@/lib/fx/seed";

export interface PosterProps {
  /** Printed above the title ("NOW SHOWING"). */
  kicker: ReactNode;
  /** The plan's title, painted in the signage face. */
  title: ReactNode;
  /** Showtimes, ticket stubs, who's coming. */
  children?: ReactNode;
  /** Corner slot, e.g. a HOUSEFULL Stamp once the plan is confirmed. */
  stamp?: ReactNode | undefined;
  /** id on the title so a screen can name a region with it. */
  titleId?: string | undefined;
  /** BCP 47 tag for the title (`hi` for Devanagari). */
  lang?: string | undefined;
  seed?: string | undefined;
  className?: string | undefined;
  testId?: string | undefined;
  /** id / tabIndex on the poster itself (deep links scroll to and focus it). */
  id?: string | undefined;
  tabIndex?: number | undefined;
  /** Paint the title in the heading face instead of the signage face (a screen gets one Yatra One element). */
  plain?: boolean | undefined;
}

export function Poster({
  kicker,
  title,
  children,
  stamp,
  titleId,
  lang,
  seed = "poster",
  className,
  testId,
  id,
  tabIndex,
  plain,
}: PosterProps) {
  return (
    <article
      id={id}
      tabIndex={tabIndex}
      data-testid={testId}
      aria-labelledby={titleId}
      style={{ transform: `rotate(${seedRotation(seed, 1)}deg)` }}
      className={`paper on-paper relative flex w-full max-w-md flex-col items-center gap-4 bg-paper-shade px-5 pb-6 pt-6 text-center ${className ?? ""}`}
    >
      <p className="font-spine text-sm text-ink-soft">{kicker}</p>
      <h2
        id={titleId}
        lang={lang}
        className={`max-w-full break-words text-ink [text-wrap:balance] ${plain ? "text-3xl" : "font-sign text-display md:text-display-lg"}`}
      >
        {title}
      </h2>
      <div aria-hidden="true" className="w-2/3 border-t-2 border-ink" />
      {children ? (
        <div className="flex w-full flex-col items-stretch gap-3 text-left">{children}</div>
      ) : null}
      {stamp ? <div className="absolute right-3 top-3">{stamp}</div> : null}
    </article>
  );
}
