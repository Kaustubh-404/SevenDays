"use client";
// Since We Last Spoke (§9.3, FR-G-SWLS-*): write three statements (two true, one fib) with prompt chips, seal the
// envelope (validated with WritePayload, then AES-GCM encrypted for roomId|round|write|seat), guess their fib, and
// rewind to the reveal. Everything sits on index cards with an END-TO-END SEALED sticker; the fib glitches out
// with a 400 ms tracking tear (the only glitch in the warm world; Calm cross-fades) and the truths get a TRUE stamp.
// Scores are computed here with scoreSwls on both clients; "Tell me more" opens WhatsApp (CP-WA-05).
// Exported cleanly so other surfaces (/demo) can drive it with either adapter.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  GuessPayload,
  WritePayload,
  scoreSwls,
  sinceWeLastSpoke,
  textFor,
  type Envelope,
} from "@sd/games";
import { Stamp, Sticker } from "@/components/objects";
import { Chip, GhostButton, PrimaryButton, toast } from "@/components/shared";
import { RewindTransition } from "@/components/tape";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, isTyping, secondPerson, themName, useOpened, type GameAdapter } from "../core";
import { langAttr } from "../lines";
import { ARCADE_STRINGS, type FT } from "../strings";
import { KeyHint, Panel, TrackingTear, WaitingCard, WhatsAppLink } from "./fx";

type Pair<T> = [T, T];
type SwlsPublic = {
  round: number;
  phase: "write" | "guess" | "reveal";
  maxRounds: number;
  sealed: { write: Pair<boolean>; guess: Pair<boolean> };
  ready: Pair<boolean>;
  finished: boolean;
  reported: Pair<{ round: number; scores: Pair<number> } | null>;
};
type Envs = { write?: Envelope | null; guess?: Envelope | null };

function writeError(statements: string[], fib: number | null, ft: FT): string | null {
  const parsed = WritePayload.safeParse({ statements, fib });
  if (parsed.success) return null;
  const issues = parsed.error.issues;
  if (fib === null || issues.some((i) => i.path[0] === "fib")) {
    if (issues.every((i) => i.path[0] === "fib")) return ft("errFib");
  }
  if (issues.some((i) => /phone|link|email/i.test(i.message))) return ft("errPii");
  if (issues.some((i) => /different/i.test(i.message))) return ft("errDistinct");
  if (issues.some((i) => i.path[0] === "statements")) return ft("errCount");
  return ft("errFib");
}

/** The sealed sticker on the stack of index cards. */
function SealedSticker() {
  const ft = useFeatureT(ARCADE_STRINGS);
  return (
    <Sticker kind="sealed" seed="swls-sealed">
      {ft("sealedSticker")}
    </Sticker>
  );
}

// ---------- write ----------

function WriteStep({ adapter, round }: { adapter: GameAdapter; round: number }) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const uid = useId();
  const [statements, setStatements] = useState(["", "", ""]);
  const [fib, setFib] = useState<0 | 1 | 2 | null>(null);
  const [focused, setFocused] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const view = adapter.view;
  const chips = sinceWeLastSpoke.promptChipsFor(view.seed, round, adapter.locale, view.yourSeat, 6);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.activeElement?.closest("[role=dialog]")) return;
      if (e.key === "1" || e.key === "2" || e.key === "3") {
        e.preventDefault();
        setFib((Number(e.key) - 1) as 0 | 1 | 2);
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        setFib(focused as 0 | 1 | 2);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focused]);

  const applyChip = (text: string) => {
    const target = statements.findIndex((s) => s.trim() === "");
    const i = target >= 0 ? target : focused;
    setStatements((xs) => xs.map((x, j) => (j === i ? `${text}: ` : x)));
    setFocused(i);
    requestAnimationFrame(() => inputs.current[i]?.focus());
  };

  const seal = async () => {
    const trimmed = statements.map((s) => s.trim());
    const err = writeError(trimmed, fib, ft);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await adapter.seal("write", round, WritePayload.parse({ statements: trimmed, fib }));
    setBusy(false);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void seal();
      }}
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xl font-bold text-bone">{t("CP-GAME-01")}</p>
        <SealedSticker />
      </div>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-sm text-bone-dim">
          {ft("fibLegend")} <span className="hidden pointer-fine:inline">· {ft("fibKeys")}</span>
        </legend>
        {statements.map((s, i) => {
          const id = `${uid}-s${i}`;
          return (
            <div
              key={i}
              className={cx(
                "paper-card ruled on-paper relative px-4 pb-2 pt-3",
                fib === i && "outline-2 outline-offset-2 outline-lantern",
              )}
              style={{ transform: `rotate(${(i - 1) * 0.5}deg)` }}
            >
              <label htmlFor={id} className="mb-1 block font-spine text-xs text-ink-soft">
                {ft("statementLabel", { n: i + 1 })}
              </label>
              <input
                id={id}
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                value={s}
                maxLength={120}
                autoComplete="off"
                aria-describedby={`${uid}-help`}
                onFocus={() => setFocused(i)}
                onChange={(e) =>
                  setStatements((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))
                }
                className="w-full border-0 border-b-2 border-ink-soft/50 bg-transparent px-1 py-2 font-hand text-hand text-ink outline-offset-2 placeholder:text-ink-soft"
                data-testid={`swls-statement-${i}`}
              />
              <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                <input
                  type="radio"
                  name={`${uid}-fib`}
                  checked={fib === i}
                  onChange={() => setFib(i as 0 | 1 | 2)}
                  data-testid={`swls-fib-${i}`}
                />
                {ft("markFib")}
              </label>
            </div>
          );
        })}
        <p id={`${uid}-help`} className="text-sm text-bone-dim">
          {ft("statementHelp")}
        </p>
      </fieldset>

      <div>
        <p className="mb-2 text-sm text-bone-dim">{ft("chipsLabel")}</p>
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => {
            const text = textFor(c, lang);
            return (
              <Chip key={c.id} onClick={() => applyChip(text)} {...langAttr(lang)}>
                {text}
              </Chip>
            );
          })}
        </div>
      </div>

      <p aria-live="assertive" className="min-h-5 text-sm text-lantern">
        {error}
      </p>
      <PrimaryButton type="submit" block busy={busy} data-testid="swls-seal">
        {t("CP-GAME-02")}
      </PrimaryButton>
    </form>
  );
}

