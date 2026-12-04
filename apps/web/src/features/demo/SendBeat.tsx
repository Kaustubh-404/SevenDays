"use client";
// /demo chapter 5 (ui-brief §5 H2, §6 /curse 4–5): the message on a slip, "Send (demo)" → a neutral, pretend share
// sheet with labelled targets (no messaging-app trade dress; it says it sends nothing) that stays up ≥ 2 s → "Did you
// send it?" on a RentalSlip with SENT / NOT YET stamp boxes → H2 (LiftSequence, 2.4 s; Calm = a 300 ms cross-fade).
// The room behind dims to black at the tap (`onDark`) and swaps R1 → R2 when the warm world opens (`onWarm`, 900 ms).
// The demo node lifts on the server (reached_out) via `onSent`.
import { useEffect, useRef, useState } from "react";
import { RentalSlip, StampBox } from "@/components/objects";
import { LiftSequence } from "@/components/tape/LiftSequence";
import { PrimaryButton } from "@/components/shared";
import { Icon, type IconName } from "@/components/shared/Icon";
import { useT, useFeatureT } from "@/lib/i18n";
import { useCalm } from "@/lib/use-prefs";
import { CURSE_STRINGS } from "@/features/curse/strings";
import { demoStrings } from "./strings";

type Step = "ready" | "sheet" | "closing" | "confirm" | "lifting";
/** The pretend share sheet stays up this long (brief §5 H2: ≥ 2 s). */
export const SHEET_MS = 2200;
const CLOSE_MS = 220;

export function SendBeat({
  message,
  name,
  onSent,
  onDark,
  onWarm,
  onDone,
}: {
  message: string;
  name: string;
  onSent: () => void;
  onDark: () => void;
  onWarm: () => void;
  onDone: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(demoStrings);
  const ct = useFeatureT(CURSE_STRINGS);
  const [calm] = useCalm();
  const [step, setStep] = useState<Step>("ready");
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cbs = useRef({ onDone, onWarm });
  useEffect(() => {
    cbs.current = { onDone, onWarm };
  });

  useEffect(() => {
    if (step !== "sheet" && step !== "closing") return;
    const id = window.setTimeout(
      () => setStep(step === "sheet" ? "closing" : "confirm"),
      step === "sheet" ? SHEET_MS : CLOSE_MS,
    );
    return () => window.clearTimeout(id);
  }, [step]);
  useEffect(() => {
    if (step === "confirm") confirmRef.current?.focus({ preventScroll: true });
  }, [step]);

  const targets: [IconName, string][] = [
    ["message", ft("share_messages")],
    ["mail", ft("share_mail")],
    ["copy", ft("share_copy")],
  ];

  if (step === "lifting")
    return (
      <section
        aria-labelledby="demo-send-title"
        className="mx-auto flex w-full max-w-2xl flex-col gap-3"
      >
        <h2 id="demo-send-title" className="sr-only">
          {t("CP-CURSE-11")}
        </h2>
        <LiftSequence
          play
          counter={1}
          tapeLabel={ct("tape_label")}
          onWarm={() => cbs.current.onWarm()}
          onDone={() => window.setTimeout(() => cbs.current.onDone(), calm ? 200 : 500)}
          labels={{
            cursed: ct("tape_sublabel"),
            rewound: ct("lift_rewound"),
            sent: ct("send_stamp_sent"),
            stamp: ct("lift_stamp"),
            announce: ct("lift_announce"),
          }}
          className="min-h-[min(62dvh,540px)] lg:min-h-[min(74dvh,620px)]"
        />
        <p className="text-center text-base text-bone">{t("CP-CURSE-12")}</p>
      </section>
    );

  return (
    <section
      aria-labelledby="demo-send-title"
      className="mx-auto flex w-full max-w-lg flex-col gap-5"
    >
      <h2 id="demo-send-title" className="text-2xl text-bone">
        {t("CP-CURSE-08")}
      </h2>
      <div
        className="paper-card ruled on-paper flex flex-col gap-2 px-4 pb-4 pt-3"
        style={{ transform: "rotate(-0.6deg)" }}
      >
        <p className="font-spine text-xs text-ink-soft">{ft("to_name", { name })}</p>
        <p className="text-base leading-7 text-ink">{message}</p>
      </div>

      {step === "ready" ? (
        <PrimaryButton autoFocus onClick={() => setStep("sheet")} block>
          {t("CP-DEMO-send")}
        </PrimaryButton>
      ) : null}

      {step === "confirm" ? (
        <RentalSlip
          enter
          seed="demo-sent"
          titleId="demo-sent-slip"
          title={t("CP-CURSE-09")}
          className="mx-auto"
          stamps={
            <div className="grid w-full gap-2 sm:grid-cols-2">
              <StampBox
                ref={confirmRef}
                stamp={ct("send_stamp_sent")}
                onClick={() => {
                  onSent();
                  if (!calm) onDark();
                  setStep("lifting");
                }}
              >
                {t("CP-CURSE-19")}
              </StampBox>
              <StampBox
                stamp={ct("send_stamp_not_yet")}
                ink="blue"
                onClick={() => window.setTimeout(() => setStep("ready"), 200)}
              >
                {ft("not_yet_btn")}
              </StampBox>
            </div>
          }
        />
      ) : null}

      {/* The pretend share sheet: labelled targets, says it sends nothing, stays ≥ 2 s, never sends. */}
      {step === "sheet" || step === "closing" ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="demo-share-title"
          aria-describedby="demo-share-note"
          className={`fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md rounded-t-sheet bg-cold-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-bone shadow-[0_-18px_40px_-12px_rgb(0_0_0/0.85),inset_0_1px_0_rgb(237_230_214/0.08)] lg:absolute lg:bottom-6 ${step === "closing" ? (calm ? "animate-fade-out" : "animate-sheet-out") : calm ? "animate-fade-in" : "animate-sheet-in"}`}
          data-testid="wa-sim"
        >
          <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-paper bg-bone-dim/40" />
          <p id="demo-share-title" className="text-lg font-bold text-bone">
            {ft("share_title")}
          </p>
          <p id="demo-share-note" className="text-sm text-bone-dim">
            {ft("share_note")}
          </p>
          <p className="mt-3 line-clamp-2 text-sm text-bone">{message}</p>
          <ul className="mt-4 grid grid-cols-3 gap-2">
            {targets.map(([icon, label], i) => (
              <li
                key={icon}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-key px-2 py-2 text-sm ${i === 0 ? "bg-surface-2 text-bone shadow-[inset_0_0_0_2px_var(--bone-dim)]" : "text-bone-dim"}`}
              >
                <Icon name={icon} className="size-6" />
                <span>{label}</span>
              </li>
            ))}
          </ul>
          <p role="status" className="mt-3 text-sm text-bone-dim">
            {ft("share_opening")}
          </p>
        </div>
      ) : null}
    </section>
  );
}
