"use client";
// City bubbles (FR-SPREAD-010, stretch, `citymap` flag): a separate layer on The Spread, never joined to tree nodes.
// Only cities where at least 3 real players switched their city on; each shows a lower-bound band ("3+", "10+"…),
// never an exact count, and sits in its own panel away from the canvas so no bubble points at a candle. The list view
// carries the same data as a table (CityTable). A closed strip by default (like the Legend), so it never covers the reel.
import { useState } from "react";
import type { CityBubble } from "@sd/contracts";
import { useFeatureT } from "@/lib/i18n";
import { spreadStrings } from "./strings";

/** Bubble diameter per band (px). */
const SIZE: Record<CityBubble["band"], number> = { 3: 36, 10: 44, 25: 52, 100: 62 };

function Bubble({ band }: { band: CityBubble["band"] }) {
  const d = SIZE[band];
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: d, height: d }}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full">
        <circle
          cx="32"
          cy="32"
          r="30"
          fill="var(--crt-glow)"
          fillOpacity="0.1"
          stroke="var(--bone-dim)"
          strokeWidth={(64 / d) * 1.5}
          strokeDasharray="4 3"
        />
      </svg>
      <span className="relative font-body text-sm font-semibold leading-none text-bone">
        {band}+
      </span>
    </span>
  );
}

export function CityBubbles({
  cities,
  className,
}: {
  cities: readonly CityBubble[];
  className?: string;
}) {
  const ft = useFeatureT(spreadStrings);
  // Closed by default everywhere: open, it would cover the reel on laptops (brief §6 /spread). One tap opens it.
  const [open, setOpen] = useState(false);
  if (cities.length === 0) return null;
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={`group pointer-events-auto max-w-[min(18rem,calc(100vw-12.5rem))] rounded-key bg-cold-surface/95 text-sm text-bone shadow-[inset_0_1px_0_rgb(237_230_214/0.08),0_10px_20px_-12px_rgb(0_0_0/0.8)] open:p-3 lg:max-w-[20rem] ${className ?? ""}`}
      data-testid="city-bubbles"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 font-spine text-sm text-bone-dim hover-fine:text-bone group-open:px-0">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
          <circle
            cx="8"
            cy="8"
            r="6"
            fill="none"
            stroke="var(--bone-dim)"
            strokeWidth="1.3"
            strokeDasharray="2 1.6"
          />
        </svg>
        {ft("cities_title", { n: cities.length })}
      </summary>
      <ul className="flex flex-wrap items-end gap-x-3 gap-y-2">
        {cities.map((c) => (
          <li key={c.city} className="flex max-w-24 flex-col items-center gap-1" data-band={c.band}>
            <Bubble band={c.band} />
            <span className="max-w-24 truncate text-center text-xs text-bone" title={c.city}>
              {c.city}
            </span>
            <span className="sr-only">{ft("city_band", { n: c.band })}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 max-w-64 text-xs text-bone-dim">{ft("cities_hint")}</p>
    </details>
  );
}

/** The accessible text equivalent, for the list view (§7.7, §17.9). */
export function CityTable({ cities }: { cities: readonly CityBubble[] }) {
  const ft = useFeatureT(spreadStrings);
  const th = "py-2 pr-4 text-left font-spine text-xs text-ink-soft";
  const row = "border-b border-dashed border-ink/25 last:border-b-0";
  return (
    <div className="receipt w-full max-w-md px-5 py-4">
      <table className="w-full border-collapse text-sm" data-testid="city-table">
        <caption className="pb-3 text-left text-sm text-ink-soft">{ft("cities_caption")}</caption>
        <thead>
          <tr className={row}>
            <th scope="col" className={th}>
              {ft("col_city")}
            </th>
            <th scope="col" className={`${th} !pr-0`}>
              {ft("col_players")}
            </th>
          </tr>
        </thead>
        <tbody>
          {cities.length === 0 ? (
            <tr>
              <td colSpan={2} className="py-3 text-ink-soft">
                {ft("cities_none")}
              </td>
            </tr>
          ) : (
            cities.map((c) => (
              <tr key={c.city} className={row}>
                <th scope="row" className="py-2 pr-4 text-left font-normal text-ink">
                  {c.city}
                </th>
                <td className="py-2 text-ink">{ft("city_band", { n: c.band })}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
