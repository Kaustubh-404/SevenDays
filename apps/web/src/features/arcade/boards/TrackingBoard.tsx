"use client";
// Tracking (§9.7, FR-G-TRACK-*; stretch, behind flag('tracking')): two dials over the room channel, nothing stored.
// Seat 0 holds horizontal hold, seat 1 vertical tracking; your dial's effect shows only on your partner's screen,
// so you talk (or tap ⬅ ✋ ➡). Seat 0's client is the timekeeper: it runs tracking.sessionReduce on its own clock
// and broadcasts `tape` / `locked` / `missed` / `done`. Dials broadcast at ≤ 12 Hz. Solo: Kavya steers towards
// your hints (bot), or two hands share one keyboard (A/D and ←/→). Practice mode has no timer.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createRng,
  deckItem,
  textFor,
  tracking,
  trackingBotHear,
  trackingBotInit,
  trackingBotStep,
  type Seat,
  type TrackingSession,
} from "@sd/games";
import { TV } from "@/components/objects";
import { NoiseCanvas } from "@/components/tape";
import { GhostButton, PrimaryButton, Switch } from "@/components/shared";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, isTyping, themName, type GameAdapter } from "../core";
import { langAttr } from "../lines";
import { ARCADE_STRINGS } from "../strings";
import { KeyHint, WaitingCard } from "./fx";
import { Icon } from "@/components/shared/Icon";

type Hint = "left" | "right" | "hold";
type Status = TrackingSession["status"];
type Shared = {
  tape: 1 | 2 | 3;
  status: Status;
  startedAt: number | null;
  questionId: string | null;
  locked: number;
};

const HZ = 20;
const DIAL_EVERY_MS = 84; // ≤ 12 Hz
const toWire = (v: number) => Math.max(-1, Math.min(1, (v - 50) / 50));
const fromWire = (w: number) => Math.max(0, Math.min(100, 50 + w * 50));
const hintToWire = (h: Hint) => (h === "hold" ? "stop" : h);
const hintFromWire = (x: unknown): Hint | null =>
  x === "left" ? "left" : x === "right" ? "right" : x === "stop" ? "hold" : null;

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="key key-ghost min-h-11 w-full justify-between gap-3 px-3 text-left normal-case tracking-normal"
    >
      {label}
      <Switch on={checked} />
    </button>
  );
}

function TestCard({ tape }: { tape: number }) {
  const bars = [
    "var(--bone)",
    "var(--flame-core)",
    "var(--ember)",
    "var(--crt-glow)",
    "var(--lantern)",
    "var(--wick)",
    "var(--surface-2)",
  ];
  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex flex-[3]">
        {bars.map((b, i) => (
          <span key={i} className="flex-1" style={{ background: b }} />
        ))}
      </div>
      <div className="flex flex-1 items-center justify-center bg-void">
        <span className="font-osd text-2xl leading-none text-bone">TAPE {tape}</span>
      </div>
    </div>
  );
}

