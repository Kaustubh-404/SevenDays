"use client";
// /spread — The Spread (§7, §17.2.7, FR-SPREAD-001…009, brief §5 H7 and §6). The tape itself, wound on a Reel on the
// cold void: the canvas draws the tree over the reel capture (a grey placeholder until X-reel lands), and its dots
// turn from static into light where people reached out. The DOM reels, the SCREENER COPY sticker on the demo reel,
// the "12 hands" label and the "your candle" leader line follow the canvas camera through `onFrame` (no React render
// per frame). Laptop: the stage + the deck's side rail. Phone: the stage on top (60% height), the counters below.
// Calm: the list view (receipts) is the default and REWIND is a stepped slider. TV mode (`?tv=1`): the shell hides
// chrome; the camera follows the newest growing tip; a QR code to /demo sits in a corner.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { renderSVG } from "uqr";
import { spreadId } from "@sd/chain-core";
import { Icon } from "@/components/shared/Icon";
import { Odometer } from "@/components/objects/Odometer";
import { Reel } from "@/components/objects/Reel";
import { Sticker } from "@/components/objects/Sticker";
import { useT, useFeatureT } from "@/lib/i18n";
import { useCalm } from "@/lib/use-prefs";
import { getLocalNodeIds } from "@/lib/ghosts";
import { CALM_STEPS } from "@/lib/fx/timelines/h7";
import { ErrorState, PrimaryButton, toast } from "@/components/shared";
import { countsFromStats, hhmm, lineageOf, newestTip, reachOutHeatmap, type SNode } from "./model";
import { useSpreadFeed } from "./useSpreadFeed";
import { SpreadCanvas, type SpreadCanvasHandle } from "./SpreadCanvas";
import type { SpreadLayout } from "./layout";
import { StatsRail } from "./StatsRail";
import { RewindButton, RewindOsd, RewindSlider, useRewind } from "./RewindControl";
import { ListView } from "./ListView";
import { NodeCard } from "./NodeCard";
import { Legend } from "./Legend";
import { CityBubbles } from "./CityBubbles";
import { cityMapOn, useCityBubbles } from "./useCityBubbles";
import { spreadStrings } from "./strings";

const noop = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
const useCanvasSupported = () =>
  useSyncExternalStore(
    noop,
    () => typeof document.createElement("canvas").getContext === "function",
    () => true,
  );

/** The reel capture sits a little wider than the tree it carries. */
const REEL_MARGIN = 1.12;

function TvQr() {
  const ft = useFeatureT(spreadStrings);
  const origin = useOrigin();
  if (!origin) return null;
  const url = `${origin}/demo`;
  const svg = renderSVG(url, { border: 2, whiteColor: "#EDE6D6", blackColor: "#06080D" });
  return (
    <figure className="pointer-events-auto flex flex-col items-center gap-2 rounded-key bg-cold-surface p-3 shadow-[inset_0_1px_0_rgb(237_230_214/0.08),0_14px_28px_-10px_rgb(0_0_0/0.75)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={"data:image/svg+xml;utf8," + encodeURIComponent(svg)}
        alt={`QR code: ${url}`}
        width={132}
        height={132}
        className="size-[132px] rounded-paper"
        data-testid="tv-qr"
      />
      <figcaption className="max-w-[150px] text-center font-spine text-sm text-bone">
        {ft("tv_qr")}
      </figcaption>
    </figure>
  );
}

