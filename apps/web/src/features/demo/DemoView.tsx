"use client";
// /demo — the 60-second screener (§17.3, FR-DEMO-001…006; ui-brief §6 /demo laptop + phone, §5 H1/H2; spec decisions
// #63–#65). No login (an anonymous session starts on "Accept the tape").
//
// Laptop (≥ 1024 px): the left 60% is the room (R1, a grey placeholder at the photo's 3:2 until the capture lands) with
// each chapter playing in it; at the lift the whole room swaps R1 → R2 in H2's warm window (LiftSequence onWarm) and the
// world stays warm from then on. The right 40% is a sleeve back, "IN THIS SCREENER": the chapter rows with timecodes
// 00:00–01:00 (the one progress system; the current row is lit and says "now playing"), a "watch for" panel, Start over
// in the small print (behind a confirm), the end card on the last chapter, and the VCR transport (Back, Next ▶▶|, ⋯).
// Phone: a tight crop of the same room; the tape counter shows the chapter; one thing per chapter; Back / Next pinned in
// the thumb zone (Next bottom-right); the chapter list, Calm, Sound, Behind the tape and Start over sit in the ⋯ sheet.
//
// Privacy: the ghost's name lives only in lib/ghosts; the draft request carries `{friend}` (shown on the receipt).
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DEMO_GHOST_NAME, DEMO_MEMORY, cachedDemoOpeners } from "@sd/copy";
import { buildDraftPayload, restoreOpener } from "@sd/privacy";
import type { DraftResponse } from "@sd/contracts";
import { Placeholder, Sleeve, SleevePanel } from "@/components/objects";
import { CAPTURES } from "@/lib/captures";
import { CalmToggle, GhostButton, PrimaryButton, Sheet, SoundToggle } from "@/components/shared";
import { Icon } from "@/components/shared/Icon";
import { BehindTheTape } from "@/components/about/BehindTheTape";
import { World } from "@/components/shell/World";
import { api } from "@/lib/api";
import { saveGhost } from "@/lib/ghosts";
import { reportClientEvent, track } from "@/lib/analytics";
import { useFeatureT } from "@/lib/i18n";
import { ColdOpen, GhostBeat, RulesBeat } from "./IntroBeats";
import type { DraftState } from "./DraftsBeat";
import { liftDemoNode, resetDemoState, startDemoNode, type DemoNode } from "./session";
import { Screener, useLaptop } from "./ui";
import { demoStrings } from "./strings";

// Later chapters load on demand (brief §7 performance): the cold open paints with only what it needs, and the rest
// is fetched in the background right after the page loads (prefetchChapters), so no chapter waits on the network.
const loadDrafts = () => import("./DraftsBeat");
const loadSend = () => import("./SendBeat");
const loadGame = () => import("./GameBeat");
const loadSpread = () => import("./SpreadBeat");
const loadPeek = () => import("./HauntPeek");
const loadEnd = () => import("./EndCard");
const DraftsBeat = dynamic(() => loadDrafts().then((m) => m.DraftsBeat));
const SendBeat = dynamic(() => loadSend().then((m) => m.SendBeat));
const GameBeat = dynamic(() => loadGame().then((m) => m.GameBeat));
const SpreadBeat = dynamic(() => loadSpread().then((m) => m.SpreadBeat));
const HauntPeek = dynamic(() => loadPeek().then((m) => m.HauntPeek));
const EndCard = dynamic(() => loadEnd().then((m) => m.EndCard));
function prefetchChapters() {
  for (const load of [loadDrafts, loadSend, loadGame, loadSpread, loadPeek, loadEnd]) void load().catch(() => {});
}

export const BEATS = [
  "cold",
  "rules",
  "ghost",
  "drafts",
  "send",
  "game",
  "spread",
  "haunt",
] as const;
export type Beat = (typeof BEATS)[number];