export function TrackingBoard({ adapter }: { adapter: GameAdapter }) {
  const { lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const solo = adapter.source === "bot";
  const rt = adapter.realtime;
  const me: Seat = view.yourSeat;
  const timekeeper = solo || me === 0;
  const name = themName(view);
  const pub = view.public as { practice?: boolean; deck?: "in" | "us" | "mixed" };

  const [twoHands, setTwoHands] = useState(false);
  const [practice, setPractice] = useState(solo || pub.practice === true);
  const [myDial, setMyDial] = useState(50);
  const [partnerDial, setPartnerDial] = useState(50);
  const [shared, setShared] = useState<Shared>({
    tape: 1,
    status: "idle",
    startedAt: null,
    questionId: null,
    locked: 0,
  });
  const [heard, setHeard] = useState<{ hint: Hint; at: number } | null>(null);
  const [frameT, setFrameT] = useState(0);

  const dials = useRef({ mine: 50, partner: 50 });
  const session = useRef<TrackingSession | null>(null);
  const bot = useRef(trackingBotInit(50));
  const rng = useMemo(() => createRng(`${view.seed}|track-bot`), [view.seed]);
  const lastSent = useRef(0);
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const lastKavyaHint = useRef(0);

  const seed = view.seed;
  const deck = pub.deck ?? adapter.locale;
  const myAxis = me === 0 ? "h" : "v";

  const sendBroadcast = useCallback(
    (event: string, payload: Record<string, unknown>) => {
      if (!solo) rt?.broadcast(event, payload);
    },
    [solo, rt],
  );

  // apply a timekeeper effect locally and to the partner
  const applyEffects = useCallback(
    (s: TrackingSession, effects: ReturnType<typeof tracking.sessionReduce>["effects"]) => {
      for (const e of effects) {
        if (e.kind === "locked")
          sendBroadcast("locked", { tape: e.tape, questionId: e.questionId });
        if (e.kind === "missed") sendBroadcast("missed", { tape: e.tape });
        if (e.kind === "done") sendBroadcast("done", { locked: e.locked });
      }
      const qid = effects.find((e) => e.kind === "locked");
      setShared((cur) => ({
        tape: s.tape,
        status: s.status,
        startedAt: s.tapeStartedAt,
        questionId:
          qid && qid.kind === "locked"
            ? qid.questionId
            : s.status === "tracking"
              ? null
              : cur.questionId,
        locked: s.results.filter((x) => x === "locked").length,
      }));
    },
    [sendBroadcast, setShared],
  );

  const start = useCallback(() => {
    const s0 = tracking.createSession({ seed, deck, practice });
    const r = tracking.sessionReduce(s0, { type: "start", t: performance.now() });
    session.current = r.state;
    sendBroadcast("tape", { tape: r.state.tape });
    applyEffects(r.state, r.effects);
  }, [seed, deck, practice, sendBroadcast, applyEffects]);

  const nextTape = useCallback(() => {
    if (!timekeeper) {
      sendBroadcast("next", {});
      return;
    }
    const s = session.current;
    if (!s) return;
    const r = tracking.sessionReduce(s, { type: "next_tape", t: performance.now() });
    session.current = r.state;
    if (r.state.status === "tracking") sendBroadcast("tape", { tape: r.state.tape });
    applyEffects(r.state, r.effects);
  }, [timekeeper, sendBroadcast, applyEffects]);
  const nextTapeRef = useRef(nextTape);
  useEffect(() => {
    nextTapeRef.current = nextTape;
  }, [nextTape]);

  // incoming broadcasts (room mode)
  useEffect(() => {
    if (solo || !rt) return;
    return rt.onMessage((event, p) => {
      if (event === "dial" && p.seat !== me && typeof p.value === "number") {
        dials.current.partner = fromWire(p.value);
        setPartnerDial(dials.current.partner);
      } else if (event === "hint" && p.seat !== me) {
        const h = hintFromWire(p.icon);
        if (h) setHeard({ hint: h, at: performance.now() });
      } else if (!timekeeper && event === "tape" && typeof p.tape === "number") {
        setShared((c) => ({
          ...c,
          tape: p.tape as 1 | 2 | 3,
          status: "tracking",
          startedAt: performance.now(),
          questionId: null,
        }));
      } else if (!timekeeper && event === "locked") {
        setShared((c) => ({
          ...c,
          status: "locked",
          questionId: typeof p.questionId === "string" ? p.questionId : null,
          locked: c.locked + 1,
        }));
      } else if (!timekeeper && event === "missed") {
        setShared((c) => ({ ...c, status: "missed" }));
      } else if (!timekeeper && event === "done") {
        setShared((c) => ({
          ...c,
          status: "done",
          locked: typeof p.locked === "number" ? p.locked : c.locked,
        }));
      } else if (timekeeper && event === "next") {
        nextTapeRef.current();
      } else if (event === "practice" && typeof p.on === "boolean") {
        setPractice(p.on);
      }
    });
  }, [solo, rt, me, timekeeper]);

  // the 20 Hz loop: bot steering, timekeeper sampling, Kavya's hints, redraw
  useEffect(() => {
    const id = setInterval(() => {
      const now = performance.now();
      if (solo && !twoHands) {
        bot.current = trackingBotStep(bot.current, now, 1000 / HZ, rng);
        dials.current.partner = bot.current.value;
        setPartnerDial(bot.current.value);
      }
      const s = session.current;
      if (timekeeper && s && s.status === "tracking") {
        const h = me === 0 ? dials.current.mine : dials.current.partner;
        const v = me === 0 ? dials.current.partner : dials.current.mine;
        const r = tracking.sessionReduce(s, { type: "sample", t: now, h, v });
        session.current = r.state;
        if (r.effects.length > 0 || r.state.status !== s.status) applyEffects(r.state, r.effects);
        // Kavya reads your dial's effect on her screen and tells you which way to turn
        if (solo && !twoHands && s.tapeStartedAt !== null && now - lastKavyaHint.current > 1200) {
          lastKavyaHint.current = now;
          const target = tracking.targetAt(seed, s.tape, now - s.tapeStartedAt);
          const err = dials.current.mine - target.h;
          setHeard({ hint: err > 4 ? "left" : err < -4 ? "right" : "hold", at: now });
        }
      }
      setFrameT(now);
    }, 1000 / HZ);
    return () => clearInterval(id);
  }, [solo, twoHands, timekeeper, me, rng, seed, applyEffects]);

  const setDial = useCallback(
    (v: number) => {
      const x = Math.max(0, Math.min(100, v));
      dials.current.mine = x;
      setMyDial(x);
      if (solo) return;
      const flush = () => {
        lastSent.current = performance.now();
        seq.current += 1;
        rt?.broadcast("dial", { seat: me, value: toWire(dials.current.mine), seq: seq.current });
      };
      const since = performance.now() - lastSent.current;
      if (since >= DIAL_EVERY_MS) flush();
      else if (!sendTimer.current) {
        sendTimer.current = setTimeout(() => {
          sendTimer.current = null;
          flush();
        }, DIAL_EVERY_MS - since);
      }
    },
    [solo, rt, me],
  );
  const setPartner = useCallback((v: number) => {
    const x = Math.max(0, Math.min(100, v));
    dials.current.partner = x;
    setPartnerDial(x);
  }, []);

  const hint = useCallback(
    (h: Hint) => {
      if (solo && !twoHands) bot.current = trackingBotHear(bot.current, h, performance.now());
      sendBroadcast("hint", { seat: me, icon: hintToWire(h) });
    },
    [solo, twoHands, sendBroadcast, me],
  );

  // keyboard: ←/→ your dial, Q/W/E quick-chat; two-hands: A/D horizontal, ←/→ vertical (FR-G-TRACK-002)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.activeElement?.closest("[role=dialog]")) return;
      if (twoHands) {
        const k = tracking.twoHandsKey(e.key);
        if (!k) return;
        e.preventDefault();
        if (k.seat === 0) setDial(dials.current.mine + k.delta * 3);
        else setPartner(dials.current.partner + k.delta * 3);
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        setDial(dials.current.mine + (e.key === "ArrowLeft" ? -3 : 3));
      } else if (e.key === "q" || e.key === "Q") hint("left");
      else if (e.key === "w" || e.key === "W") hint("hold");
      else if (e.key === "e" || e.key === "E") hint("right");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [twoHands, setDial, setPartner, hint]);

  useEffect(
    () => () => {
      if (sendTimer.current) clearTimeout(sendTimer.current);
    },
    [],
  );

  // ---- what this screen shows (asymmetric: the partner's axis error; two hands: both) ----
  const tracking_ = shared.status === "tracking" && shared.startedAt !== null;
  const target = tracking_
    ? tracking.targetAt(seed, shared.tape, Math.max(0, frameT - (shared.startedAt ?? frameT)))
    : { h: 50, v: 50 };
  const hVal = me === 0 ? myDial : partnerDial;
  const vVal = me === 0 ? partnerDial : myDial;
  const errH = tracking_ && (twoHands || myAxis === "v") ? hVal - target.h : 0;
  const errV = tracking_ && (twoHands || myAxis === "h") ? vVal - target.v : 0;
  const clarity =
    shared.status === "locked" || shared.status === "done"
      ? 100
      : Math.max(0, Math.round(100 - (Math.abs(errH) + Math.abs(errV)) * 2.2));
  const timeLeft =
    tracking_ && !practice
      ? Math.max(
          0,
          Math.ceil((tracking.TAPE_TIME_LIMIT_MS - (frameT - (shared.startedAt ?? frameT))) / 1000),
        )
      : null;
  const question = shared.questionId ? deckItem(shared.questionId) : undefined;
  const showHeard = heard && frameT - heard.at < 1800 ? heard : null;
  const partnerReady = solo || (rt?.partnerOnline ?? false);
  const hintLabel = (h: Hint) =>
    h === "left" ? ft("hintLeft") : h === "right" ? ft("hintRight") : ft("hintHold");
  const hintIcon = (h: Hint) => (
    <Icon
      name={h === "left" ? "back" : h === "right" ? "tr-play" : "tr-pause"}
      className="size-6"
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-bone-dim">
        {ft("trackHelp")} {timekeeper && !solo ? ft("timekeeperNote") : null}
      </p>

      <TV ratio={4 / 3} className="mx-auto w-full max-w-[520px]">
        <div
          role="img"
          aria-label={ft("picture", { pct: clarity })}
          className="relative size-full overflow-hidden bg-cold-void"
        >
          {shared.status === "locked" || shared.status === "done" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-cold-surface p-5 text-center">
              <p className="font-osd text-lg uppercase leading-none text-osd">
                {shared.status === "done"
                  ? ft("doneTapes", { n: shared.locked })
                  : ft("lockedTitle")}
              </p>
              {question && shared.status === "locked" ? (
                <p className="text-2xl font-bold text-bone" {...langAttr(lang)} aria-live="polite">
                  {textFor(question, lang)}
                </p>
              ) : null}
            </div>
          ) : (
            <>
              <div
                className="absolute inset-0"
                style={{
                  transform: `translate(${errH * 1.6}px, ${errV * 1.8}px) skewX(${errH * 0.5}deg)`,
                  filter: `blur(${Math.min(6, (Math.abs(errH) + Math.abs(errV)) / 8)}px)`,
                }}
              >
                <TestCard tape={shared.tape} />
              </div>
              <NoiseCanvas opacity={Math.min(0.7, 0.08 + (100 - clarity) / 140)} />
            </>
          )}
          <div className="pointer-events-none absolute left-2 top-2 font-osd text-sm leading-none text-osd">
            {ft("tapeN", { n: shared.tape })}
            {timeLeft !== null ? (
              <span className="ml-3">{ft("secondsLeft", { s: timeLeft })}</span>
            ) : null}
          </div>
          {showHeard ? (
            <div aria-hidden="true" className="absolute inset-x-0 bottom-3 flex justify-center">
              <span className="rounded-[6px] bg-cold-void/80 px-4 py-1 text-osd">
                {hintIcon(showHeard.hint)}
              </span>
            </div>
          ) : null}
        </div>
      </TV>
      <p aria-live="polite" className="min-h-6 text-center text-base text-bone">
        {showHeard
          ? ft("saysHint", { handle: name, hint: hintLabel(showHeard.hint) })
          : shared.status === "missed"
            ? ft("missed")
            : ""}
      </p>

      {!partnerReady ? <WaitingCard text={ft("waitPartner", { handle: name })} /> : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="track-dial" className="text-sm font-semibold text-bone">
            {ft("yourDial", { axis: me === 0 ? ft("horizontal") : ft("vertical") })}
          </label>
          <input
            id="track-dial"
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(myDial)}
            onChange={(e) => setDial(Number(e.target.value))}
            className="h-11 w-full accent-[var(--lantern)]"
          />
        </div>
        {twoHands ? (
          <div className="flex flex-col gap-1">
            <label htmlFor="track-dial-2" className="text-sm font-semibold text-bone">
              {ft("yourDial", { axis: ft("vertical") })}
            </label>
            <input
              id="track-dial-2"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(partnerDial)}
              onChange={(e) => setPartner(Number(e.target.value))}
              className="h-11 w-full accent-[var(--bone)]"
            />
          </div>
        ) : (
          <div
            role="group"
            aria-label={ft("quickChat")}
            className="grid grid-cols-3 gap-2 self-end"
          >
            {(["left", "hold", "right"] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => hint(h)}
                aria-label={hintLabel(h)}
                className="key key-ghost min-h-11 px-0"
              >
                <span aria-hidden="true">{hintIcon(h)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <KeyHint>{twoHands ? ft("trackKeysTwo") : ft("trackKeysSolo")}</KeyHint>

      <div className="flex flex-col gap-3">
        {shared.status === "idle" && timekeeper ? (
          <div className="flex flex-col gap-3">
            <Toggle
              label={ft("practice")}
              checked={practice}
              onChange={(on) => {
                setPractice(on);
                sendBroadcast("practice", { on });
              }}
            />
            {solo ? (
              <Toggle label={ft("twoHands")} checked={twoHands} onChange={setTwoHands} />
            ) : null}
            <PrimaryButton block disabled={!partnerReady} onClick={start}>
              {ft("startTape", { n: 1 })}
            </PrimaryButton>
          </div>
        ) : null}
        {shared.status === "locked" || shared.status === "missed" ? (
          <PrimaryButton block onClick={nextTape}>
            {shared.tape >= tracking.TAPES ? ft("finish") : ft("nextTape")}
          </PrimaryButton>
        ) : null}
        {shared.status === "done" && timekeeper ? (
          <GhostButton
            block
            onClick={() => {
              session.current = null;
              setShared({ tape: 1, status: "idle", startedAt: null, questionId: null, locked: 0 });
            }}
          >
            {ft("playAgain")}
          </GhostButton>
        ) : null}
        {!timekeeper && shared.status === "idle" ? (
          <p className={cx("text-sm text-bone-dim")}>{ft("timekeeperNote")}</p>
        ) : null}
      </div>
    </div>
  );
}
