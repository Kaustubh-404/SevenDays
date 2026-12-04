"use client";
// Trick or Treat (§9.6, FR-G-TOT-*; brief §6): five doors. Each round you pick one of two Envelopes, Treat or Trick, in
// secret (keys T / R, Enter seals); sealing presses the wax seal (the `seal` cue). When both are sealed the round's
// two doors open together (500 ms) with a creak, then candy. The score is two candy jars that fill (a number and a
// fill level, never colour alone) plus the shared trust meter (a real <meter>-role strip, 0–100). The end shows the
// verdict and a WhatsApp share line.
import { useCallback, useEffect, useRef, useState } from "react";
import { trickOrTreat, type TotChoice } from "@sd/games";
import type { CopyId } from "@sd/copy";
import { Envelope } from "@/components/objects";
import { PrimaryButton, toast } from "@/components/shared";
import { RewindTransition } from "@/components/tape";
import { haptic } from "@/lib/fx/haptics";
import { sound } from "@/lib/sound";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, isTyping, themName, type GameAdapter } from "../core";
import { langAttr, pickLine } from "../lines";
import { ARCADE_STRINGS } from "../strings";
import { KeyHint, WaitingCard, WhatsAppLink } from "./fx";

type Revealed = {
  round: number;
  choices: [TotChoice, TotChoice];
  payoff: [number, number];
  trustDelta: number;
  trustAfter: number;
};
type TotPublic = {
  round: number;
  rounds: Revealed[];
  sealed: [boolean, boolean];
  scores: [number, number];
  trust: number;
  finished: boolean;
};

const VERDICT_COPY: Record<trickOrTreat.Verdict, CopyId> = {
  partners: "CP-GAME-tot_high",
  mostly: "CP-GAME-tot_mid",
  frenemies: "CP-GAME-tot_low",
  never: "CP-GAME-tot_none",
};

/** Most candy one player can win in five rounds (5 points a round). */
export const JAR_MAX = 25;
export const DOOR_MS = 500;

/** The fill level of a candy jar, 0–1. Pure. */
export const jarFill = (n: number) => Math.max(0, Math.min(1, n / JAR_MAX));

