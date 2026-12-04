"use client";
// /curse — the active curse flow (§17.2.4, §10.5.2–10.5.3, §6, FR-CURSE-009…022, FR-TAPE-008…011). One route; the
// step comes from GET /api/me (node state, passes, ghost links) plus local UI state. Back is allowed until "I sent
// it".
// The world (brief §1, §6; lib/world.ts): each step sets its own --temp through a nested <World> (twilight 0.15 → 0.5,
// warm from the lift's 900 ms on). The static is "curse left": staticLevel(step, typed ghost-name characters) sets the
// noise opacity and --curse-left (the OSD's SCAN axis), so it thins with every step and 3% per character typed in the
// ghost's name (only the count is used, never the name). No tracking band here: nothing glitches while you type.
import { useCallback, useEffect, useMemo, useState } from "react";
import { countdownParts } from "@sd/chain-core";
import { getGhost, getLabels, type GhostRecord } from "@/lib/ghosts";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { NoiseCanvas, OsdBar, RewindTransition } from "@/components/tape";
import { World } from "@/components/shell/World";
import { CalmToggle, Sheet } from "@/components/shared";
import { LanguageSwitch } from "@/components/shared/LanguageSwitch";
import { Icon } from "@/components/shared/Icon";
import { useCalm } from "@/lib/use-prefs";
import { curseLeft, staticLevel, worldFor, type CurseStep } from "@/lib/world";
import { DraftStep } from "./DraftStep";
import { BrokenScreen, ForgivenScreen, NoTapeScreen } from "./EndScreens";
import { GhostStep } from "./GhostStep";
import { LiftedStep } from "./LiftedStep";
import { PassStep } from "./PassStep";
import { SendStep } from "./SendStep";
import { VcrStep } from "./VcrStep";
import { SESSION_KEYS, markFlow, useStoredString } from "./local";
import { defaultView, isActive, nextStep, type DraftState, type FlowCtx, type View } from "./flow";
import { CURSE_STRINGS } from "./strings";
import { useServerNow } from "./ui";

const EMPTY = new Map<string, string>();
const STEPS: readonly View[] = ["pass", "ghost", "draft", "send"];

type Local = { nodeId: string; ghost: GhostRecord | null; labels: Map<string, string> };

/** The ghost and pass labels for a node, from IndexedDB only. Private mode without IndexedDB: nothing remembered. */
async function fetchLocal(nodeId: string): Promise<Local> {
  try {
    const [ghost, labels] = await Promise.all([getGhost(nodeId), getLabels()]);
    return { nodeId, ghost, labels };
  } catch {
    return { nodeId, ghost: null, labels: new Map() };
  }
}