// ---------- guess ----------

function GuessStep({
  adapter,
  round,
  theirs,
}: {
  adapter: GameAdapter;
  round: number;
  theirs: WritePayload;
}) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const [guess, setGuess] = useState<0 | 1 | 2 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const view = adapter.view;

  const seal = useCallback(async () => {
    if (guess === null) {
      setError(ft("pickFirst"));
      return;
    }
    setBusy(true);
    setError(null);
    const r = await adapter.seal("guess", round, GuessPayload.parse({ guess }));
    setBusy(false);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
  }, [guess, adapter, round, ft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.activeElement?.closest("[role=dialog]")) return;
      if (e.key === "1" || e.key === "2" || e.key === "3") {
        e.preventDefault();
        setGuess((Number(e.key) - 1) as 0 | 1 | 2);
      } else if (e.key === "Enter") {
        e.preventDefault();
        void seal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seal]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl text-bone">{ft("guessTitle", { handle: themName(view) })}</h2>
        <SealedSticker />
      </div>
      <div
        role="radiogroup"
        aria-label={ft("guessTitle", { handle: themName(view) })}
        className="flex flex-col gap-3"
      >
        {theirs.statements.map((s, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={guess === i}
            onClick={() => setGuess(i as 0 | 1 | 2)}
            data-testid={`swls-guess-${i}`}
            className={cx(
              "paper-card ruled on-paper flex min-h-14 items-start gap-3 px-4 py-3 text-left transition-transform duration-150 ease-out hover-fine:-translate-y-0.5",
              guess === i && "-translate-y-0.5 outline-2 outline-offset-2 outline-lantern",
            )}
            style={{ transform: `rotate(${(i - 1) * 0.5}deg)` }}
          >
            <span
              aria-hidden="true"
              className="text-xl font-bold tabular-nums leading-7 text-ink-soft"
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 break-words font-hand text-hand text-ink">{s}</span>
            {guess === i ? (
              <Stamp ink="red" size="sm" seed={`guess-${i}`}>
                {ft("theirFib")}?
              </Stamp>
            ) : null}
          </button>
        ))}
      </div>
      <p aria-live="assertive" className="min-h-5 text-sm text-lantern">
        {error}
      </p>
      <PrimaryButton block busy={busy} onClick={() => void seal()} data-testid="swls-seal-guess">
        {t("CP-GAME-02")}
      </PrimaryButton>
      <KeyHint>{ft("guessHelp")}</KeyHint>
    </div>
  );
}

// ---------- reveal ----------

