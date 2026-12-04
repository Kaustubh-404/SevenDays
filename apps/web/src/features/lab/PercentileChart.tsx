"use client";
// An accessible inline-SVG percentile chart: the p10–p90 band and the median line of "people cursed" over hours,
// with labelled axes, a <title>/<desc> summary and a screen-reader table of the same numbers.
import { useEffect, useId, useRef, useState } from "react";
import { useFeatureT } from "@/lib/i18n";
import { labStrings } from "./strings";

export type SeriesPoint = { h: number; p10: number; p50: number; p90: number };

function niceMax(v: number): number {
  if (v <= 5) return 5;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function PercentileChart({
  series,
  runs,
}: {
  series: readonly SeriesPoint[];
  runs: number;
}) {
  const ft = useFeatureT(labStrings);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // The drawing is as wide as its box (1 unit = 1 px), so the 12 px axis text stays 12 px on a phone.
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(640);
  const ready = series.length >= 2;
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e?.contentRect.width ?? 0);
      if (w > 0) setW(Math.max(280, w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);
  if (series.length < 2) return null;
  const H = W < 480 ? 240 : 300;
  const m = { l: 56, r: 16, t: 16, b: 44 };
  const last = series[series.length - 1]!;
  const xMax = last.h;
  const yMax = niceMax(Math.max(1, ...series.map((p) => p.p90)));
  const x = (h: number) => m.l + (h / xMax) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - (v / yMax) * (H - m.t - m.b);
  const band = [
    ...series.map((p) => `${x(p.h)},${y(p.p90)}`),
    ...[...series].reverse().map((p) => `${x(p.h)},${y(p.p10)}`),
  ].join(" ");
  const line = (k: "p10" | "p50" | "p90") => series.map((p) => `${x(p.h)},${y(p[k])}`).join(" ");
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * yMax));
  const xStep = xMax <= 24 ? 6 : xMax <= 72 ? 12 : 24;
  const xTicks: number[] = [];
  for (let h = 0; h <= xMax + 1e-9; h += xStep) xTicks.push(h);
  const desc = ft("chart_desc", {
    runs: runs.toLocaleString("en-IN"),
    h: last.h,
    p10: last.p10,
    p50: last.p50,
    p90: last.p90,
  });
  return (
    <figure ref={box} className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={`${id}-t ${id}-d`}
        className="h-auto w-full"
      >
        <title id={`${id}-t`}>{ft("chart_title")}</title>
        <desc id={`${id}-d`}>{desc}</desc>
        {yTicks.map((v) => (
          <g key={`y${v}`}>
            <line
              x1={m.l}
              x2={W - m.r}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--bone-dim)"
              strokeOpacity="0.2"
              strokeWidth="1"
            />
            <text x={m.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--bone-dim)">
              {v}
            </text>
          </g>
        ))}
        {xTicks.map((h) => (
          <text
            key={`x${h}`}
            x={x(h)}
            y={H - m.b + 18}
            textAnchor="middle"
            fontSize="12"
            fill="var(--bone-dim)"
          >
            {h}
          </text>
        ))}
        <text
          x={(m.l + W - m.r) / 2}
          y={H - 6}
          textAnchor="middle"
          fontSize="13"
          fill="var(--bone)"
        >
          {ft("axis_hours")}
        </text>
        <text
          x={14}
          y={(m.t + H - m.b) / 2}
          textAnchor="middle"
          fontSize="13"
          fill="var(--bone)"
          transform={`rotate(-90 14 ${(m.t + H - m.b) / 2})`}
        >
          {ft("axis_people")}
        </text>
        <polygon points={band} fill="var(--lantern)" opacity="0.18" />
        <polyline
          points={line("p10")}
          fill="none"
          stroke="var(--lantern)"
          strokeOpacity="0.6"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <polyline
          points={line("p90")}
          fill="none"
          stroke="var(--lantern)"
          strokeOpacity="0.6"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <polyline points={line("p50")} fill="none" stroke="var(--lantern)" strokeWidth="2.5" />
        <line x1={m.l} x2={m.l} y1={m.t} y2={H - m.b} stroke="var(--bone-dim)" strokeWidth="1" />
        <line
          x1={m.l}
          x2={W - m.r}
          y1={H - m.b}
          y2={H - m.b}
          stroke="var(--bone-dim)"
          strokeWidth="1"
        />
      </svg>
      <figcaption className="flex flex-wrap gap-4 text-sm text-bone-dim">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-3 w-5 rounded-[2px] bg-lantern/20" />{" "}
          {ft("legend_band")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-[3px] w-5 bg-lantern" />{" "}
          {ft("legend_median")}
        </span>
      </figcaption>
      <table className="sr-only">
        <caption>{ft("table_caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{ft("col_hour")}</th>
            <th scope="col">p10</th>
            <th scope="col">p50</th>
            <th scope="col">p90</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.h}>
              <th scope="row">{p.h}</th>
              <td>{p.p10}</td>
              <td>{p.p50}</td>
              <td>{p.p90}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