export function CurseFlow() {
  const { t, lang } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const { me, loading } = useMe();
  const node = me?.activeNode ?? me?.latestNode ?? null;
  const nodeId = node?.id ?? null;
  const flowId = useStoredString("session", SESSION_KEYS.flow);
  const [local, setLocal] = useState<Local | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [rewindKey, setRewindKey] = useState(0);
  const [draft, setDraft] = useState<DraftState>(() => ({
    lang,
    vibe: "warm",
    how: "college",
    gap: "1-3y",
    openers: null,
    mode: null,
    note: null,
    remaining: null,
  }));
  const [message, setMessage] = useState("");
  const [candleOn, setCandleOn] = useState(false);
  const [typed, setTyped] = useState(0);
  const [liftWarm, setLiftWarm] = useState(false);
  const [calm] = useCalm();
  // A different tape (a fresh root, a rewind elsewhere): start from its derived step again.
  const [viewNode, setViewNode] = useState(nodeId);
  if (viewNode !== nodeId) {
    setViewNode(nodeId);
    setView(null);
    setMessage("");
    setCandleOn(false);
    setLiftWarm(false);
  }

  const loadLocal = useCallback(async (id: string) => {
    setLocal(await fetchLocal(id));
  }, []);

  useEffect(() => {
    if (!nodeId) return;
    let alive = true;
    void fetchLocal(nodeId).then((l) => {
      if (alive) setLocal(l);
    });
    return () => {
      alive = false;
    };
  }, [nodeId]);

  const localReady = !node || local?.nodeId === node.id;
  const ghost = node && local?.nodeId === node.id ? local.ghost : null;
  const labels = local?.labels ?? EMPTY;
  const inFlow = flowId !== null && flowId === nodeId;

  let current: View = view ?? defaultView(node, Boolean(ghost), inFlow);
  if (!node) current = "none";
  else if (node.state === "lapsed") current = "forgiven";
  else if (node.state === "broken") current = "broken";
  else if (node.state === "lifted" && current !== "lifted") current = "vcr";
  else if (
    isActive(node) &&
    (current === "lifted" || current === "forgiven" || current === "broken" || current === "none")
  ) {
    current = nextStep(node, Boolean(ghost));
  }
  if (node && (current === "draft" || current === "send") && !ghost) current = "ghost";
  if (current === "send" && !message) current = "draft";

  const go = useCallback(
    (v: View) => {
      setView(v);
      if (nodeId && STEPS.includes(v)) markFlow(nodeId);
      window.scrollTo({ top: 0 });
    },
    [nodeId],
  );
  const onLifted = useCallback(() => {
    setView("lifted");
    window.scrollTo({ top: 0 });
  }, []);

  const ready = !loading && localReady;

  // Move focus to the new screen's title so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(
      () => document.getElementById("step-title")?.focus({ preventScroll: true }),
      50,
    );
    return () => window.clearTimeout(id);
  }, [current, ready]);

  const ctx = useMemo<FlowCtx | null>(
    () =>
      me && node
        ? {
            me,
            node,
            ghost,
            labels,
            go,
            refresh: refreshMe,
            reloadLocal: () => loadLocal(node.id),
          }
        : null,
    [me, node, ghost, labels, go, loadLocal],
  );

  const step: CurseStep =
    current === "pass" || current === "ghost" || current === "draft" || current === "send"
      ? current
      : current === "lifted"
        ? liftWarm
          ? "lift"
          : "send"
        : current === "vcr" && node?.state === "lifted"
          ? "passes"
          : "status";
  const { temp } = worldFor("/curse", step);
  // Typed characters only thin the static from the ghost step on (staticLevel ignores them before).
  const level = ready ? staticLevel(step, typed, calm) : staticLevel("status", 0, calm);

  let content: React.ReactNode;
  if (!ready) {
    content = (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[60dvh] items-center justify-center"
      >
        <p className="font-osd text-osd uppercase text-osd chroma">{t("CP-HOME-loading")}</p>
      </div>
    );
  } else if (!ctx) {
    content = <NoTapeScreen rootAvailableAt={me?.rootAvailableAt ?? null} />;
  } else {
    switch (current) {
      case "pass":
        content = <PassStep ctx={ctx} />;
        break;
      case "ghost":
        content = (
          <GhostStep
            ctx={ctx}
            onTyped={setTyped}
            {...(ctx.node.passesUsed >= 1 ? { onBack: () => go("pass") } : {})}
          />
        );
        break;
      case "draft":
        content = (
          <DraftStep
            ctx={ctx}
            draft={draft}
            setDraft={setDraft}
            candleOn={candleOn}
            onBack={() => go("ghost")}
            onPick={(text) => {
              setMessage(text);
              go("send");
            }}
          />
        );
        break;
      case "send":
        content = (
          <SendStep
            ctx={ctx}
            message={message}
            setMessage={setMessage}
            candleOn={candleOn}
            setCandleOn={setCandleOn}
            onLifted={onLifted}
            onBack={() => go("draft")}
          />
        );
        break;
      case "lifted":
        content = (
          <LiftedStep ctx={ctx} onWarm={() => setLiftWarm(true)} onDone={() => go("vcr")} />
        );
        break;
      case "forgiven":
        content = (
          <ForgivenScreen
            ctx={ctx}
            onRewound={() => {
              setRewindKey((k) => k + 1);
              setView(null);
            }}
          />
        );
        break;
      case "broken":
        content = <BrokenScreen ctx={ctx} />;
        break;
      default:
        content = <VcrStep ctx={ctx} />;
    }
  }

  return (
    <World temp={temp} transitionMs={current === "lifted" ? 400 : 300}>
      <div
        className="relative isolate min-h-dvh"
        style={{ ["--curse-left" as string]: curseLeft(level) }}
      >
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
          <div
            className="absolute inset-0 transition-opacity duration-500 ease-out calm:transition-none"
            style={{ opacity: level }}
            data-fx="static"
          >
            <NoiseCanvas fps={12} opacity={0.14} paused={level === 0} />
          </div>
        </div>

        {ctx && ready ? (
          <TopBar ctx={ctx} current={current} onVcr={() => go("vcr")} vcrLabel={ft("vcr_open")} />
        ) : null}

        <div className="mx-auto w-full max-w-md px-gutter pb-16 pt-4 md:max-w-xl">
          <RewindTransition transitionKey={rewindKey}>{content}</RewindTransition>
        </div>
      </div>
    </World>
  );
}

/**
 * The VCR strip: the OSD and tape counter, the countdown while active in DSEG7 (FR-TAPE-008: never red, never a skull),
 * a way to the VCR, and the Calm / language settings (brief §7: reachable on /curse).
 */
function TopBar({
  ctx,
  current,
  onVcr,
  vcrLabel,
}: {
  ctx: FlowCtx;
  current: View;
  onVcr: () => void;
  vcrLabel: string;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const now = useServerNow(30_000);
  const [open, setOpen] = useState(false);
  const { node } = ctx;
  const active = isActive(node);
  const { days, hours } = countdownParts(Math.max(0, Date.parse(node.deadlineAt) - now));
  return (
    <div className="sticky top-0 z-20 bg-cold-surface shadow-[0_8px_16px_-12px_rgb(0_0_0/0.9)]">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-2 px-gutter py-1.5 md:max-w-xl">
        <OsdBar
          state={node.state === "lifted" ? "stop" : active ? "play" : "pause"}
          stopLabel={node.state === "lifted" ? "LIFTED" : ""}
          counter={node.depth + 1}
          hideCounter
        />
        <div className="flex items-center gap-1">
          {active && now > 0 && current !== "vcr" ? (
            <span
              className="font-clock whitespace-nowrap px-1 text-base text-lantern"
              aria-label={t("CP-CURSE-18", { d: days, h: hours })}
            >
              {days}D {String(hours).padStart(2, "0")}H
            </span>
          ) : null}
          {current !== "vcr" && current !== "lifted" && active ? (
            <button
              type="button"
              onClick={onVcr}
              className="key key-ghost min-h-11 whitespace-nowrap px-3 text-sm"
            >
              {vcrLabel}
            </button>
          ) : null}
          <Sheet
            open={open}
            onOpenChange={setOpen}
            title={ft("tape_settings")}
            trigger={
              <button
                type="button"
                aria-label={ft("tape_settings")}
                className="tap inline-flex items-center justify-center rounded-key text-bone-dim hover-fine:text-bone"
              >
                <Icon name="more" size={22} />
              </button>
            }
          >
            <div className="flex flex-col gap-4">
              <CalmToggle label={ft("calm_label")} description={ft("calm_hint")} />
              <LanguageSwitch />
            </div>
          </Sheet>
        </div>
      </div>
    </div>
  );
}