/** The screener's timecodes (mm:ss into the 60 seconds), matching DEMO.md and e2e/demo.spec.ts. */
export const CHAPTER_AT: Record<Beat, string> = {
  cold: "00:00",
  rules: "00:10",
  ghost: "00:14",
  drafts: "00:18",
  send: "00:26",
  game: "00:34",
  spread: "00:46",
  haunt: "00:54",
};
const TITLE: Record<Beat, `ch_${Beat}`> = {
  cold: "ch_cold",
  rules: "ch_rules",
  ghost: "ch_ghost",
  drafts: "ch_drafts",
  send: "ch_send",
  game: "ch_game",
  spread: "ch_spread",
  haunt: "ch_haunt",
};
const WATCH: Record<Beat, `watch_${Beat}`> = {
  cold: "watch_cold",
  rules: "watch_rules",
  ghost: "watch_ghost",
  drafts: "watch_drafts",
  send: "watch_send",
  game: "watch_game",
  spread: "watch_spread",
  haunt: "watch_haunt",
};
/** --temp per chapter before the lift (twilight thins as kindness is written); 1 from the lift on. */
const TEMP: Record<Beat, number> = {
  cold: 0,
  rules: 0,
  ghost: 0.25,
  drafts: 0.4,
  send: 0.5,
  game: 1,
  spread: 1,
  haunt: 1,
};

/** Shown in the receipt's raw request when the demo runs without a server node (nothing is sent then). */
const NO_NODE = "00000000-0000-4000-8000-000000000000";

const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([p, new Promise<T>((res) => window.setTimeout(() => res(fallback), ms))]);

/** The room: R1 (cold) and R2 (the same framing, by candlelight) cover the stage at 3:2, plus the dark of H2. */
function Room({ warm, dark }: { warm: boolean; dark: boolean }) {
  const slot = (id: string, color: string, on: boolean) => (
    <span
      aria-hidden="true"
      className="absolute left-1/2 top-1/2 w-[max(100%,150dvh)] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-[400ms] ease-out calm:duration-300"
      style={{ opacity: on ? 1 : 0 }}
    >
      {CAPTURES[id as "R1" | "R2"] ? (
        <picture className="block w-full">
          <source
            type="image/avif"
            srcSet={`${CAPTURES[id as "R1" | "R2"]!.small?.avif ?? CAPTURES[id as "R1" | "R2"]!.avif} 900w, ${CAPTURES[id as "R1" | "R2"]!.avif} 1600w`}
            sizes="(min-width: 1024px) 60vw, 150dvh"
          />
          <img
            src={CAPTURES[id as "R1" | "R2"]!.webp}
            alt=""
            className="block w-full"
            style={{ aspectRatio: "3 / 2", objectFit: "cover" }}
            decoding="async"
            fetchPriority={on ? "high" : "low"}
          />
        </picture>
      ) : (
        <Placeholder id={id} ratio={3 / 2} className="w-full" style={{ backgroundColor: color }} />
      )}
    </span>
  );
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden lg:absolute"
    >
      {slot("R1", "var(--placeholder-cold)", !warm)}
      {slot("R2", "var(--placeholder-warm)", warm)}
      {/* the light in the room: the TV's cold glow, or the candles' warm pool (light, so CSS is honest) */}
      <span
        className="absolute inset-0 transition-opacity duration-[400ms]"
        style={{
          opacity: warm ? 0 : 1,
          background:
            "radial-gradient(60% 50% at 50% 42%, color-mix(in oklab, var(--crt-glow) 10%, transparent), transparent 70%)",
        }}
      />
      <span
        className="absolute inset-0 transition-opacity duration-[400ms]"
        style={{
          opacity: warm ? 1 : 0,
          background:
            "radial-gradient(55% 45% at 50% 55%, color-mix(in oklab, var(--flame-core) 14%, transparent), color-mix(in oklab, var(--lantern) 6%, transparent) 45%, transparent 75%)",
        }}
      />
      {/* shadow at the edges of the room */}
      <span
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse at center, transparent 45%, rgb(0 0 0 / 0.6) 100%)",
        }}
      />
      {/* H2 0–500 ms: the room behind dims to black; it lifts when the warm world opens */}
      <span
        className="absolute inset-0 bg-black transition-opacity duration-500 ease-in"
        style={{ opacity: dark ? 0.92 : 0 }}
      />
    </div>
  );
}

