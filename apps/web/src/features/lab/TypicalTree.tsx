"use client";
// The typical run's tree (the run closest to the median), laid out with the Spread's own radial layout and grown
// node by node in claim order (~3 s). Calm tape / reduced motion: the finished tree, no animation.
import { useEffect, useMemo, useState } from "react";
import type { TreeNode } from "@sd/chain-sim";
import type { NodeState } from "@sd/contracts";
import { SPREAD_STATE_CODES } from "@sd/contracts";
import { useCalm } from "@/lib/use-prefs";
import { useFeatureT } from "@/lib/i18n";
import { layoutSpread, type LayoutInput } from "@/features/spread/layout";
import { labStrings } from "./strings";

const MAX_NODES = 1500;
const GROW_MS = 3000;

const FILL: Record<NodeState, string> = {
  received: "var(--bone-dim)",
  warmed: "var(--bone-dim)",
  summoned: "var(--bone-dim)",
  rewound: "var(--bone-dim)",
  lifted: "var(--lantern)",
  lapsed: "var(--candle-ghost)",
  broken: "var(--wick)",
};

export function TypicalTree({ tree, runKey }: { tree: readonly TreeNode[]; runKey: string }) {
  const ft = useFeatureT(labStrings);
  const [calm] = useCalm();
  const [replay, setReplay] = useState(0);
  const [shown, setShown] = useState(0);
  const nodes = tree.slice(0, MAX_NODES);
  const layout = useMemo(() => {
    const input: LayoutInput[] = nodes.map((n, i) => ({
      key: String(i),
      pk: n.parent >= 0 && n.parent < MAX_NODES ? String(n.parent) : null,
      d: n.depth,
      t: i,
      s: n.state === "broken" ? "l" : SPREAD_STATE_CODES[n.state],
      e: n.parent >= 0 ? "p" : "o",
      demo: 0,
    }));
    return layoutSpread(input);
    // `runKey` identifies the tree; the array identity changes with every summary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  useEffect(() => {
    const total = layout.keys.length;
    if (calm) {
      const id = window.requestAnimationFrame(() => setShown(total));
      return () => window.cancelAnimationFrame(id);
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const e = Math.min(1, (now - start) / GROW_MS);
      setShown(Math.round(total * e));
      if (e < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [layout, calm, replay]);

  const r = layout.main.r;
  const order = (k: string) => Number(k);
  return (
    <figure className="flex flex-col gap-3">
      <svg
        viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`}
        role="img"
        aria-label={ft("tree_desc", { n: tree.length })}
        className="light-pool mx-auto aspect-square w-full max-w-md"
      >
        {Array.from(layout.edgeTo).map((to, j) => {
          const from = layout.edgeFrom[j]!;
          if (order(layout.keys[to]!) >= shown) return null;
          return (
            <line
              key={j}
              x1={layout.x[from]}
              y1={layout.y[from]}
              x2={layout.x[to]}
              y2={layout.y[to]}
              stroke="var(--lantern)"
              strokeOpacity="0.35"
              strokeWidth={Math.max(1, r / 260)}
            />
          );
        })}
        {layout.keys.map((k, i) => {
          if (order(k) >= shown) return null;
          const n = nodes[order(k)];
          return (
            <circle
              key={k}
              cx={layout.x[i]}
              cy={layout.y[i]}
              r={Math.max(2.2, r / 120)}
              fill={n ? FILL[n.state] : "var(--bone-dim)"}
            />
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm text-bone-dim">
        <span>{ft("tree_desc", { n: tree.length })}</span>
        {calm ? null : (
          <button
            type="button"
            onClick={() => setReplay((x) => x + 1)}
            className="key key-ghost !min-h-11 text-sm"
          >
            {ft("tree_replay")}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
