"use client";
// StatsRail (§7.3, §7.4, §17.2.7, FR-SPREAD-004, brief §6 /spread): the §7.4 counters as DSEG7 Odometers, each with
// its Anek word right next to it and one "as of hh:mm" for the rail; one number format (formatCount, UIP-07: no zero
// padding); the caption CP-SPREAD-02; a 7 × 24 heatmap of reach-outs by hour. The rail is the deck's side panel on the
// cold surface, not a stack of cards. Laptop: a right-hand rail. Phone: a strip below the reel. Self-reported and
// verified replies are always separate counters. Screen readers get "{value} {word}" per counter (FR-A11Y-003).
import type { ReactNode } from "react";
import type { CopyId } from "@sd/copy";
import { Odometer } from "@/components/objects/Odometer";
import { useT, useFeatureT } from "@/lib/i18n";
import { flag } from "@/lib/flags";
import { COUNTER_ORDER, type CounterKey, type Counts } from "./model";
import { spreadStrings } from "./strings";

const LABEL: Record<CounterKey, CopyId> = {
  cursed: "CP-STAT-cursed",
  passed: "CP-STAT-passed",
  reachedOut: "CP-STAT-reached_out",
  lifted: "CP-STAT-lifted",
  repliesSelf: "CP-STAT-replies_self",
  repliesVerified: "CP-STAT-replies_verified",
  verified: "CP-STAT-verified",
  ghostsJoined: "CP-STAT-ghosts_joined",
  bonds: "CP-STAT-bonds",
  gamesFinished: "CP-STAT-games_finished",
  maxDepth: "CP-STAT-max_depth",
  cities: "CP-STAT-cities",
};

export function visibleCounters(): CounterKey[] {
  return COUNTER_ORDER.filter((k) => k !== "cities" || flag("citymap"));
}

export const counterLabelId = (k: CounterKey): CopyId => LABEL[k];

export function Heatmap({ grid, compact = false }: { grid: number[][]; compact?: boolean }) {
  const ft = useFeatureT(spreadStrings);
  const days = ft("heat_days").split(",");
  let max = 0;
  let best: { day: number; hour: number; n: number } | null = null;
  grid.forEach((row, d) =>
    row.forEach((n, h) => {
      if (n > max) {
        max = n;
        best = { day: d, hour: h, n };
      }
    }),
  );
  const top = best as { day: number; hour: number; n: number } | null;
  const summary = top
    ? ft("heatmap_summary", {
        day: days[top.day] ?? "",
        hour: String(top.hour).padStart(2, "0"),
        n: top.n,
      })
    : ft("heatmap_empty");
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="font-spine text-sm text-bone-dim">{ft("heatmap_title")}</figcaption>
      <div
        role="img"
        aria-label={`${ft("heatmap_title")}. ${summary}`}
        className="grid grid-cols-[auto_1fr] items-center gap-x-1.5 gap-y-[2px]"
      >
        {grid.map((row, d) => (
          <div key={d} className="contents">
            <span aria-hidden="true" className="w-8 text-xs leading-none text-bone-dim">
              {(days[d] ?? "").slice(0, 3)}
            </span>
            <div
              className="grid grid-cols-24 gap-[2px]"
              style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
            >
              {row.map((n, h) => (
                <span
                  key={h}
                  aria-hidden="true"
                  className={`block ${compact ? "h-2.5" : "h-3"} rounded-[1px]`}
                  style={{
                    background:
                      n === 0 || max === 0
                        ? "var(--cold-void)"
                        : `color-mix(in oklab, var(--lantern) ${Math.round(25 + (75 * n) / max)}%, var(--cold-void))`,
                  }}
                />
              ))}
            </div>
          </div>
        ))}
        <span aria-hidden="true" />
        <div aria-hidden="true" className="flex justify-between text-xs leading-none text-bone-dim">
          <span>00</span>
          <span>06</span>
          <span>12</span>
          <span>18</span>
          <span>23</span>
        </div>
      </div>
      <p className="text-sm text-bone-dim">{summary}</p>
    </figure>
  );
}

type RailProps = {
  counts: Counts | null;
  asOf: string | null;
  heat: number[][];
  /** During a Rewind replay the counters roll fast. */
  fast?: boolean;
  variant: "rail" | "cards";
  badge?: ReactNode;
  /** A subset of counters (the demo's compact rail). Default: all §7.4 counters. */
  only?: readonly CounterKey[];
  /** Hide the heatmap (the demo's compact rail). */
  noHeatmap?: boolean;
  className?: string;
};

export function StatsRail({
  counts,
  asOf,
  heat,
  fast = false,
  variant,
  badge,
  only,
  noHeatmap = false,
  className,
}: RailProps) {
  const { t } = useT();
  const keys = only ? visibleCounters().filter((k) => only.includes(k)) : visibleCounters();
  const asOfText = asOf ? t("CP-SPREAD-as_of", { time: asOf }) : "";
  const titleId = `stats-rail-title-${variant}`;
  const rail = variant === "rail";
  return (
    <aside
      aria-labelledby={titleId}
      className={`flex flex-col gap-5 ${rail ? "bg-cold-surface p-6 shadow-[inset_1px_0_0_rgb(237_230_214/0.06),inset_8px_0_16px_-8px_rgb(0_0_0/0.7)]" : "px-4 py-6"} ${className ?? ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="font-osd text-base uppercase text-bone warm:font-spine warm:text-lg">
          {t("CP-SPREAD-01")}
        </h2>
        {badge}
      </div>
      <p className="measure text-sm text-bone-dim">
        {t("CP-SPREAD-02")}
        {asOfText ? (
          <>
            {" "}
            <span className="whitespace-nowrap font-spine text-bone">{asOfText}</span>
          </>
        ) : null}
      </p>
      <ul
        aria-live="off"
        className={`grid gap-x-4 gap-y-4 ${rail ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"} ${fast ? "[&_*]:!duration-100" : ""}`}
      >
        {keys.map((k) => (
          <li key={k} className="min-w-0" data-counter={k}>
            {counts ? (
              <Odometer
                value={counts[k]}
                label={t(LABEL[k])}
                size={rail ? "md" : "sm"}
                className={
                  rail
                    ? "!items-baseline gap-x-3 [&>span:nth-child(2)]:min-w-[5ch] [&>span:nth-child(2)]:justify-end"
                    : "flex-col-reverse !items-start gap-1"
                }
              />
            ) : (
              <span
                className={`inline-flex gap-x-3 ${rail ? "items-baseline" : "flex-col-reverse gap-1"}`}
              >
                <span aria-hidden="true" className="font-clock text-xl leading-none text-bone-dim">
                  -
                </span>
                <span className="text-base text-bone-dim">{t(LABEL[k])}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      {noHeatmap ? null : <Heatmap grid={heat} compact={!rail} />}
    </aside>
  );
}
