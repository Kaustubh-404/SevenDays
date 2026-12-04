"use client";
// /demo chapter 6 (§17.3, ui-brief §6 SWLS): Kavya (DEMO GHOST · bot) replies, her candle shows "They replied", then one
// round of Since We Last Spoke, entirely client-side (swls.ts). The visitor's three are pre-filled and ordinary enough
// that Kavya guesses at random (DEMO_MY_FIB), so the round can go either way. Everything sits on index cards; picking
// her fib (click, or 1/2/3) reveals: the fib glitches out with the 400 ms tracking tear (the only glitch in the warm
// world; Calm cross-fades) and gets a FIB stamp, the truths get TRUE stamps and "Tell me more".
import { useEffect, useRef, useState } from "react";
import { KAVYA } from "@sd/games";
import { swlsResultId } from "@sd/copy";
import { Candle, CostumeAvatar, Stamp, Sticker } from "@/components/objects";
import { Icon } from "@/components/shared/Icon";
import { TrackingTear } from "@/features/arcade/boards/fx";
import { useT, useFeatureT } from "@/lib/i18n";
import { sound } from "@/lib/sound";
import { reportClientEvent } from "@/lib/analytics";
import { whatsappUrl } from "@/lib/share";
import { DEMO_MY_FIB, startSwlsRound, type SwlsRound } from "./swls";
import { BotLabel } from "./ui";
import { demoStrings } from "./strings";

type Fib = 0 | 1 | 2;
type Step = "reply" | "green" | "sealing" | "guess" | "reveal" | "error";

const stripI = (s: string) => s.replace(/^I\s+/, "").replace(/^Maine\s+/i, "");

