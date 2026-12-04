"use client";
// Tape captions (§17.4, FR-TAPE-004; brief §2.2 Sixtyfour 14–16 px so a caption fits at 360 px): uppercase cards over the video, rendered in the DOM and
// announced through a polite live region. The live region is always mounted (announcements only
// fire for regions that exist before their content changes). When captions are toggled off the
// text stays available to screen readers but is not drawn.

export interface CaptionCardProps {
  /** Current caption, or null between cards. */
  text: string | null;
  /** Draw the caption on screen (default true). Screen readers always get it. */
  visible?: boolean;
  /** Set false if another live region already announces these captions. */
  announce?: boolean;
  className?: string;
}

export function CaptionCard({ text, visible = true, announce = true, className }: CaptionCardProps) {
  return (
    <div
      className={`pointer-events-none flex justify-center px-4 ${className ?? ""}`}
      {...(announce ? { "aria-live": "polite" as const, "aria-atomic": true } : {})}
    >
      <p
        key={text ?? "∅"}
        className={
          visible && text
            ? "max-w-full bg-scrim px-3 py-1.5 text-center font-osd text-sm leading-6 uppercase text-bone text-balance chroma sm:text-osd transition-opacity duration-200 starting:opacity-0"
            : "sr-only"
        }
      >
        {text ?? ""}
      </p>
    </div>
  );
}
