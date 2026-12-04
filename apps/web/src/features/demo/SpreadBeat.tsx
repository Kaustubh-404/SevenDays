"use client";
// /demo chapter 7 (§17.3, ui-brief §5 H7): the real Spread on its cold void, flames where people reached out. The camera
// starts on the small demo reel where "your candle" pulses, then flies to the real reel; the odometers show real counts
// "as of hh:mm". The demo uses a snapshot (no Realtime): the latest /api/chain + /api/stats (FR-DEMO-006). Only the
// chrome is the demo's; the canvas, rail and model belong to features/spread.
import { useEffect, useMemo, useRef, useState } from "react";
import { spreadId } from "@sd/chain-core";
import { Sticker } from "@/components/objects";
import { useT, useFeatureT } from "@/lib/i18n";
import { useCalm } from "@/lib/use-prefs";
import { SpreadCanvas, type SpreadCanvasHandle } from "@/features/spread/SpreadCanvas";
import { StatsRail } from "@/features/spread/StatsRail";
import { useSpreadFeed } from "@/features/spread/useSpreadFeed";
import { countsFromStats, hhmm, reachOutHeatmap } from "@/features/spread/model";
import { demoStrings } from "./strings";

const DWELL_MS = 1300;
const FLY_MS = 2200;

export function SpreadBeat({ nodeId, onFlown }: { nodeId: string | null; onFlown: () => void }) {
  const { t } = useT();
  const ft = useFeatureT(demoStrings);
  const [calm] = useCalm();
  const canvas = useRef<SpreadCanvasHandle>(null);
  const feed = useSpreadFeed({ live: false });
  const [flown, setFlown] = useState(false);
  const nodes = useMemo(() => {
    void feed.version;
    return feed.store.nodes();
  }, [feed.store, feed.version]);
  const myKey = useMemo(() => {
    if (!nodeId) return null;
    try {
      const keys = feed.store.keysFor(spreadId(nodeId));
      return keys[keys.length - 1] ?? null;
    } catch {
      return null;
    }
    // re-resolve when the projection changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, feed.store, feed.version]);
  const flownCb = useRef(onFlown);
  useEffect(() => {
    flownCb.current = onFlown;
  });
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const onReady = () => {
    // Show the visitor's candle in the demo reel, then fly to the real tree.
    timers.current.push(
      window.setTimeout(() => {
        canvas.current?.fit("main", calm ? 0 : FLY_MS);
        timers.current.push(
          window.setTimeout(
            () => {
              setFlown(true);
              flownCb.current();
            },
            calm ? 200 : FLY_MS + 100,
          ),
        );
      }, DWELL_MS),
    );
  };

  const counts = feed.stats ? countsFromStats(feed.stats) : null;
  const real = nodes.filter((n) => n.demo === 0 && n.s !== "b").length;
  const summary = ft("spread_note");

  return (
    <section
      aria-labelledby="demo-spread-title"
      className="flex w-full flex-col gap-3"
      data-flown={flown ? "1" : "0"}
    >
      <div className="flex flex-col gap-1">
        <h2 id="demo-spread-title" className="text-2xl text-bone">
          {ft("spread_title")}
        </h2>
        <p className="text-base text-bone-dim">{summary}</p>
      </div>
      <div
        data-world="cold"
        className="relative h-[40dvh] min-h-[240px] overflow-hidden rounded-key bg-cold-void shadow-[inset_0_0_0_1px_rgb(237_230_214/0.06),0_14px_28px_-10px_rgb(0_0_0/0.75)] lg:h-[44dvh]"
      >
        <SpreadCanvas
          ref={canvas}
          nodes={nodes}
          version={feed.version}
          highlight={null}
          pulseKey={myKey}
          selectedKey={null}
          initialCamera="demo"
          ariaLabel={`${t("CP-SPREAD-01")}: ${real}. ${summary}`}
          demoLabel={t("CP-SPREAD-demo")}
          calm={calm}
          onReady={onReady}
        />
        {feed.phase === "loading" ? (
          <p
            role="status"
            className="absolute inset-0 flex items-center justify-center font-osd text-sm uppercase text-osd"
          >
            {t("CP-SPREAD-loading")}
          </p>
        ) : null}
        {myKey && !flown ? (
          <span className="pointer-events-none absolute left-3 top-3">
            <Sticker kind="custom" ink="ink" seed="demo-your-candle">
              {ft("your_candle")}
            </Sticker>
          </span>
        ) : null}
      </div>
      <StatsRail
        variant="cards"
        counts={counts}
        asOf={hhmm(feed.stats?.updatedAt)}
        heat={reachOutHeatmap(nodes)}
        only={[
          "cursed",
          "reachedOut",
          "repliesSelf",
          "repliesVerified",
          "ghostsJoined",
          "maxDepth",
        ]}
        noHeatmap
        className="!px-0 !py-2"
      />
    </section>
  );
}