export function GameBeat({ onFinished }: { onFinished: () => void }) {
  const { t, lang } = useT();
  const ft = useFeatureT(demoStrings);
  const [step, setStep] = useState<Step>("reply");
  const [round, setRound] = useState<SwlsRound | null>(null);
  const [pick, setPick] = useState<Fib | null>(null);
  const [scores, setScores] = useState<[number, number] | null>(null);
  const firstOption = useRef<HTMLButtonElement>(null);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  });

  const mine: [string, string, string] = [ft("my_1"), ft("my_2"), ft("my_3")];

  // reply (0.7 s) → replied (0.7 s) → sealing (Kavya "thinks") → guess
  useEffect(() => {
    let alive = true;
    const timers: number[] = [];
    const roundP = startSwlsRound(mine, DEMO_MY_FIB, lang).catch(() => null);
    timers.push(
      window.setTimeout(() => {
        if (!alive) return;
        setStep("green");
        sound.play("replyGlow");
      }, 700),
    );
    timers.push(
      window.setTimeout(async () => {
        if (!alive) return;
        setStep("sealing");
        const r = await roundP;
        if (!alive) return;
        if (!r) {
          setStep("error");
          return;
        }
        timers.push(
          window.setTimeout(() => {
            if (!alive) return;
            setRound(r);
            setStep("guess");
          }, r.thinkMs),
        );
      }, 1400),
    );
    return () => {
      alive = false;
      timers.forEach((id) => window.clearTimeout(id));
    };
    // One round per mount; the statements are fixed for the demo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step === "guess") firstOption.current?.focus({ preventScroll: true });
  }, [step]);

  const choose = async (i: Fib) => {
    if (!round || step !== "guess") return;
    setPick(i);
    const res = await round.guess(i).catch(() => null);
    setScores(res?.scores ?? null);
    setStep("reveal");
    reportClientEvent("bot_game", { game_kind: "swls" });
    finished.current();
  };

  useEffect(() => {
    if (step !== "guess") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "1" || e.key === "2" || e.key === "3") void choose((Number(e.key) - 1) as Fib);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const kavya = round?.kavya;
  const replied = step !== "reply";

  return (
    <section
      aria-labelledby="demo-game-title"
      className="mx-auto flex w-full max-w-2xl flex-col gap-4"
    >
      {/* Kavya's reply: her costume, the honest bot label, her candle and the words "They replied". */}
      <div
        className="light-pool flex items-center gap-3 py-1"
        style={{ ["--pool-i" as string]: 0.8, ["--pool-spread" as string]: "16px" }}
      >
        <CostumeAvatar costumeId={KAVYA.costumeId} size={48} alt="" />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-bone">
            <span>{KAVYA.name}</span> <BotLabel className="text-bone-dim" />
          </p>
          <p className="text-sm text-bone-dim">{ft("kavya_plays")}</p>
        </div>
        <div aria-live="polite" className="flex shrink-0 items-end gap-2">
          <Candle flame={replied ? 92 : 70} band="lit" size="sm" decorative />
          <span
            className={`flex items-center gap-1 text-sm font-semibold ${replied ? "text-phosphor" : "text-lantern"}`}
          >
            {replied ? <Icon name="check" className="size-4" /> : null}
            {replied ? ft("candle_green") : ft("candle_amber")}
          </span>
        </div>
      </div>
      {replied ? (
        <p className="paper-card on-paper w-fit -rotate-1 px-4 py-2 font-hand text-hand text-ink">
          {t("CP-GHOST-heart")}
        </p>
      ) : null}

      <div className="flex flex-col gap-1">
        <h2 id="demo-game-title" className="text-2xl text-bone">
          {ft("game_title")}
        </h2>
        <p className="text-base text-bone-dim">{t("CP-GAME-01")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-spine text-sm text-bone-dim">{ft("your_three")}</h3>
          </div>
          <ol className="paper-card ruled on-paper flex flex-col gap-2 px-4 py-3">
            {mine.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-base leading-7 text-ink">
                <span aria-hidden="true" className="font-semibold tabular-nums text-ink-soft">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  {s}
                  {i === DEMO_MY_FIB ? (
                    <Sticker
                      kind="custom"
                      ink="blue"
                      seed="demo-your-fib"
                      className="ml-2 align-middle"
                    >
                      {ft("your_fib")}
                    </Sticker>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
          <p className="flex items-center gap-2 text-sm text-bone-dim">
            <Icon name="lock" className="size-4" />
            {t("CP-GAME-02")}
          </p>
        </div>

        <div className="flex flex-col gap-2" aria-live="polite">
          <h3 className="flex flex-wrap items-baseline gap-x-2 font-spine text-sm text-bone-dim">
            <span>{KAVYA.name}</span> <BotLabel className="text-bone-dim" />
          </h3>
          {step === "reply" || step === "green" || step === "sealing" ? (
            <p className="text-base text-bone-dim">{t("CP-GAME-03", { handle: KAVYA.name })}</p>
          ) : null}
          {step === "error" ? <p className="text-base text-bone-dim">{t("CP-ERR-04")}</p> : null}
          {kavya && (step === "guess" || step === "reveal") ? (
            <>
              {step === "guess" ? (
                <p className="text-base text-bone">
                  {ft("pick_fib")}{" "}
                  <span className="hidden text-bone-dim pointer-fine:inline">
                    {ft("pick_fib_keys")}
                  </span>
                </p>
              ) : null}
              <ol className="flex flex-col gap-2">
                {kavya.statements.map((s, i) => {
                  const isFib = i === kavya.fib;
                  if (step === "guess")
                    return (
                      <li key={i}>
                        <button
                          ref={i === 0 ? firstOption : undefined}
                          type="button"
                          onClick={() => void choose(i as Fib)}
                          className="paper-card on-paper flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-base text-ink transition-transform duration-150 hover-fine:-translate-y-px"
                        >
                          <span
                            aria-hidden="true"
                            className="font-semibold tabular-nums text-ink-soft"
                          >
                            {i + 1}
                          </span>
                          {s}
                        </button>
                      </li>
                    );
                  return (
                    <li key={i} className="flex flex-col gap-1">
                      <TrackingTear active={isFib}>
                        <div
                          className="paper-card on-paper flex flex-col gap-1 px-3 py-2"
                          data-testid={isFib ? "kavya-fib" : undefined}
                        >
                          <p
                            className={`text-base text-ink ${isFib ? "line-through decoration-stamp-red decoration-2" : ""}`}
                          >
                            {s}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <Stamp ink={isFib ? "red" : "blue"} size="sm" seed={`demo-swls-${i}`}>
                              {isFib ? ft("her_fib") : ft("true_stamp")}
                            </Stamp>
                            {pick === i ? (
                              <span className="text-sm text-ink-soft">{ft("your_guess")}</span>
                            ) : null}
                            {!isFib ? (
                              <a
                                href={whatsappUrl(t("CP-WA-05", { statement: stripI(s) })).url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ink-link ml-auto text-sm font-semibold text-ink"
                              >
                                {t("CP-GAME-04")}
                                <span className="sr-only"> ({ft("tell_more_hint")})</span>
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </TrackingTear>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : null}
        </div>
      </div>

      {step === "reveal" && kavya ? (
        <div role="status" className="light-pool flex flex-col gap-1 py-2 text-base text-bone">
          <p>{pick === kavya.fib ? ft("caught") : ft("missed")}</p>
          <p>
            {round && round.kavyaGuess === DEMO_MY_FIB ? ft("kavya_caught") : ft("kavya_missed")}
          </p>
          {scores ? (
            <p className="font-hand text-hand text-lantern">
              {t(swlsResultId(scores[0], scores[1]))}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
