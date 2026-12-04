"use client";
// The glyph legend, including DemoReelLabel: the hollow, dotted demo reel carries one SCREENER COPY sticker and is
// never counted (FR-SPREAD-007). The glyphs match the canvas renderer (light for flames and replies, a grey static
// dot for the still-cursed), each with a text label; the legend sits on the cold surface like a VCR panel strip.
import { Sticker } from "@/components/objects/Sticker";
import { useFeatureT } from "@/lib/i18n";
import { spreadStrings } from "./strings";

export function DemoReelLabel({ className }: { className?: string }) {
  const ft = useFeatureT(spreadStrings);
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className ?? ""}`}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
        <circle
          cx="8"
          cy="8"
          r="5.5"
          fill="none"
          stroke="var(--bone)"
          strokeWidth="1.3"
          strokeDasharray="1.6 1.8"
        />
      </svg>
      <Sticker kind="screener" seed="spread-legend">
        {ft("screener")}
      </Sticker>
      <span>{ft("legend_demo")}</span>
    </span>
  );
}

/** A small radial light, like the canvas's glow sprite. */
function Light({ id, core, mid }: { id: string; core: string; mid: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={core} stopOpacity="0.95" />
          <stop offset="0.45" stopColor={mid} stopOpacity="0.35" />
          <stop offset="1" stopColor={mid} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="8" cy="8" r="8" fill={`url(#${id})`} />
      <circle cx="8" cy="8" r="1.8" fill={core} />
    </svg>
  );
}

export function Legend() {
  const ft = useFeatureT(spreadStrings);
  const row = "flex items-center gap-2";
  return (
    <details className="group pointer-events-auto rounded-key bg-cold-surface/95 text-sm text-bone shadow-[inset_0_1px_0_rgb(237_230_214/0.08),0_10px_20px_-12px_rgb(0_0_0/0.8)] open:p-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 font-spine text-sm text-bone-dim hover-fine:text-bone group-open:px-0">
        {ft("legend_title")}
      </summary>
      <ul className="flex flex-col gap-2">
        <li className={row}>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
            <circle cx="8" cy="8" r="2.6" fill="var(--bone-dim)" />
          </svg>
          {ft("legend_pending")}
        </li>
        <li className={row}>
          <Light id="lg-flame" core="var(--flame-core)" mid="var(--lantern)" />
          {ft("legend_flame")}
        </li>
        <li className={row}>
          <Light id="lg-glow" core="var(--phosphor)" mid="var(--phosphor)" />
          {ft("legend_glow")}
        </li>
        <li className={row}>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
            <path d="M3 8.5 L6.5 12 L13 4" fill="none" stroke="var(--phosphor)" strokeWidth="1.8" />
          </svg>
          {ft("legend_tick")}
        </li>
        <li className={row}>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
            <circle cx="8" cy="8" r="2.8" fill="var(--wick)" />
            <circle cx="8" cy="8" r="1" fill="var(--ember)" opacity="0.6" />
          </svg>
          {ft("legend_ember")}
        </li>
        <li className={row}>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0">
            <path d="M1 8 H15" stroke="var(--phosphor)" strokeWidth="1.6" strokeDasharray="2 3" />
          </svg>
          {ft("legend_ghost_edge")}
        </li>
        <li>
          <DemoReelLabel />
        </li>
      </ul>
      <p className="mt-3 max-w-60 text-xs text-bone-dim">{ft("keys_hint")}</p>
    </details>
  );
}
