"use client";
// /r/[token] — the ghost landing (§17.2.5, §10.5.4, FR-GHOST-002…009; ui-brief §5 H3, §6 /r). Warm only: one candle in
// a small pool of light, no static, no VHS blue, no curse words, no sender text, no sender identity beyond a first
// name the sender put in `#f=`, and no request for the ghost's data. The GET changed nothing; every response is a POST
// after a human tap (silent anonymous sign-in).
//
// H3: before the tap the candle is unlit (cold wick) in an 8% pool with a 4 s breathing glow. "Light the candle" fires
// the match sound and haptic inside the tap, then the flame grows and the pool widens to 35% vw (150–900 ms) and the
// three choices fade in with an 80 ms stagger (900–2000 ms). "It made my day" flares the flame with six sparks. Calm:
// the lit state fades in over 200 ms. The timings live in lib/fx/timelines/h3.ts.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GhostLinkVerifyResponse, GhostResponse } from "@sd/contracts";
import { Candle } from "@/components/objects/Candle";
import { CalmToggle, PrimaryButton, Sheet } from "@/components/shared";
import { Icon } from "@/components/shared/Icon";
import { api, newId, type ApiErr } from "@/lib/api";
import { addLocalNodeId } from "@/lib/ghosts";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { readFragment } from "@/lib/share";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/fx/haptics";
import { isCalm } from "@/lib/fx/timeline";
import { useTimeline } from "@/lib/fx/useTimeline";
import {
  H3,
  H3_BREATHE_MS,
  H3_HEART,
  H3_HEART_SCALE,
  H3_POOL_VW,
  H3_SPARKS,
  H3_STAGGER_MS,
  withoutGestureCues,
} from "@/lib/fx/timelines/h3";
import { AgeCheckbox, StatusLine, useErrorText } from "@/features/curse/ui";
import { markFlow, rememberAgeOk, useClientValue, useDeviceAgeOk } from "@/features/curse/local";
import { GHOST_STRINGS } from "./strings";

type Props = { token: string; state: "live" | "expired" | "unknown"; priorResponse: string | null };
type Phase = "intro" | "choices" | "join" | "joined" | "not_now" | "unwanted" | "expired" | "own";
type Choice = Exclude<GhostResponse, "none">;

const asResponse = (s: string | null): GhostResponse | null =>
  s === "none" || s === "heart" || s === "joined" || s === "not_now" ? s : null;
