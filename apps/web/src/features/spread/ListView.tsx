"use client";
// ListView (§7.7, §17.2.7, §17.9): the accessible alternative to the canvas — the counters as a table plus the
// latest 20 candles as text, and the city bubbles as a table when the city map is on (FR-SPREAD-010). Also the fallback
// when canvas isn't supported, and the Calm view (it follows the stepped rewind slider). The tables sit on thermal
// receipts (brief §3), not cards. No identities, ever.
import type { CityBubble } from "@sd/contracts";
import { useT, useFeatureT } from "@/lib/i18n";
import { isGhostBorn, statusOf, type Counts, type NodeStatus, type SNode } from "./model";
import { counterLabelId, visibleCounters } from "./StatsRail";
import { CityTable } from "./CityBubbles";
import { formatCount } from "./format";
import { spreadStrings } from "./strings";

export const STATUS_KEY: Record<
  NodeStatus,
  | "status_pending"
  | "status_reached"
  | "status_replied_self"
  | "status_replied_verified"
  | "status_lapsed"
  | "status_broken"
> = {
  pending: "status_pending",
  reached: "status_reached",
  replied_self: "status_replied_self",
  replied_verified: "status_replied_verified",
  lapsed: "status_lapsed",
  broken: "status_broken",
};

/** "3 hours ago" in the UI language. */
export function relativeTime(unix: number, lang: string, nowMs = Date.now()): string {
  const rtf = new Intl.RelativeTimeFormat(lang === "hi" ? "hi" : "en", { numeric: "auto" });
  const diff = unix - nowMs / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

export function ListView({
  nodes,
  counts,
  asOf,
  cities = null,
  onClose,
  at = null,
  toolbar,
}: {
  nodes: readonly SNode[];
  counts: Counts | null;
  asOf: string | null;
  /** City bubbles (null when the city map is off). */
  cities?: readonly CityBubble[] | null;
  onClose?: () => void;
  /** Rewind replay time (unix seconds): later candles are hidden, so the list follows the Calm slider. */
  at?: number | null;
  /** Controls under the heading (Calm: the stepped rewind slider). */
  toolbar?: React.ReactNode;
}) {
  const { t, lang } = useT();
  const ft = useFeatureT(spreadStrings);
  const latest = nodes
    .filter((n) => n.demo === 0 && n.s !== "b" && (at === null || n.t <= at))
    .sort((a, b) => b.t - a.t)
    .slice(0, 20);
  const th = "py-2 pr-4 text-left font-spine text-xs text-ink-soft";
  const row = "border-b border-dashed border-ink/25 last:border-b-0";
  return (
    <section
      aria-labelledby="spread-list-title"
      className="flex h-full flex-col gap-6 overflow-y-auto p-4 lg:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="spread-list-title" className="text-2xl text-bone">
          {t("CP-SPREAD-01")} · {t("CP-SPREAD-list_view")}
        </h2>
        {onClose ? (
          <button type="button" onClick={onClose} className="key key-ghost !min-h-11 text-sm">
            {ft("close_list")}
          </button>
        ) : null}
      </div>
      {toolbar ? (
        <div className="flex max-w-2xl flex-wrap items-center gap-3">{toolbar}</div>
      ) : null}
      <div className="flex flex-col items-start gap-6 lg:flex-row">
        <div className="receipt w-full max-w-md px-5 py-4">
          <table className="w-full border-collapse text-sm">
            <caption className="pb-3 text-left text-sm text-ink-soft">
              <span className="block font-spine text-base text-ink">{ft("list_counters")}</span>
              {asOf ? `${t("CP-SPREAD-as_of", { time: asOf })} · ` : ""}
              {t("CP-SPREAD-02")}
            </caption>
            <thead>
              <tr className={row}>
                <th scope="col" className={th}>
                  {ft("col_counter")}
                </th>
                <th scope="col" className={`${th} !pr-0 !text-right`}>
                  {ft("col_value")}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleCounters().map((k) => (
                <tr key={k} className={row}>
                  <th scope="row" className="py-2 pr-4 text-left font-normal text-ink">
                    {t(counterLabelId(k))}
                  </th>
                  <td className="py-2 text-right font-semibold tabular-nums text-ink">
                    {counts ? formatCount(counts[k]) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="receipt w-full max-w-2xl px-5 py-4">
          <table className="w-full border-collapse text-sm">
            <caption className="pb-3 text-left font-spine text-base text-ink">
              {t("CP-SPREAD-latest")}
            </caption>
            <thead>
              <tr className={row}>
                <th scope="col" className={th}>
                  {ft("col_generation")}
                </th>
                <th scope="col" className={th}>
                  {ft("col_state")}
                </th>
                <th scope="col" className={th}>
                  {ft("col_when")}
                </th>
                <th scope="col" className={`${th} !pr-0`}>
                  {ft("col_branch")}
                </th>
              </tr>
            </thead>
            <tbody>
              {latest.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-3 text-ink-soft">
                    {ft("no_candles")}
                  </td>
                </tr>
              ) : (
                latest.map((n) => (
                  <tr key={n.key} className={row}>
                    <td className="py-2 pr-4 tabular-nums text-ink">{formatCount(n.d)}</td>
                    <td className="py-2 pr-4 text-ink">{ft(STATUS_KEY[statusOf(n)])}</td>
                    <td className="py-2 pr-4 text-ink-soft">{relativeTime(n.t, lang)}</td>
                    <td className="py-2 text-ink-soft">
                      {n.pk === null && n.e === "o"
                        ? ft("card_seed")
                        : isGhostBorn(nodes, n.key)
                          ? ft("branch_ghost")
                          : ft("branch_pass")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {cities ? <CityTable cities={cities} /> : null}
    </section>
  );
}