function ChapterList({
  beat,
  testId,
  compact = false,
}: {
  beat: Beat;
  testId: string;
  compact?: boolean;
}) {
  const ft = useFeatureT(demoStrings);
  const idx = BEATS.indexOf(beat);
  return (
    <ol data-testid={testId} className="flex flex-col">
      {BEATS.map((b, i) => {
        const current = i === idx;
        const done = i < idx;
        const row = (
          <>
            <span className="w-[5.5ch] shrink-0 font-clock text-sm text-ink">{CHAPTER_AT[b]}</span>
            <span
              className={`min-w-0 flex-1 truncate text-base text-ink ${current ? "font-bold" : ""}`}
            >
              {ft(TITLE[b])}
            </span>
            {current ? (
              <span className="flex shrink-0 items-center gap-1 font-spine text-xs text-ink">
                <Icon name="tr-play" className="size-4" />
                {ft("now_playing")}
              </span>
            ) : done ? (
              <span className="flex shrink-0 items-center text-ink-soft">
                <Icon name="check" className="size-4" />
                <span className="sr-only">{ft("done")}</span>
              </span>
            ) : (
              <span className="sr-only">{ft("not_yet")}</span>
            )}
          </>
        );
        return (
          <li
            key={b}
            aria-current={current ? "step" : undefined}
            data-current={current ? "1" : undefined}
            className="relative"
          >
            {/* the current row is lit: a lantern's pool on the paper (light, so CSS), plus the words "now playing" */}
            {current ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-2 -inset-y-1"
                style={{
                  background:
                    "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 70%, transparent), color-mix(in oklab, var(--lantern) 28%, transparent) 60%, transparent)",
                }}
              />
            ) : null}
            <span
              className={`relative flex items-center gap-3 px-1 ${compact ? "min-h-7" : "min-h-8"}`}
            >
              {row}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function RestartSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const ft = useFeatureT(demoStrings);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={ft("restart_title")}
      description={ft("restart_body")}
      footer={
        <>
          <PrimaryButton
            onClick={() => {
              resetDemoState();
              window.location.assign("/demo");
            }}
            data-testid="demo-restart-confirm"
          >
            {ft("restart_yes")}
          </PrimaryButton>
          <GhostButton onClick={() => onOpenChange(false)}>{ft("restart_no")}</GhostButton>
        </>
      }
    />
  );
}

function MenuSheet({
  beat,
  open,
  onOpenChange,
  onRestart,
  trigger,
}: {
  beat: Beat;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onRestart: () => void;
  trigger: ReactNode;
}) {
  const ft = useFeatureT(demoStrings);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={ft("menu_title")} trigger={trigger}>
      <div className="flex flex-col gap-5">
        <div className="paper on-paper px-4 py-3 lg:hidden" style={{ boxShadow: "none" }}>
          <h3 className="mb-1 font-spine text-sm text-ink-soft">{ft("chapters")}</h3>
          <ChapterList beat={beat} testId="demo-chapters-menu" />
        </div>
        <div className="flex flex-col">
          <CalmToggle label={ft("calm_label")} description="" />
          <SoundToggle label={ft("sound_label")} description="" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BehindTheTape />
          <button type="button" onClick={onRestart} className="ink-link text-sm text-bone">
            {ft("start_over")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function DemoView() {
  const ft = useFeatureT(demoStrings);
  const laptop = useLaptop();
  // fetch the later chapters once the cold open has painted and the page has loaded
  useEffect(() => {
    const go = () => window.setTimeout(prefetchChapters, 400);
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => window.removeEventListener("load", go);
  }, []);
  const [beat, setBeat] = useState<Beat>("cold");
  const [name, setName] = useState(DEMO_GHOST_NAME);
  const [memory, setMemory] = useState(DEMO_MEMORY);
  const [draft, setDraft] = useState<DraftState>({ status: "idle" });
  const [selected, setSelected] = useState(0);
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [lifted, setLifted] = useState(false);
  const [dark, setDark] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [restartOpen, setRestartOpen] = useState(false);
  const nodeP = useRef<Promise<DemoNode> | null>(null);
  const node = useRef<DemoNode | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const completed = useRef(false);
  const liftSent = useRef(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const focusNext = () => nextRef.current?.focus({ preventScroll: true });

  // ?reset=1: forget this browser's demo state and start clean.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("reset") === "1") {
      resetDemoState();
      window.history.replaceState(null, "", "/demo");
    }
  }, []);

  const go = (b: Beat) => {
    setBeat(b);
    // Each chapter moves focus to its own primary action (autoFocus) or heading; start it at the top.
    stage.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };

  const accept = () => {
    if (!nodeP.current) {
      nodeP.current = startDemoNode().then((n) => {
        node.current = n;
        setNodeId(n.id);
        return n;
      });
    }
    go("ghost");
  };

  const runDraft = async () => {
    if (drafting) return;
    setDrafting(true);
    if (!nodeP.current) accept();
    const n = await withTimeout(nodeP.current!, 5000, null);
    const ghost = name.trim() || DEMO_GHOST_NAME;
    const memoryText = memory ? ft("memory_line", { memory, name: ghost }) : undefined;
    // Local only: the name and memory go to IndexedDB (and the chokepoint's registry), never to the network.
    await saveGhost(n?.id ?? "demo-local", { name: ghost, memory: memoryText ?? null }).catch(
      () => {},
    );
    const payload = buildDraftPayload({
      nodeId: n?.id ?? NO_NODE,
      lang: "en",
      vibe: "warm",
      howWeKnew: "college",
      gap: "1-3y",
      ghost: { name: ghost },
      memory: memoryText,
    });
    const sent = Boolean(n?.id);
    setDraft({ status: "loading", payload, sent });
    setSelected(0);
    go("drafts");
    setDrafting(false);
    let openers: DraftResponse["openers"] = cachedDemoOpeners();
    let cached = true;
    let notice: string | null = null;
    if (sent) {
      const r = await api.post<DraftResponse>("/api/draft", payload);
      if (r.ok && r.data.mode === "live") {
        openers = r.data.openers;
        cached = false;
      } else if (!r.ok && r.code === "privacy_block") {
        notice = r.message;
      }
    }
    setDraft({ status: "ready", payload, sent, openers, cached, notice });
  };

  const ghostName = name.trim() || DEMO_GHOST_NAME;
  const message = (() => {
    if (draft.status !== "ready") return restoreOpener(cachedDemoOpeners()[0].text, ghostName);
    const o = draft.openers[selected] ?? draft.openers[0];
    return o ? restoreOpener(o.text, ghostName) : "";
  })();

  const lift = () => {
    if (liftSent.current) return;
    liftSent.current = true;
    void liftDemoNode(node.current).catch(() => {});
  };
  const warmUp = () => {
    setDark(false);
    setLifted(true);
  };

  // The end: analytics once (no ids, no text), and focus on the chapter's heading.
  useEffect(() => {
    if (beat !== "haunt" || completed.current) return;
    completed.current = true;
    reportClientEvent("demo_complete");
    track("demo_complete");
    document.getElementById("demo-haunt-title")?.focus({ preventScroll: true });
  }, [beat]);

  const next = () => {
    switch (beat) {
      case "cold":
        return go("rules");
      case "rules":
        return accept();
      case "ghost":
        return void runDraft();
      case "drafts":
        if (draft.status === "idle") return void runDraft();
        return go("send");
      case "send":
        lift();
        warmUp();
        return go("game");
      case "game":
        return go("spread");
      case "spread":
        return go("haunt");
      case "haunt": {
        ctaRef.current?.scrollIntoView({ block: "center" });
        ctaRef.current?.focus({ preventScroll: true });
        return;
      }
    }
  };
  const back = () => {
    const i = BEATS.indexOf(beat);
    if (i > 0) go(BEATS[i - 1]!);
  };

  const n = BEATS.indexOf(beat) + 1;
  const temp = lifted ? 1 : TEMP[beat];
  const openRestart = () => {
    setMenuOpen(false);
    window.setTimeout(() => setRestartOpen(true), 0);
  };

  const menuKey = (
    <button
      type="button"
      aria-label={ft("more")}
      className="key key-ghost size-12 min-h-12 shrink-0 px-0"
    >
      <Icon name="more" className="size-6" />
    </button>
  );

  return (
    <World temp={temp} transitionMs={lifted ? 400 : 300}>
      <div className="[--demo-chrome:370px] lg:grid lg:h-dvh lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:overflow-hidden lg:[--demo-chrome:330px]">
        <h1 className="sr-only">Seven Days demo</h1>

        {/* ── left: the room, with the chapter playing in it ── */}
        <div className="relative overflow-x-clip lg:h-dvh lg:overflow-hidden">
          <Room warm={lifted} dark={dark} />
          <div
            ref={stage}
            className="relative flex min-h-dvh flex-col lg:h-dvh lg:min-h-0 lg:overflow-y-auto"
            data-demo-beat={beat}
            data-testid="demo-stage"
          >
            <header className="flex items-center justify-between gap-3 px-4 pt-3 lg:px-8 lg:pt-5">
              <div className="flex min-w-0 items-center gap-3">
                <Link
                  href="/"
                  className="hidden min-h-11 items-center font-spine text-base text-bone no-underline lg:inline-flex"
                >
                  SEVEN DAYS
                </Link>
                {/* the tape counter as chapter progress (phone) */}
                <p
                  data-testid="demo-progress"
                  className="flex min-w-0 items-baseline gap-2 lg:hidden"
                >
                  <span aria-hidden="true" className="font-clock text-lg text-bone">
                    {CHAPTER_AT[beat]}
                  </span>
                  <span className="truncate text-sm text-bone-dim" aria-live="polite">
                    {ft("chapter_of", { n })}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Screener seed="tape" />
                {laptop ? null : (
                  <MenuSheet
                    beat={beat}
                    open={menuOpen}
                    onOpenChange={setMenuOpen}
                    onRestart={openRestart}
                    trigger={menuKey}
                  />
                )}
              </div>
            </header>
            <p className="sr-only" aria-live="polite">
              {laptop ? `${ft("chapter_of", { n })}: ${ft(TITLE[beat])}` : ft(TITLE[beat])}
            </p>

            <div
              className={`flex flex-1 flex-col justify-center px-4 pt-4 lg:px-10 lg:pb-8 ${beat === "haunt" ? "pb-8" : "pb-28"}`}
            >
              {beat === "cold" ? <ColdOpen onDone={() => go("rules")} /> : null}
              {beat === "rules" ? <RulesBeat onAccept={accept} /> : null}
              {beat === "ghost" ? (
                <GhostBeat
                  name={name}
                  onName={setName}
                  memory={memory}
                  onMemory={setMemory}
                  onDraft={() => void runDraft()}
                  busy={drafting}
                />
              ) : null}
              {beat === "drafts" ? (
                <DraftsBeat
                  state={draft}
                  name={ghostName}
                  selected={selected}
                  onSelect={setSelected}
                  onUse={() => go("send")}
                  laptop={laptop}
                />
              ) : null}
              {beat === "send" ? (
                <SendBeat
                  message={message}
                  name={ghostName}
                  onSent={lift}
                  onDark={() => setDark(true)}
                  onWarm={warmUp}
                  onDone={() => go("game")}
                />
              ) : null}
              {beat === "game" ? <GameBeat onFinished={focusNext} /> : null}
              {beat === "spread" ? <SpreadBeat nodeId={nodeId} onFlown={focusNext} /> : null}
              {beat === "haunt" ? <HauntPeek /> : null}
            </div>
          </div>
        </div>

        {/* ── right: the sleeve (laptop), the end card, the transport ── */}
        <aside
          className={`relative flex flex-col gap-4 px-4 lg:h-dvh lg:overflow-y-auto lg:px-6 lg:py-6 ${beat === "haunt" ? "pb-28" : ""}`}
          aria-label={ft("sleeve_title")}
        >
          <Sleeve
            title={ft("sleeve_title")}
            titleId="demo-sleeve-title"
            as="section"
            className="hidden lg:flex lg:flex-1"
            credits={
              beat === "haunt" ? undefined : (
                <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="normal-case">{ft("sleeve_credits")}</span>
                  <button
                    type="button"
                    onClick={() => setRestartOpen(true)}
                    className="ink-link min-h-11 font-body text-sm normal-case tracking-normal text-ink"
                  >
                    {ft("start_over")}
                  </button>
                </span>
              )
            }
          >
            <SleevePanel heading={ft("chapters")} className="py-2">
              <ChapterList beat={beat} testId="demo-chapters" compact={beat === "haunt"} />
            </SleevePanel>
            {beat === "haunt" ? null : (
              <SleevePanel heading={ft("watch_for")}>
                <p className="text-base leading-6 text-ink">{ft(WATCH[beat])}</p>
              </SleevePanel>
            )}
            {/* the sleeve's "technical specifications" box: the privacy promise, so the kraft below the chapters
                carries something worth reading instead of standing empty */}
            {beat === "haunt" ? null : (
              <SleevePanel heading={ft("specs_title")}>
                <ul className="flex flex-col gap-1 text-sm leading-5 text-ink">
                  {(["spec_name", "spec_ai", "spec_count"] as const).map((k) => (
                    <li key={k} className="flex items-start gap-2">
                      <Icon name={k === "spec_name" ? "lock" : k === "spec_ai" ? "shield" : "check"} className="mt-0.5 size-4 shrink-0 text-ink-soft" />
                      {ft(k)}
                    </li>
                  ))}
                </ul>
              </SleevePanel>
            )}
          </Sleeve>

          {beat === "haunt" ? <EndCard ctaRef={ctaRef} /> : null}

          {/* The transport: Back and Next ▶▶| (the only Next). Phone: pinned to the thumb zone, Next bottom-right. */}
          <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_24px_-12px_rgb(0_0_0/0.9),inset_0_1px_0_rgb(237_230_214/0.06)] lg:static lg:z-auto lg:rounded-key lg:px-3 lg:py-3">
            <button
              type="button"
              onClick={back}
              disabled={beat === "cold"}
              className="key key-ghost min-h-12 px-4 text-sm"
            >
              <Icon name="tr-rew" className="size-5" />
              {ft("back")}
            </button>
            <span className="flex-1" />
            {laptop ? (
              <MenuSheet
                beat={beat}
                open={menuOpen}
                onOpenChange={setMenuOpen}
                onRestart={openRestart}
                trigger={menuKey}
              />
            ) : null}
            <button
              ref={nextRef}
              type="button"
              onClick={next}
              data-testid="demo-next"
              className="key key-lantern min-h-12 px-5"
            >
              {ft("next")}
              <Icon name="tr-next" className="size-5" />
            </button>
          </div>
        </aside>
      </div>
      <RestartSheet open={restartOpen} onOpenChange={setRestartOpen} />
    </World>
  );
}