const hasJoinHash = () => /(^#|&)join(&|$)/.test(window.location.hash);

// The tap's own cues (match sound + haptic 15) are fired synchronously in the handler; the rest plays from the table.
const H3_PLAY = withoutGestureCues(H3);
const HEART_PLAY = withoutGestureCues(H3_HEART);

/** Candle stage size (px): the xl Candle is 180 tall; its wick sits at 45% of that unlit and at the top when lit. */
const CANDLE_H = 180;
const wickY = (lit: boolean) => CANDLE_H * (lit ? 1 : 0.45);
const EASE_OUT = "cubic-bezier(0.23,1,0.32,1)";

export function GhostLanding({ token, state, priorResponse }: Props) {
  const router = useRouter();
  const { t } = useT();
  const gt = useFeatureT(GHOST_STRINGS);
  const errorText = useErrorText();
  const { me } = useMe();
  const fromName = useClientValue(() => readFragment("f"), null, ["hashchange"]);
  const wantsJoin = useClientValue(hasJoinHash, false, ["hashchange"]);
  const deviceAge = useDeviceAgeOk();
  const prior = asResponse(priorResponse);
  const [response, setResponse] = useState<GhostResponse | null>(prior);
  const [phase, setPhase] = useState<Phase>(() =>
    state !== "live" ? "expired" : prior && prior !== "none" ? "choices" : "intro",
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [age, setAge] = useState<boolean | null>(null);
  const ageChecked = age ?? deviceAge;
  const [ageError, setAgeError] = useState<string | null>(null);
  const [startCurse, setStartCurse] = useState(false);
  const [joined, setJoined] = useState<{
    bond: "active" | "pending" | null;
    nodeId: string | null;
  } | null>(null);
  const intents = useRef<Record<string, string>>({});
  const ageRef = useRef<HTMLInputElement>(null);

  // H3 state. `lit` grows the flame and the pool; `choicesDue` is the 900 ms beat; `shown` fades the choices in.
  // A reload after answering starts lit, with the choices already there.
  const startsLit = phase === "choices" || phase === "not_now";
  const [lit, setLit] = useState(startsLit);
  const [lighting, setLighting] = useState(false);
  const [calmFade, setCalmFade] = useState(false);
  const [choicesDue, setChoicesDue] = useState(startsLit);
  const [shown, setShown] = useState(startsLit);
  const flare = useRef<HTMLSpanElement>(null);
  const flameWrap = useRef<HTMLSpanElement>(null);
  const breath = useRef<HTMLSpanElement>(null);
  const sparks = useRef<HTMLSpanElement>(null);

  const h3 = useTimeline(H3_PLAY, {
    match: () => {
      flare.current?.animate(
        [
          { opacity: 0, transform: "scale(0.6)" },
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0, transform: "scale(1.2)" },
        ],
        {
          duration: 150,
          easing: "ease-out",
        },
      );
    },
    flame: () => setLit(true),
    choices: () => setChoicesDue(true),
    lit: () => {
      setCalmFade(true);
      setLit(true);
      setChoicesDue(true);
    },
  });
  const heart = useTimeline(HEART_PLAY, {
    flare: () => {
      flameWrap.current?.animate(
        H3_HEART_SCALE.map((s) => ({ transform: `scale(${s})` })),
        { duration: 300, easing: "ease-out" },
      );
      const dots = sparks.current?.children;
      if (!dots) return;
      Array.from(dots).forEach((d, i) => {
        const angle = (-150 + (i * 120) / (H3_SPARKS - 1)) * (Math.PI / 180);
        const dx = Math.cos(angle) * 36;
        const dy = Math.sin(angle) * 36 - 12;
        (d as HTMLElement).animate(
          [
            { opacity: 1, transform: "translate(0, 0) scale(1)" },
            { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.5)` },
          ],
          { duration: 300, easing: EASE_OUT, fill: "both" },
        );
      });
    },
  });

  // The 4 s breathing glow on the cold wick (before the tap only; Calm and lit candles hold still).
  const breathing =
    !lit && (phase === "intro" || phase === "expired" || phase === "unwanted" || phase === "own");
  useEffect(() => {
    const el = breath.current;
    if (!el || !breathing || phase !== "intro" || typeof el.animate !== "function" || isCalm())
      return;
    const a = el.animate([{ opacity: 0.35 }, { opacity: 0.85 }, { opacity: 0.35 }], {
      duration: H3_BREATHE_MS,
      iterations: Infinity,
      easing: "ease-in-out",
    });
    return () => a.cancel();
  }, [breathing, phase]);

  // Fade the choices in once both the 900 ms beat has passed and the server has answered.
  useEffect(() => {
    if (!choicesDue || phase !== "choices" || shown) return;
    const id = window.requestAnimationFrame(() => setShown(true));
    return () => window.cancelAnimationFrame(id);
  }, [choicesDue, phase, shown]);

  // Back from /haunt/claim with #join: finish joining here (FR-GHOST-005).
  const current: Phase =
    phase === "expired" || phase === "joined" || phase === "unwanted" || phase === "own"
      ? phase
      : wantsJoin
        ? "join"
        : phase;

  function fail(r: ApiErr) {
    if (r.code === "link_expired" || r.code === "not_found") {
      setLit(false);
      return setPhase("expired");
    }
    if (r.code === "self_claim") return setPhase("own");
    setLighting(false);
    setLit(false);
    setError(errorText(r));
  }

  async function verify(
    kind: GhostResponse,
    extra: { ageOk?: boolean; startCurse?: boolean } = {},
  ) {
    intents.current[kind] ??= newId();
    setBusy(kind);
    setError(null);
    const r = await api.post<GhostLinkVerifyResponse>("/api/ghost-link/verify", {
      token,
      response: kind,
      ...extra,
      clientEventId: intents.current[kind],
    });
    setBusy(null);
    if (r.ok || r.code !== "network") delete intents.current[kind];
    return r;
  }

  async function light() {
    // H3 0 ms, inside the tap: unlock audio, the match strike, haptic 15. Then the table plays the rest.
    void sound.unlock();
    sound.play("matchStrike");
    haptic(15);
    setLighting(true);
    void h3.play();
    // FR-GHOST-003: the first human tap sets verified_at (L1).
    const r = await verify("none");
    if (!r.ok) {
      h3.stop();
      return fail(r);
    }
    sound.play("candleRelight");
    setResponse(r.data.response);
    setPhase("choices");
    void refreshMe();
  }

  async function choose(kind: Choice) {
    void sound.unlock();
    if (kind === "joined") {
      const m = me ?? (await refreshMe());
      if (!m?.profile) {
        // The Haunt comes first (403 handle_required otherwise); we come back here with #join.
        router.push(`/haunt/claim?next=/r/${token}%23join`);
        return;
      }
      setPhase("join");
      return;
    }
    if (kind === "heart") {
      haptic([10, 40, 10]);
      void heart.play();
    }
    const r = await verify(kind);
    if (!r.ok) return fail(r);
    setResponse(r.data.response);
    if (kind === "heart") sound.play("replyGlow");
    if (kind === "not_now") setPhase("not_now");
  }

  async function join() {
    if (!ageChecked) {
      setAgeError(t("CP-SAFE-age_required"));
      ageRef.current?.focus();
      return;
    }
    setAgeError(null);
    const r = await verify("joined", { ageOk: true, startCurse });
    if (!r.ok) {
      if (r.code === "handle_required") {
        router.push(`/haunt/claim?next=/r/${token}%23join`);
        return;
      }
      if (r.code === "age_required") {
        setAgeError(t("CP-SAFE-age_required"));
        return;
      }
      return fail(r);
    }
    rememberAgeOk();
    if (r.data.node) {
      await addLocalNodeId(r.data.node.id);
      markFlow(r.data.node.id);
    }
    setResponse("joined");
    setJoined({ bond: r.data.bondStatus, nodeId: r.data.node?.id ?? null });
    setPhase("joined");
    setLit(true);
    sound.play("candleRelight");
    // Drop #join so a reload doesn't reopen the form.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    void refreshMe();
  }

  async function unwanted() {
    setBusy("report");
    setError(null);
    const r = await api.post<{ ok: true }>("/api/ghost-link/report", { token });
    setBusy(null);
    if (!r.ok && r.code !== "not_found") return setError(errorText(r));
    setPhase("unwanted");
  }

  const done = (c: Choice) => response === c || (c === "heart" && response === "joined");
  const showLit = lit || current === "join" || current === "joined";
  // Calm: the lit state fades in over 200 ms. Full: the flame and the pool grow over 750 ms (150–900 ms).
  const growMs = calmFade ? 200 : 750;
  const poolScale = (showLit ? H3_POOL_VW.lit : H3_POOL_VW.unlit) / H3_POOL_VW.lit;

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
      {/* Calm is reachable here too (brief §7): a quiet ⋯ in the corner opens a small sheet. */}
      <div className="absolute right-2 top-2 z-10">
        <Sheet
          title={gt("settings")}
          trigger={
            <button
              type="button"
              aria-label={gt("settings")}
              className="key key-ghost size-11 min-h-11 px-0 text-bone-dim"
            >
              <Icon name="more" className="size-5" />
            </button>
          }
        >
          <CalmToggle label={gt("calm_title")} description={gt("calm_body")} />
        </Sheet>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-6 px-gutter pb-8 pt-12 text-center">
        {/* the candle stage: pool, grain, wick glow, match flare, sparks, the Candle */}
        <div className="relative flex h-[220px] w-full items-end justify-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 rounded-full"
            style={{
              width: `max(${H3_POOL_VW.lit}vw, 340px)`,
              aspectRatio: "1",
              bottom: wickY(showLit) - 170,
              marginLeft: `calc(max(${H3_POOL_VW.lit}vw, 340px) / -2)`,
              transform: `scale(${poolScale})`,
              transformOrigin: "50% 50%",
              opacity: showLit ? 1 : 0.55,
              transition: `transform ${growMs}ms ${EASE_OUT}, opacity ${growMs}ms ${EASE_OUT}`,
              background:
                "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 22%, transparent), color-mix(in oklab, var(--lantern) 9%, transparent) 55%, transparent)",
            }}
          >
            {/* paper grain shows as the light grows (texture only inside the light) */}
            <span
              className="absolute inset-0 rounded-full"
              style={{
                backgroundImage: "url(/paper/paper-label.webp)",
                backgroundSize: "var(--paper-tile) var(--paper-tile)",
                opacity: showLit ? 0.09 : 0,
                mixBlendMode: "overlay",
                maskImage: "radial-gradient(closest-side, black, transparent)",
                WebkitMaskImage: "radial-gradient(closest-side, black, transparent)",
                transition: `opacity ${growMs}ms ${EASE_OUT}`,
              }}
            />
          </span>

          <span
            role="img"
            aria-label={showLit ? gt("candle_lit_label") : gt("lantern_label")}
            data-testid="ghost-candle"
            data-lit={showLit ? "true" : "false"}
            className="relative inline-flex"
          >
            <span
              ref={flameWrap}
              className="inline-flex origin-bottom"
              style={{
                opacity: calmFade && !showLit ? 0 : 1,
                transition: calmFade ? "opacity 200ms ease-out" : undefined,
              }}
            >
              <Candle
                flame={showLit ? 100 : 0}
                band={showLit ? "lit" : "ghosting"}
                size="xl"
                decorative
              />
            </span>
            {/* effects anchored at the wick */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 bottom-0"
              style={{
                transform: `translateY(${-wickY(showLit)}px)`,
                transition: `transform ${growMs}ms ${EASE_OUT}`,
              }}
            >
              <span
                ref={breath}
                className="absolute -left-6 -top-6 size-12 rounded-full"
                style={{
                  opacity: breathing ? 0.6 : 0,
                  background:
                    "radial-gradient(closest-side, color-mix(in oklab, var(--lantern) 55%, transparent), transparent)",
                }}
              />
              <span
                ref={flare}
                className="absolute -left-10 -top-10 size-20 rounded-full opacity-0"
                style={{
                  background:
                    "radial-gradient(closest-side, color-mix(in oklab, var(--flame-core) 70%, transparent), transparent)",
                }}
              />
              <span ref={sparks} className="absolute left-0 top-0">
                {Array.from({ length: H3_SPARKS }, (_, i) => (
                  <span
                    key={i}
                    className="absolute -left-[3px] -top-[3px] size-1.5 rounded-full bg-flame-core opacity-0"
                  />
                ))}
              </span>
            </span>
          </span>
        </div>

        {current === "expired" ? (
          <>
            <h1 className="text-[28px] leading-[34px] text-bone">{t("CP-GHOST-05")}</h1>
            <p className="measure text-base text-bone-dim">{t("CP-GHOST-burned_down")}</p>
          </>
        ) : current === "own" ? (
          <>
            <h1 className="text-[28px] leading-[34px] text-bone">{t("CP-GHOST-02")}</h1>
            <p role="status" className="measure text-base text-bone-dim">
              {gt("own_link")}
            </p>
          </>
        ) : current === "unwanted" ? (
          <>
            <h1 className="text-[28px] leading-[34px] text-bone">{t("CP-GHOST-unwanted_done")}</h1>
            <p className="measure text-base text-bone-dim">{gt("unwanted_body")}</p>
            <Link href="/about#safety" className="ink-link text-base text-bone">
              {gt("safety_link")}
            </Link>
          </>
        ) : current === "not_now" ? (
          <>
            <h1 className="text-[28px] leading-[34px] text-bone">{gt("not_now_title")}</h1>
            <p className="measure text-base text-bone-dim">{gt("not_now_body")}</p>
          </>
        ) : (
          <>
            <h1 className="text-[28px] leading-[34px] text-bone">{t("CP-GHOST-02")}</h1>
            <p className="measure text-lg text-bone">{t("CP-GHOST-03")}</p>
            {fromName ? (
              <p className="font-hand text-hand text-lantern">
                {t("CP-GHOST-from", { name: fromName })}
              </p>
            ) : null}
          </>
        )}

        {current === "intro" && !lighting ? (
          <PrimaryButton
            block
            busy={busy === "none"}
            onClick={() => void light()}
            data-testid="light-candle"
          >
            {t("CP-GHOST-06")}
          </PrimaryButton>
        ) : null}

        {current === "choices" ? (
          <div className="flex w-full flex-col gap-3">
            <Fade i={0} shown={shown} calm={calmFade}>
              <p className="text-sm text-bone-dim">{gt("lit_line")}</p>
            </Fade>
            <Fade i={0} shown={shown} calm={calmFade}>
              <ChoiceButton
                done={done("heart")}
                busy={busy === "heart"}
                onClick={() => void choose("heart")}
                testId="ghost-heart"
                thanks={t("CP-GHOST-thanks")}
              >
                {t("CP-GHOST-heart")}
              </ChoiceButton>
            </Fade>
            {response === "heart" ? (
              <p role="status" className="text-sm text-phosphor">
                {gt("heart_done")}
              </p>
            ) : null}
            <Fade i={1} shown={shown} calm={calmFade}>
              <ChoiceButton
                done={done("joined")}
                busy={false}
                onClick={() => void choose("joined")}
                testId="ghost-join"
                thanks={t("CP-GHOST-thanks")}
              >
                {t("CP-GHOST-join")}
              </ChoiceButton>
            </Fade>
            {response === "none" || response === "not_now" || response === null ? (
              <Fade i={2} shown={shown} calm={calmFade}>
                <ChoiceButton
                  done={done("not_now")}
                  busy={busy === "not_now"}
                  onClick={() => void choose("not_now")}
                  testId="ghost-not-now"
                  thanks={t("CP-GHOST-thanks")}
                >
                  {t("CP-GHOST-not_now")}
                </ChoiceButton>
              </Fade>
            ) : null}
          </div>
        ) : null}

        {current === "join" ? (
          <section aria-labelledby="join-title" className="flex w-full flex-col gap-4 text-left">
            <h2 id="join-title" className="text-xl text-bone">
              {gt("join_title")}
            </h2>
            <p className="text-base text-bone-dim">{gt("join_body")}</p>
            <AgeCheckbox
              checked={ageChecked}
              onChange={(v) => {
                setAge(v);
                if (v) setAgeError(null);
              }}
              error={ageError}
              inputRef={ageRef}
            />
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-bone">
              <input
                type="checkbox"
                checked={startCurse}
                onChange={(e) => setStartCurse(e.target.checked)}
              />
              <span>{gt("join_start_tape")}</span>
            </label>
            <PrimaryButton
              block
              busy={busy === "joined"}
              onClick={() => void join()}
              data-testid="ghost-join-confirm"
            >
              {gt("join_cta")}
            </PrimaryButton>
          </section>
        ) : null}

        {current === "joined" ? (
          <div className="flex w-full flex-col gap-3">
            <p role="status" className="text-lg text-bone">
              {joined?.bond === "pending" ? gt("join_pending") : gt("join_done")}
            </p>
            {joined?.nodeId ? (
              <Link href="/curse" className="key key-lantern w-full no-underline">
                {gt("join_open_tape")}
              </Link>
            ) : null}
            <Link
              href="/haunt"
              className="paper on-paper inline-flex min-h-12 w-full items-center justify-center px-5 text-base font-semibold text-ink no-underline"
            >
              {gt("join_open_haunt")}
            </Link>
          </div>
        ) : null}

        <StatusLine tone="warn">{error}</StatusLine>

        <div className="mt-auto flex flex-col items-center gap-3 pt-6">
          {current === "intro" || current === "choices" || current === "not_now" ? (
            <button
              type="button"
              onClick={() => void unwanted()}
              disabled={busy === "report"}
              className="ink-link px-3 text-sm text-bone-dim hover-fine:text-bone"
              data-testid="ghost-unwanted"
            >
              {t("CP-GHOST-07")}
            </button>
          ) : null}
          <p className="measure text-xs text-bone-dim">{t("CP-GHOST-04")}</p>
        </div>
      </div>
    </div>
  );
}

/** One choice fading in: 80 ms apart (H3 900–2000 ms); Calm = one 200 ms fade, no stagger. */
function Fade({
  i,
  shown,
  calm,
  children,
}: {
  i: number;
  shown: boolean;
  calm: boolean;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        opacity: shown ? 1 : 0,
        transition: calm
          ? "opacity 200ms ease-out"
          : `opacity 400ms ${EASE_OUT} ${i * H3_STAGGER_MS}ms`,
      }}
    >
      {children}
    </div>
  );
}

function ChoiceButton({
  children,
  done,
  busy,
  onClick,
  thanks,
  testId,
}: {
  children: ReactNode;
  done: boolean;
  busy: boolean;
  onClick: () => void;
  thanks: string;
  testId: string;
}) {
  // Three quiet paper buttons (brief §6 /r): ink on label paper, square corners, a small press.
  const base =
    "paper on-paper inline-flex min-h-12 w-full items-center justify-center gap-2 px-5 text-base font-semibold";
  if (done) {
    // Already responded: the same choice, inert, with "Thank you" (§17.2.5 states). Words carry the state.
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`${base} cursor-default text-ink-soft`}
        data-testid={testId}
      >
        <Icon name="check" className="size-4" />
        <span>{children}</span>
        <span aria-hidden="true">·</span>
        <span>{thanks}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy || undefined}
      className={`${base} text-ink transition-transform duration-100 active:translate-y-px disabled:opacity-70`}
      data-testid={testId}
    >
      {children}
    </button>
  );
}