function Reveal({
  adapter,
  round,
  mine,
  theirs,
  myGuess,
  theirGuess,
  pub,
}: {
  adapter: GameAdapter;
  round: number;
  mine: WritePayload;
  theirs: WritePayload;
  myGuess: GuessPayload;
  theirGuess: GuessPayload;
  pub: SwlsPublic;
}) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const me = view.yourSeat;
  const them = me === 0 ? 1 : 0;
  const name = themName(view);
  const writes: Pair<WritePayload> = me === 0 ? [mine, theirs] : [theirs, mine];
  const guesses: Pair<GuessPayload> = me === 0 ? [myGuess, theirGuess] : [theirGuess, myGuess];
  const scores = scoreSwls(writes, guesses);
  const outcome = sinceWeLastSpoke.swlsOutcome(scores);
  const mineWon = outcome === `seat${me}`;
  const headline =
    outcome === "tie"
      ? t("CP-GAME-swls_tie")
      : mineWon
        ? t("CP-GAME-swls_win")
        : t("CP-GAME-swls_lose");
  const prev = pub.reported[me];
  const base: Pair<number> = prev && prev.round === round - 1 ? prev.scores : [0, 0];
  const total: Pair<number> = [base[0] + scores[0], base[1] + scores[1]];
  const caught = myGuess.guess === theirs.fib;
  const fooledThem = theirGuess.guess !== mine.fib;
  const [busy, setBusy] = useState<"next" | "finish" | null>(null);

  // report the scores once per round (scores only, never statements; decision #27)
  const sent = useRef<string | null>(null);
  const reported = pub.reported[me]?.round === round;
  useEffect(() => {
    const k = `${view.roomId}|${round}`;
    if (reported || sent.current === k || view.status !== "active") return;
    sent.current = k;
    void adapter.send({ type: "result", summary: { scores: total } });
    // total is derived from the same inputs as the key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reported, view.roomId, round, view.status]);

  const act = async (kind: "next" | "finish") => {
    setBusy(kind);
    const r = await adapter.send(kind === "next" ? { type: "next_round" } : { type: "finish" });
    setBusy(null);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
  };

  const iAmReady = pub.ready[me];
  const canNext = !pub.finished && round < pub.maxRounds && view.status === "active";

  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-col items-center gap-1 text-center">
        <div data-testid="swls-score">
          {outcome === "tie" ? (
            <p className="text-display font-bold tabular-nums leading-none text-bone">
              {scores[me]}–{scores[them]}
            </p>
          ) : null}
          <p
            className={cx(
              "text-2xl font-bold",
              outcome === "tie" ? "mt-1 text-bone" : mineWon ? "text-lantern" : "text-bone",
            )}
          >
            {headline}
            <span className="sr-only">
              {" "}
              ({scores[me]}–{scores[them]})
            </span>
          </p>
        </div>
        <p className="text-sm text-bone">
          {caught ? ft("youCaught") : ft("youMissed")}{" "}
          {fooledThem ? ft("theyMissed") : ft("theyCaught")}
        </p>
        {round > 1 ? (
          <p className="text-base tabular-nums text-bone-dim">
            {ft("scoreLine", { a: total[me], handle: name, b: total[them] })}
          </p>
        ) : null}
      </div>

      <section aria-labelledby="swls-theirs" className="flex flex-col gap-3">
        <h2 id="swls-theirs" className="text-xl text-bone">
          {ft("theirThree", { handle: name })}
        </h2>
        <ul className="flex flex-col gap-3">
          {theirs.statements.map((s, i) => {
            const isFib = i === theirs.fib;
            return (
              <li key={i}>
                <TrackingTear active={isFib}>
                  <div
                    className="paper-card ruled on-paper flex flex-col gap-2 px-4 py-3"
                    style={{ transform: `rotate(${(i - 1) * 0.5}deg)` }}
                    data-testid={`swls-reveal-${i}`}
                  >
                    <p
                      className={cx(
                        "break-words font-hand text-hand text-ink",
                        isFib && "line-through decoration-stamp-red decoration-2",
                      )}
                    >
                      {s}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Stamp ink={isFib ? "red" : "blue"} size="sm" seed={`swls-${round}-${i}`}>
                        {isFib ? ft("theirFib") : ft("trueStamp")}
                      </Stamp>
                      {myGuess.guess === i ? (
                        <span className="text-sm text-ink-soft">← {ft("yourGuess")}</span>
                      ) : null}
                      {!isFib ? (
                        <WhatsAppLink
                          text={t("CP-WA-05", { statement: secondPerson(s) })}
                          variant="ghost"
                          className="ml-auto min-h-11 px-3 text-sm"
                        >
                          {t("CP-GAME-04")}
                        </WhatsAppLink>
                      ) : null}
                    </div>
                  </div>
                </TrackingTear>
              </li>
            );
          })}
        </ul>
      </section>

      <Panel title={ft("yourThree")} titleId="swls-mine">
        <ul className="flex flex-col gap-2">
          {mine.statements.map((s, i) => (
            <li
              key={i}
              className="flex items-start gap-3 border-b border-dashed border-ink-soft/30 pb-2 last:border-0"
            >
              <span className="min-w-0 flex-1 break-words text-base text-ink">{s}</span>
              <Stamp ink={i === mine.fib ? "red" : "blue"} size="sm" seed={`mine-${round}-${i}`}>
                {i === mine.fib ? ft("theirFib") : ft("trueStamp")}
              </Stamp>
            </li>
          ))}
        </ul>
      </Panel>

      {adapter.botLine ? (
        <p className="text-center text-base text-bone-dim">{adapter.botLine}</p>
      ) : null}

      {view.status === "active" && !pub.finished ? (
        <div className="flex flex-col gap-2 md:flex-row">
          {canNext && !iAmReady ? (
            <PrimaryButton
              busy={busy === "next"}
              onClick={() => void act("next")}
              className="md:flex-1"
            >
              {t("CP-GAME-next_round")}
            </PrimaryButton>
          ) : null}
          <GhostButton
            busy={busy === "finish"}
            onClick={() => void act("finish")}
            className="md:flex-1"
          >
            {ft("finish")}
          </GhostButton>
        </div>
      ) : null}
      {iAmReady && !pub.finished ? (
        <WaitingCard text={ft("waitingNext", { handle: name })} />
      ) : null}
      {!canNext && !pub.finished && view.status === "active" ? (
        <p className="text-sm text-bone-dim">{ft("lastRound")}</p>
      ) : null}
    </div>
  );
}