/** A DOM label tied to a point on the canvas by a short leader line (positioned through a ref, per frame). */
function Leader({
  anchorRef,
  children,
  tone = "lantern",
}: {
  anchorRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
  tone?: "lantern" | "bone";
}) {
  return (
    <div
      ref={anchorRef}
      className="pointer-events-none absolute left-0 top-0 z-10 hidden"
      style={{ willChange: "transform" }}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 block h-px w-10 origin-left -rotate-45 ${tone === "lantern" ? "bg-lantern" : "bg-bone"}`}
      />
      <div className="absolute left-7 -top-12 whitespace-nowrap rounded-paper bg-cold-void/85 px-2 py-1">
        {children}
      </div>
    </div>
  );
}

function placeAt(
  el: HTMLDivElement | null,
  p: { x: number; y: number } | null,
  w: number,
  h: number,
) {
  if (!el) return;
  if (!p || p.x < -20 || p.y < -20 || p.x > w + 20 || p.y > h + 20) {
    el.style.display = "none";
    return;
  }
  el.style.display = "block";
  el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
}

function placeReel(
  el: HTMLDivElement | null,
  disc: { cx: number; cy: number; r: number } | null,
  v: { k: number; x: number; y: number },
) {
  if (!el) return;
  if (!disc || disc.r <= 0) {
    el.style.display = "none";
    return;
  }
  const R = disc.r * REEL_MARGIN;
  el.style.display = "block";
  el.style.width = `${2 * R}px`;
  el.style.transform = `translate(${v.x + (disc.cx - R) * v.k}px, ${v.y + (disc.cy - R) * v.k}px) scale(${v.k})`;
}

export function SpreadView() {
  const { t } = useT();
  const ft = useFeatureT(spreadStrings);
  const [calm] = useCalm();
  const params = useSearchParams();
  const tv = params?.get("tv") === "1";
  const canvasRef = useRef<SpreadCanvasHandle>(null);
  const supportedProbe = useCanvasSupported();
  const [unsupported, setUnsupported] = useState(false);
  /** null = the default for the mode (Calm: the list; otherwise the reel). */
  const [listChoice, setListChoice] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [hasLocal, setHasLocal] = useState(false);
  const [intro, setIntro] = useState<{
    phase: "hands" | "pullback" | "done";
    hands: number;
    tipKey: string | null;
  } | null>(null);
  const mainReel = useRef<HTMLDivElement>(null);
  const demoReel = useRef<HTMLDivElement>(null);
  const demoStamp = useRef<HTMLDivElement>(null);
  const handsLabel = useRef<HTMLDivElement>(null);
  const mineLabel = useRef<HTMLDivElement>(null);
  const anchors = useRef<{ tip: string | null; mine: string | null }>({ tip: null, mine: null });

  const onBorn = useCallback((keys: string[]) => canvasRef.current?.born(keys), []);
  const feed = useSpreadFeed({ live: true, onBorn });
  // FR-SPREAD-010: an aggregate fetched on its own, never merged into the node store.
  const cities = useCityBubbles();
  const nodes: SNode[] = useMemo(() => {
    void feed.version;
    return feed.store.nodes();
  }, [feed.store, feed.version]);

  const realCount = useMemo(() => nodes.filter((n) => n.demo === 0 && n.s !== "b").length, [nodes]);
  const chains = useMemo(() => nodes.filter((n) => n.demo === 0 && n.pk === null).length, [nodes]);
  const heat = useMemo(() => reachOutHeatmap(nodes), [nodes]);
  const final = feed.stats ? countsFromStats(feed.stats) : null;
  const rewind = useRewind(nodes, final, canvasRef, calm);
  const counts = rewind.state.counts ?? final;
  const asOf = hhmm(feed.stats?.updatedAt);

  useEffect(() => {
    let alive = true;
    void getLocalNodeIds()
      .then((ids) => {
        if (alive) setHasLocal(ids.length > 0);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // TV mode: follow the newest growing tip.
  const tipKey = useMemo(() => (tv ? (newestTip(nodes)?.key ?? null) : null), [tv, nodes]);
  // The key the camera last flew to, exposed as `data-focus-key` so the follow behaviour is testable (E2E-24).
  const [focusKey, setFocusKey] = useState<string | null>(null);
  useEffect(() => {
    if (!tv || !tipKey) return;
    const id = window.setTimeout(() => {
      canvasRef.current?.flyTo(tipKey, { k: 1.6, ms: 1500 });
      setFocusKey(tipKey);
    }, 300);
    return () => window.clearTimeout(id);
  }, [tv, tipKey]);

  const lineage = useMemo(() => {
    if (!mine) return null;
    const lin = lineageOf(nodes, mine);
    return new Set([mine, ...lin.ancestors, ...lin.descendants]);
  }, [mine, nodes]);

  const showHands =
    intro !== null &&
    intro.hands > 1 &&
    (intro.phase !== "done" || calm) &&
    rewind.state.phase === "idle";
  useEffect(() => {
    anchors.current = { tip: showHands ? (intro?.tipKey ?? null) : null, mine };
  }, [showHands, intro, mine]);

  // Every drawn frame: the DOM reels, the demo reel's stamp and the leader labels follow the camera.
  const onFrame = useCallback(
    (v: { k: number; x: number; y: number; w: number; h: number }, L: SpreadLayout) => {
      placeReel(mainReel.current, L.main.count > 0 ? L.main : null, v);
      placeReel(demoReel.current, L.demo, v);
      placeAt(
        demoStamp.current,
        L.demo
          ? { x: v.x + L.demo.cx * v.k, y: v.y + (L.demo.cy - L.demo.r * REEL_MARGIN) * v.k }
          : null,
        v.w,
        v.h,
      );
      const at = (key: string | null) => (key ? (canvasRef.current?.screenOf(key) ?? null) : null);
      placeAt(handsLabel.current, at(anchors.current.tip), v.w, v.h);
      placeAt(mineLabel.current, at(anchors.current.mine), v.w, v.h);
    },
    [],
  );

  const findMine = async () => {
    const ids = await getLocalNodeIds().catch(() => [] as string[]);
    for (const uuid of ids) {
      let sid: string;
      try {
        sid = spreadId(uuid);
      } catch {
        continue;
      }
      const keys = feed.store.keysFor(sid);
      const key = keys[keys.length - 1];
      if (key && feed.store.get(key)?.s !== "b") {
        setMine(key);
        setSelected(key);
        setListChoice(false);
        canvasRef.current?.flyTo(key, { k: 2.2, ms: 600 });
        return;
      }
    }
    toast(ft("find_none"));
  };

  const summary =
    realCount === 0
      ? ft("canvas_summary_empty")
      : ft("canvas_summary", {
          cursed: counts?.cursed ?? realCount,
          chains,
          reached: counts?.reachedOut ?? 0,
          depth: counts?.maxDepth ?? 0,
        });

  const forcedList = unsupported || !supportedProbe;
  const showList = forcedList || (listChoice ?? (calm && !tv));
  const liveish = feed.live === "polling";
  const badge = (
    <span className="inline-flex items-center" data-testid="live-badge">
      {liveish ? (
        <Sticker kind="liveish" seed="spread-liveish">
          {t("CP-SPREAD-live_ish")}
        </Sticker>
      ) : feed.live === "live" ? (
        <span className="inline-flex items-center gap-2 font-spine text-sm text-bone">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-rec" />
          {ft("live")}
        </span>
      ) : (
        <span className="font-spine text-sm text-bone-dim">{ft("connecting")}</span>
      )}
    </span>
  );

  if (feed.phase === "error") {
    return (
      <div className="px-4 py-12">
        <ErrorState
          title={ft("error_title")}
          body={ft("error_body")}
          live
          action={<PrimaryButton onClick={feed.retry}>{ft("retry")}</PrimaryButton>}
        />
      </div>
    );
  }

  const key = "key key-ghost !min-h-12 !px-4 text-sm";
  const iconKey = "key key-ghost !min-h-12 !min-w-12 !px-0";
  const rewindBusy = rewind.state.phase === "play" || rewind.state.phase === "rew";
  const slider = (
    <RewindSlider
      step={rewind.state.step ?? CALM_STEPS}
      onStep={rewind.seek}
      disabled={realCount === 0}
      label={t("CP-SPREAD-rewind").replace(/[◀▶■]/g, "").trim()}
      at={rewind.state.phase === "seek" ? rewind.state.at : null}
    />
  );

  return (
    <section
      aria-labelledby="spread-title"
      className={`flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px] ${tv ? "h-dvh" : "lg:h-[calc(100dvh-61px)]"}`}
    >
      <h1 id="spread-title" className="sr-only">
        {t("CP-SPREAD-01")}
      </h1>
      <div
        className={`relative overflow-hidden bg-cold-void ${tv ? "h-dvh lg:h-full" : showList ? "min-h-[60dvh] lg:h-full" : "h-[64dvh] min-h-[420px] lg:h-full"}`}
      >
        {/* The reels: captures under the canvas, moved with its camera. */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden ${showList ? "hidden" : ""}`}
        >
          <div ref={mainReel} className="absolute left-0 top-0 hidden origin-top-left opacity-40">
            <Reel />
          </div>
          <div ref={demoReel} className="absolute left-0 top-0 hidden origin-top-left opacity-30">
            <Reel />
          </div>
        </div>
        <div
          className={showList ? "hidden" : "h-full"}
          data-testid="spread-stage"
          {...(focusKey ? { "data-focus-key": focusKey } : {})}
        >
          <SpreadCanvas
            ref={canvasRef}
            nodes={nodes}
            version={feed.version}
            highlight={lineage}
            pulseKey={mine}
            selectedKey={selected}
            onSelect={setSelected}
            initialCamera="main"
            ariaLabel={summary}
            demoLabel={t("CP-SPREAD-demo")}
            calm={calm}
            onUnsupported={() => setUnsupported(true)}
            intro={!tv}
            onIntro={setIntro}
            drawDemoLabel={false}
            onFrame={onFrame}
          />
        </div>

        {!showList ? (
          <>
            {/* The demo reel's one SCREENER COPY sticker (FR-SPREAD-007). */}
            <div ref={demoStamp} className="pointer-events-none absolute left-0 top-0 z-10 hidden">
              <div className="-translate-x-1/2 -translate-y-full pb-1">
                <Sticker kind="screener" seed="spread-demo-reel">
                  {ft("screener")}
                </Sticker>
              </div>
            </div>
            <Leader anchorRef={handsLabel}>
              <Odometer value={intro?.hands ?? 0} label={ft("hands", { n: "" }).trim()} size="sm" />
            </Leader>
            <Leader anchorRef={mineLabel}>
              <span className="font-spine text-sm text-lantern">{ft("your_candle")}</span>
            </Leader>
            <p className="sr-only" role="status">
              {showHands && intro ? ft("hands_sr", { n: intro.hands }) : ""}
            </p>
          </>
        ) : null}

        {showList ? (
          <div className="h-full">
            <ListView
              toolbar={calm && realCount > 0 ? slider : null}
              nodes={nodes}
              counts={counts}
              asOf={asOf}
              cities={cityMapOn() ? cities : null}
              at={rewind.state.phase === "seek" ? rewind.state.at : null}
              {...(forcedList ? {} : { onClose: () => setListChoice(false) })}
            />
          </div>
        ) : null}

        {/* top-left: title + legend */}
        {!showList ? (
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-2">
            {tv ? (
              <p aria-hidden="true" className="font-osd text-base uppercase text-bone">
                {t("CP-SPREAD-01")}
              </p>
            ) : (
              <Legend />
            )}
          </div>
        ) : null}

        {/* top-right: city bubbles, a separate layer that never points at a node (FR-SPREAD-010) */}
        {!showList && !tv ? (
          <div className="pointer-events-none absolute right-3 top-3 z-10 flex justify-end">
            <CityBubbles cities={cities} />
          </div>
        ) : null}

        {/* banners */}
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-x-3 top-24 z-10 flex flex-col items-center gap-2 lg:left-1/2 lg:right-auto lg:top-3 lg:-translate-x-1/2"
        >
          {liveish && feed.phase === "ready" ? (
            <p
              className="rounded-key bg-cold-surface px-3 py-2 text-sm text-bone shadow-[0_10px_20px_-12px_rgb(0_0_0/0.8)]"
              data-testid="live-lost"
            >
              {t("CP-SPREAD-live_lost")}
            </p>
          ) : null}
          {feed.phase === "cached" && feed.cachedAt ? (
            <p className="flex flex-wrap items-center gap-3 rounded-key bg-cold-surface px-3 py-1 text-sm text-bone">
              {t("CP-SPREAD-showing_from", {
                time: hhmm(new Date(feed.cachedAt).toISOString()) ?? "",
              })}
              <button type="button" onClick={feed.retry} className="ink-link px-2 text-bone">
                {ft("retry")}
              </button>
            </p>
          ) : null}
        </div>

        {feed.phase === "loading" ? (
          <p
            role="status"
            className="absolute inset-0 z-10 flex items-center justify-center font-osd text-base uppercase text-bone sm:text-xl"
          >
            {t("CP-SPREAD-loading")}
          </p>
        ) : null}

        {feed.phase !== "loading" && realCount === 0 && !showList ? (
          <div className="light-pool absolute inset-x-3 bottom-24 z-10 mx-auto flex max-w-sm flex-col items-center gap-3 p-4 text-center">
            <p className="text-base text-bone">{t("CP-SPREAD-03")}</p>
            <Link href="/" className="key key-lantern no-underline">
              {ft("start_tape")}
            </Link>
          </div>
        ) : null}

        {!showList ? <RewindOsd state={rewind.state} calm={calm} onStop={rewind.stop} /> : null}

        {/* node card / find-my-candle card */}
        {selected && !showList ? (
          <div className="pointer-events-none absolute left-3 top-28 z-20 lg:bottom-24 lg:top-auto">
            <NodeCard
              nodes={nodes}
              nodeKey={selected}
              mine={selected === mine}
              onClose={() => setSelected(null)}
            />
          </div>
        ) : null}

        {/* controls: a strip of VCR keys */}
        {!tv && !showList ? (
          <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center gap-2">
            {hasLocal ? (
              <button type="button" onClick={() => void findMine()} className={key}>
                <Icon name="crosshair" className="size-4" />
                {t("CP-SPREAD-find_mine")}
              </button>
            ) : null}
            {calm ? (
              slider
            ) : (
              <RewindButton
                onClick={rewind.start}
                onHoldStart={() => rewind.hold()}
                onHoldEnd={rewind.release}
                disabled={realCount === 0 || rewindBusy}
              />
            )}
            <Link href="/spread?tv=1" className={`${key} no-underline`}>
              <Icon name="tv" className="size-4" />
              {t("CP-SPREAD-tv_mode")}
            </Link>
            <button
              type="button"
              aria-pressed={showList}
              onClick={() => setListChoice(true)}
              className={key}
            >
              <Icon name="list" className="size-4" />
              {t("CP-SPREAD-list_view")}
            </button>
            <span className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => canvasRef.current?.zoomBy(1 / 1.4)}
                className={iconKey}
              >
                <Icon name="minus" className="size-4" />
                <span className="sr-only">{ft("zoom_out")}</span>
              </button>
              <button
                type="button"
                onClick={() => canvasRef.current?.zoomBy(1.4)}
                className={iconKey}
              >
                <Icon name="plus" className="size-4" />
                <span className="sr-only">{ft("zoom_in")}</span>
              </button>
              <button
                type="button"
                onClick={() => canvasRef.current?.fit("all")}
                className={iconKey}
              >
                <Icon name="expand" className="size-4" />
                <span className="sr-only">{ft("show_all")}</span>
              </button>
            </span>
          </div>
        ) : null}

        {tv ? (
          <>
            <div className="absolute bottom-4 right-4 z-10">
              <TvQr />
            </div>
            <Link
              href="/spread"
              className="ink-link absolute left-3 top-14 z-10 px-3 text-sm text-bone-dim hover-fine:text-bone"
            >
              {ft("tv_exit")}
            </Link>
          </>
        ) : null}
      </div>

      <StatsRail
        variant="rail"
        counts={counts}
        asOf={asOf}
        heat={heat}
        fast={rewind.state.phase !== "idle"}
        badge={badge}
        className="hidden overflow-y-auto lg:flex"
      />
      <StatsRail
        variant="cards"
        counts={counts}
        asOf={asOf}
        heat={heat}
        fast={rewind.state.phase !== "idle"}
        badge={badge}
        className={`lg:hidden ${tv ? "hidden" : ""}`}
      />
    </section>
  );
}
