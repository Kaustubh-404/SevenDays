"use client";
// JCard (docs/design/ui-brief.md §3, §6 Remember When, /demo rules): a mixtape J-card insert. Card stock (S3 scan via
// `.paper-card`) with a spine strip on the left carrying the printed title, and a body listing the "tracks" (Remember
// When answers, or the rules). `folded` folds the body shut onto the spine like a case closing: a rotateY on the
// body around the fold line (400 ms, on-screen easing); Calm folds instantly. While folded the body is inert, so
// keyboard and screen-reader users don't land on hidden text.
import type { ReactNode } from "react";

export interface JCardTrack {
  n: number;
  title: ReactNode;
  side?: "A" | "B" | undefined;
}

export interface JCardProps {
  /** Printed on the spine strip. */
  title: ReactNode;
  tracks?: readonly JCardTrack[] | undefined;
  children?: ReactNode;
  /** Fold the card shut into its case. */
  folded?: boolean | undefined;
  /** id on the title so a screen can name a region with it. */
  titleId?: string | undefined;
  className?: string | undefined;
  testId?: string | undefined;
  /** Printed heading for a side of tracks (pass localised copy). Default "Side A" / "Side B". */
  sideLabel?: ((side: "A" | "B") => ReactNode) | undefined;
}

/** Groups tracks by side, A first, keeping their order. Tracks without a side go on A. Pure. */
export function tracksBySide(
  tracks: readonly JCardTrack[],
): { side: "A" | "B"; tracks: JCardTrack[] }[] {
  const a = tracks.filter((t) => (t.side ?? "A") === "A");
  const b = tracks.filter((t) => t.side === "B");
  return [
    ...(a.length ? [{ side: "A" as const, tracks: a }] : []),
    ...(b.length ? [{ side: "B" as const, tracks: b }] : []),
  ];
}

export function JCard({
  title,
  tracks,
  children,
  folded = false,
  titleId,
  className,
  testId,
  sideLabel = (s) => `Side ${s}`,
}: JCardProps) {
  const groups = tracks ? tracksBySide(tracks) : [];
  const showSides =
    groups.length > 1 || groups.some((g) => g.tracks.some((t) => t.side !== undefined));
  return (
    <section
      data-testid={testId}
      data-folded={folded || undefined}
      aria-labelledby={titleId}
      className={`relative flex w-full max-w-md [perspective:900px] ${className ?? ""}`}
    >
      {/* spine strip */}
      <div className="paper-card on-paper relative z-[1] flex w-14 shrink-0 items-center justify-center py-4">
        <h2
          id={titleId}
          className="font-spine text-sm text-ink [writing-mode:vertical-rl] rotate-180 [text-wrap:balance]"
        >
          {title}
        </h2>
      </div>
      {/* the body: folds shut around its left edge (the crease) */}
      <div
        inert={folded}
        className="paper-card on-paper min-w-0 flex-1 origin-left px-4 py-4 transition-[transform,opacity] duration-[400ms] ease-[cubic-bezier(0.77,0,0.175,1)] [backface-visibility:hidden] calm:transition-none"
        style={{ transform: folded ? "rotateY(-88deg)" : "none", opacity: folded ? 0 : 1 }}
      >
        <div aria-hidden="true" className="mb-3 border-t-2 border-ink-soft/50" />
        {groups.map((g) => (
          <div key={g.side} className="mb-3 last:mb-0">
            {showSides ? (
              <p className="mb-1 font-spine text-xs text-ink-soft">{sideLabel(g.side)}</p>
            ) : null}
            <ol className="flex flex-col gap-1">
              {g.tracks.map((t) => (
                <li
                  key={`${g.side}-${t.n}`}
                  className="grid grid-cols-[2.5ch_minmax(0,1fr)] gap-2 text-base leading-6"
                >
                  <span className="text-right tabular-nums text-ink-soft">{t.n}.</span>
                  <span className="min-w-0 break-words text-ink">{t.title}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
        {children ? <div className="flex flex-col gap-2 text-base text-ink">{children}</div> : null}
      </div>
    </section>
  );
}