// ---------- the board ----------

export function SwlsBoard({ adapter }: { adapter: GameAdapter }) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const pub = view.public as unknown as SwlsPublic;
  const me = view.yourSeat;
  const them = me === 0 ? 1 : 0;
  const round = pub.round;
  const yours = view.yours as Envs;
  const theirs = (view.theirs ?? {}) as Envs;

  const myWrite = useOpened(adapter, yours.write, "write", round, me, WritePayload);
  const myGuess = useOpened(adapter, yours.guess, "guess", round, me, GuessPayload);
  const theirWrite = useOpened(adapter, theirs.write, "write", round, them, WritePayload);
  const theirGuess = useOpened(adapter, theirs.guess, "guess", round, them, GuessPayload);
  const failed = myWrite.failed || theirWrite.failed || myGuess.failed || theirGuess.failed;
  const waitingText = t("CP-GAME-03", { handle: themName(view) });

  let body: ReactNode;
  if (failed) {
    body = (
      <p role="alert" className="text-base text-bone">
        {ft("cantOpen")}
      </p>
    );
  } else if (pub.phase === "write") {
    body = !pub.sealed.write[me] ? (
      view.status === "active" ? (
        <WriteStep key={`${view.roomId}|${round}`} adapter={adapter} round={round} />
      ) : null
    ) : (
      <div className="flex flex-col gap-3">
        <WaitingCard text={waitingText} />
        {myWrite.value ? (
          <Panel title={ft("yourEnvelope")} titleId="swls-env">
            <ul className="flex flex-col gap-2 text-base text-ink">
              {myWrite.value.statements.map((s, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 break-words">{s}</span>
                  {i === myWrite.value?.fib ? (
                    <Stamp ink="red" size="sm" seed={`env-${i}`}>
                      {ft("theirFib")}
                    </Stamp>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </div>
    );
  } else if (pub.phase === "guess") {
    body = !theirWrite.value ? (
      <p role="status" className="text-bone-dim">
        {ft("unsealing")}
      </p>
    ) : !pub.sealed.guess[me] ? (
      <GuessStep
        key={`${view.roomId}|${round}`}
        adapter={adapter}
        round={round}
        theirs={theirWrite.value}
      />
    ) : (
      <WaitingCard text={waitingText} />
    );
  } else {
    body =
      myWrite.value && theirWrite.value && myGuess.value && theirGuess.value ? (
        <Reveal
          adapter={adapter}
          round={round}
          pub={pub}
          mine={myWrite.value}
          theirs={theirWrite.value}
          myGuess={myGuess.value}
          theirGuess={theirGuess.value}
        />
      ) : (
        <p role="status" className="text-bone-dim">
          {ft("unsealing")}
        </p>
      );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="font-spine text-sm text-bone-dim">
        {ft("roundN", { n: round })} <span aria-hidden="true">·</span> {pub.phase}
      </p>
      <RewindTransition transitionKey={`${round}|${pub.phase}`} withSound={pub.phase === "reveal"}>
        <div>{body}</div>
      </RewindTransition>
    </div>
  );
}