/** The trust meter (0–100): a paper strip filled with ink, with the value in words. */
export function TrustMeter({ trust, label }: { trust: number; label: string }) {
  const v = Math.max(0, Math.min(100, trust));
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label}
      className="flex min-w-40 flex-1 flex-col gap-1"
    >
      <span className="text-sm text-bone">{label}</span>
      <span aria-hidden="true" className="paper relative block h-4 overflow-hidden">
        <span
          className="absolute inset-y-0 left-0 w-full origin-left bg-ink-soft transition-transform duration-[600ms] ease-out calm:transition-none"
          style={{ transform: `scaleX(${v / 100})` }}
        />
        {[25, 50, 75].map((x) => (
          <span key={x} className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${x}%` }} />
        ))}
      </span>
    </div>
  );
}
/** @deprecated kept for older imports; the meter is a strip now. */
export const TrustCandle = TrustMeter;

/** A candy jar: the count in words and a fill level (decorative). */
function CandyJar({ label, n }: { label: string; n: number }) {
  return (
    <div className="flex items-end gap-2">
      <span aria-hidden="true" className="paper relative block h-14 w-8 overflow-hidden">
        <span
          className="absolute inset-x-0 bottom-0 h-full origin-bottom bg-kraft transition-transform duration-[600ms] ease-out calm:transition-none"
          style={{ transform: `scaleY(${jarFill(n)})` }}
        />
      </span>
      <span className="text-sm leading-tight text-bone">{label}</span>
    </div>
  );
}

/** One revealed door: a card-stock flap swings open over what was picked. */
function Door({ title, points, open }: { title: string; points: string; open: boolean }) {
  return (
    <div className="relative [perspective:700px]">
      <div className="paper-card on-paper flex min-h-24 flex-col justify-center gap-1 px-3 py-3">
        <p className="text-sm text-ink">{title}</p>
        <p className="text-2xl font-bold tabular-nums text-ink">{points}</p>
      </div>
      <span
        aria-hidden="true"
        className="paper absolute inset-0 origin-left bg-paper-shade transition-[transform,opacity] ease-[cubic-bezier(0.77,0,0.175,1)] calm:transition-[opacity]"
        style={{
          transitionDuration: `${DOOR_MS}ms`,
          transform: open ? "rotateY(-105deg)" : "none",
          opacity: open ? 0 : 1,
          backfaceVisibility: "hidden",
        }}
      />
    </div>
  );
}

export function TrickOrTreatBoard({ adapter }: { adapter: GameAdapter }) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const pub = view.public as unknown as TotPublic;
  const me = view.yourSeat;
  const them = me === 0 ? 1 : 0;
  const mineSealed = pub.sealed?.[me] === true;
  const theirsSealed = pub.sealed?.[them] === true;
  const [pick, setPick] = useState<{ round: number; c: TotChoice } | null>(null);
  const choice = pick && pick.round === pub.round ? pick.c : null;
  const [sealedPick, setSealedPick] = useState<{ round: number; c: TotChoice } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finished = pub.finished || view.status === "finished";
  const active = view.status === "active" && !finished;
  const last = pub.rounds[pub.rounds.length - 1] ?? null;
  const name = themName(view);
  const loc = adapter.locale;

  // both sealed → the doors open together, a creak then candy
  const revealed = pub.rounds.length;
  const seen = useRef(revealed);
  const [doorsOpen, setDoorsOpen] = useState(true);
  useEffect(() => {
    if (revealed <= seen.current) {
      seen.current = revealed;
      return;
    }
    seen.current = revealed;
    setDoorsOpen(false);
    sound.play("creak");
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setDoorsOpen(true)));
    const candy = window.setTimeout(() => sound.play("candy"), DOOR_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(candy);
    };
  }, [revealed]);

  const seal = useCallback(async () => {
    if (!active || mineSealed || busy) return;
    if (!choice) {
      setError(ft("pickChoice"));
      return;
    }
    void sound.unlock();
    setBusy(true);
    setError(null);
    const r = await adapter.send({ type: "choose", round: pub.round, choice });
    setBusy(false);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
    else {
      setSealedPick({ round: pub.round, c: choice });
      sound.play("seal");
      haptic(20);
    }
  }, [active, mineSealed, busy, choice, adapter, pub.round, ft]);

  useEffect(() => {
    if (!active || mineSealed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.activeElement?.closest("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "t" || k === "1") {
        e.preventDefault();
        setPick({ round: pub.round, c: "treat" });
      } else if (k === "r" || k === "2") {
        e.preventDefault();
        setPick({ round: pub.round, c: "trick" });
      } else if (e.key === "Enter" && document.activeElement?.closest("[data-tot-board]")) {
        e.preventDefault();
        void seal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, mineSealed, pub.round, seal]);

  const label = (c: TotChoice) => t(c === "treat" ? "CP-GAME-tot_treat" : "CP-GAME-tot_trick");
  const outcome = last
    ? last.choices[0] === last.choices[1]
      ? last.choices[0] === "treat"
        ? "mutual_treat"
        : "mutual_trick"
      : "betrayal"
    : null;
  const react =
    last && outcome
      ? pickLine("trick_or_treat", outcome, loc, `${view.roomId}|${last.round}`, lang)
      : null;
  const door = pickLine(
    "trick_or_treat",
    "door",
    loc,
    `${view.roomId}|door|${pub.round}`,
    lang,
    {},
    `door:${pub.round}`,
  );
  const verdict = trickOrTreat.verdictFor(pub.trust);
  const shareText = finished
    ? (
        pickLine("trick_or_treat", "share", loc, view.roomId, lang, {
          n: pub.trust,
          emoji: trickOrTreat.VERDICT_EMOJI[verdict],
          link: "",
        }) ?? ""
      ).trim()
    : null;
  const myPick = sealedPick && sealedPick.round === pub.round ? sealedPick.c : null;

  return (
    <div data-tot-board="" className="flex flex-col gap-5">
      {!finished ? (
        <div>
          <h2 className="text-2xl text-bone">{t("CP-GAME-06", { n: pub.round })}</h2>
          {door ? (
            <p className="mt-1 text-base text-bone-dim" {...langAttr(lang)}>
              {door}
            </p>
          ) : null}
        </div>
      ) : (
        <div role="status" className="flex flex-col items-center gap-1 text-center">
          <p className="text-3xl font-bold text-lantern">{t(VERDICT_COPY[verdict])}</p>
          <p className="sr-only">{ft("trust", { n: pub.trust })}</p>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <CandyJar label={ft("jarYou", { n: pub.scores[me] })} n={pub.scores[me]} />
        <CandyJar
          label={ft("jarThem", { handle: name, n: pub.scores[them] })}
          n={pub.scores[them]}
        />
        <TrustMeter trust={pub.trust} label={ft("trust", { n: pub.trust })} />
        <p className="sr-only" aria-live="polite">
          {ft("scoreLine", { a: pub.scores[me], handle: name, b: pub.scores[them] })}
        </p>
      </div>

      {last ? (
        <RewindTransition transitionKey={last.round}>
          <section aria-live="polite" aria-label={ft("doorReveal", { n: last.round })}>
            <p className="mb-2 font-spine text-sm text-bone-dim">
              {ft("doorReveal", { n: last.round })}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Door
                title={ft("youChose", { c: label(last.choices[me]) })}
                points={ft("points", { n: last.payoff[me] })}
                open={doorsOpen}
              />
              <Door
                title={ft("theyChose", { handle: name, c: label(last.choices[them]) })}
                points={ft("points", { n: last.payoff[them] })}
                open={doorsOpen}
              />
            </div>
            {react ? (
              <p className="mt-2 text-base text-bone" {...langAttr(lang)}>
                {adapter.botLine ?? react}
              </p>
            ) : null}
          </section>
        </RewindTransition>
      ) : null}

      {active && !mineSealed ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{t("CP-GAME-06", { n: pub.round })}</legend>
          <div
            role="radiogroup"
            aria-label={t("CP-GAME-06", { n: pub.round })}
            className="grid grid-cols-2 gap-4"
          >
            {(["treat", "trick"] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={choice === c}
                onClick={() => {
                  void sound.unlock();
                  setPick({ round: pub.round, c });
                  setError(null);
                }}
                className={cx(
                  "rounded-[3px] text-left transition-transform duration-150 ease-out focus-visible:outline-offset-4 hover-fine:-translate-y-0.5",
                  choice === c && "-translate-y-1 outline-2 outline-offset-4 outline-lantern",
                )}
              >
                <Envelope label={label(c)} sealed={false} seed={`tot-${c}`} className="max-w-none">
                  {choice === c ? ft("chosen") : null}
                  <span aria-hidden="true" className="hidden pointer-fine:inline">
                    {choice === c ? " · " : ""}
                    {c === "treat" ? "T" : "R"}
                  </span>
                </Envelope>
              </button>
            ))}
          </div>
          <p aria-live="assertive" className="min-h-5 text-sm text-lantern">
            {error}
          </p>
          <PrimaryButton block busy={busy} onClick={() => void seal()}>
            {ft("sealChoice")}
          </PrimaryButton>
          <KeyHint>{ft("totKeys")}</KeyHint>
        </fieldset>
      ) : null}

      {active && mineSealed ? (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-4" aria-hidden="true">
            <Envelope
              label={myPick ? label(myPick) : ft("yourEnvelope")}
              sealed
              sealedText={ft("sealedStamp")}
              seed={`tot-mine-${pub.round}`}
              className="max-w-none"
            />
            <Envelope
              label={name}
              sealed={theirsSealed}
              sealedText={ft("sealedStamp")}
              seed={`tot-theirs-${pub.round}`}
              className="max-w-none"
            />
          </div>
          <WaitingCard text={t("CP-GAME-03", { handle: name })} />
        </div>
      ) : null}

      {finished && shareText ? (
        <WhatsAppLink
          text={shareText}
          {...(adapter.link ? { link: adapter.link } : {})}
          variant="ghost"
          className="self-start"
        >
          {ft("shareVerdict")}
        </WhatsAppLink>
      ) : null}

      {pub.rounds.length > 0 ? (
        <div className="receipt px-3 py-2">
          <table className="w-full text-left text-sm text-ink">
            <caption className="sr-only">
              {ft("scoreLine", { a: pub.scores[me], handle: name, b: pub.scores[them] })}
            </caption>
            <thead className="text-ink-soft">
              <tr>
                <th scope="col" className="py-1 font-normal">
                  #
                </th>
                <th scope="col" className="py-1 font-normal">
                  {ft("you")}
                </th>
                <th scope="col" className="py-1 font-normal">
                  {name}
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  %
                </th>
              </tr>
            </thead>
            <tbody>
              {pub.rounds.map((r) => (
                <tr key={r.round} className="border-t border-dashed border-ink-soft/40">
                  <td className="py-1 tabular-nums">{r.round}</td>
                  <td className="py-1">
                    {label(r.choices[me])} <span className="text-ink-soft">+{r.payoff[me]}</span>
                  </td>
                  <td className="py-1">
                    {label(r.choices[them])}{" "}
                    <span className="text-ink-soft">+{r.payoff[them]}</span>
                  </td>
                  <td className="py-1 text-right tabular-nums">{r.trustAfter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
