"use client";
// Remember When (§9.5, FR-G-RW-*): three prompts per round (ids from the projection; round 4 from
// promptIdsFor(seed, 4, deeperYes(a, b), deck) on the clients, decision #26), sealed answers (1–140), a split-screen
// reveal, marks Same ✓ / Close ~ / Never happened ✗ (keys S/C/N), combined results, "Go deeper?" before the Tender
// round, and a Memory Fight card for every pair someone marked Never happened. Look (brief §6): the prompts sit on a
// mixtape J-card, the answers become its "tracks" (A side yours, B side theirs), and when the game is finished the
// J-card folds shut into its case.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  AnswerPayload,
  DeeperPayload,
  MarkPayload,
  deckItem,
  rememberWhen,
  textFor,
  type Envelope,
} from "@sd/games";
import type { CopyId } from "@sd/copy";
import { JCard } from "@/components/objects";
import { GhostButton, PrimaryButton, toast } from "@/components/shared";
import { RewindTransition } from "@/components/tape";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, isTyping, themName, useOpened, type GameAdapter } from "../core";
import { langAttr } from "../lines";
import { MemoryFightCard } from "../MemoryFightCard";
import { ARCADE_STRINGS } from "../strings";
import { KeyHint, Panel, WaitingCard } from "./fx";

type Pair<T> = [T, T];
type Triple = [string, string, string];
type HistoryRec = {
  round: number;
  promptIds: Triple | null;
  answer: Pair<Envelope>;
  mark: Pair<Envelope>;
};
type RwPublic = {
  round: number;
  phase: "answer" | "reveal" | "mark" | "deeper" | "done";
  deck: "in" | "us" | "mixed";
  promptIds: Triple | null;
  tenderPending: boolean;
  sealed: { answer: Pair<boolean>; mark: Pair<boolean>; deeper: Pair<boolean> };
  history: HistoryRec[];
  finished: boolean;
  reported: Pair<{ round: number; scores: Pair<number> } | null>;
};
type Envs = { answer?: Envelope | null; mark?: Envelope | null; deeper?: Envelope | null };
type Mark = "same" | "close" | "never";

const MARK_COPY: Record<Mark, CopyId> = {
  same: "CP-GAME-rw_mark_same",
  close: "CP-GAME-rw_mark_close",
  never: "CP-GAME-rw_mark_never",
};
const RESULT_COPY: Record<rememberWhen.PairResult, CopyId> = {
  in_sync: "CP-GAME-rw_in_sync",
  close_enough: "CP-GAME-rw_close",
  memory_fight: "CP-GAME-rw_fight",
};

function usePromptTexts(ids: Triple | null): Triple | null {
  const { lang } = useT();
  if (!ids) return null;
  return ids.map((id) => {
    const it = deckItem(id);
    return it ? textFor(it, lang) : id;
  }) as Triple;
}

/** Round-4 (Tender) ids from both decrypted "Go deeper?" answers. */
function useTenderIds(adapter: GameAdapter, pub: RwPublic): { ids: Triple | null; ready: boolean } {
  const me = adapter.view.yourSeat;
  const them = me === 0 ? 1 : 0;
  const yours = adapter.view.yours as Envs;
  const theirs = (adapter.view.theirs ?? {}) as Envs;
  const a = useOpened(
    adapter,
    pub.round === 4 ? yours.deeper : null,
    "deeper",
    3,
    me,
    DeeperPayload,
  );
  const b = useOpened(
    adapter,
    pub.round === 4 ? theirs.deeper : null,
    "deeper",
    3,
    them,
    DeeperPayload,
  );
  if (pub.round !== 4) return { ids: pub.promptIds, ready: true };
  if (!a.value || !b.value) return { ids: null, ready: false };
  return {
    ids: rememberWhen.promptIdsFor(
      adapter.view.seed,
      4,
      rememberWhen.deeperYes(a.value, b.value),
      pub.deck,
    ),
    ready: true,
  };
}

// ---------- one completed round ----------

type RoundData = {
  prompts: Triple;
  mine: AnswerPayload;
  theirs: AnswerPayload;
  myMarks: MarkPayload;
  theirMarks: MarkPayload;
  result: rememberWhen.RwRoundResult;
};

function useRoundData(
  adapter: GameAdapter,
  rec: HistoryRec | undefined,
  tenderIds: Triple | null,
): RoundData | null {
  const me = adapter.view.yourSeat;
  const them = me === 0 ? 1 : 0;
  const r = rec?.round ?? 0;
  const mine = useOpened(adapter, rec?.answer[me], "answer", r, me, AnswerPayload);
  const theirs = useOpened(adapter, rec?.answer[them], "answer", r, them, AnswerPayload);
  const myMarks = useOpened(adapter, rec?.mark[me], "mark", r, me, MarkPayload);
  const theirMarks = useOpened(adapter, rec?.mark[them], "mark", r, them, MarkPayload);
  const prompts = usePromptTexts(rec ? (rec.promptIds ?? tenderIds) : null);
  if (!rec || !prompts || !mine.value || !theirs.value || !myMarks.value || !theirMarks.value)
    return null;
  return {
    prompts,
    mine: mine.value,
    theirs: theirs.value,
    myMarks: myMarks.value,
    theirMarks: theirMarks.value,
    result: rememberWhen.roundResult(myMarks.value, theirMarks.value),
  };
}

function resultLine(inSync: number, lang: string, t: ReturnType<typeof useT>["t"]): string {
  const n = Math.max(0, Math.min(3, inSync)) as 0 | 1 | 2 | 3;
  const line = lang === "en" ? rememberWhen.RW_RESULT_LINES[n] : t(`CP-GAME-rw_${n}`);
  // the deck's lines end in an emoji here and there; on the J-card it would read as an icon (brief §8.9)
  return line.replace(/\s*\p{Extended_Pictographic}\uFE0F?/gu, "").trim();
}

function RoundResult({
  data,
  round,
  adapter,
}: {
  data: RoundData;
  round: number;
  adapter: GameAdapter;
}) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const name = themName(adapter.view);
  return (
    <Panel
      title={`${ft("roundN", { n: round })} · ${resultLine(data.result.inSync, lang, t)}`}
      titleId={`rw-result-${round}`}
    >
      <ol className="flex flex-col gap-4">
        {data.prompts.map((p, i) => {
          const res = data.result.pairs[i] ?? "close_enough";
          return (
            <li key={i} className="flex flex-col gap-2">
              <p className="text-base font-semibold text-ink" {...langAttr(lang)}>
                <span aria-hidden="true" className="mr-1 tabular-nums text-ink-soft">
                  {i + 1}.
                </span>
                {p}
              </p>
              <Track
                side="A"
                who={ft("you")}
                mark={t(MARK_COPY[data.myMarks.marks[i] ?? "close"])}
                answer={data.mine.answers[i] ?? ""}
              />
              <Track
                side="B"
                who={name}
                mark={t(MARK_COPY[data.theirMarks.marks[i] ?? "close"])}
                answer={data.theirs.answers[i] ?? ""}
              />
              {res !== "memory_fight" ? (
                <p
                  className={cx(
                    "font-spine text-sm",
                    res === "in_sync" ? "text-stamp-blue" : "text-ink-soft",
                  )}
                >
                  {t(RESULT_COPY[res])}
                </p>
              ) : null}
              {res === "memory_fight" ? (
                <MemoryFightCard
                  prompt={p}
                  mine={data.mine.answers[i] ?? ""}
                  theirs={data.theirs.answers[i] ?? ""}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** One answer as a track on the J-card: side, who, their mark, then the answer in handwriting. */
function Track({
  side,
  who,
  mark,
  answer,
}: {
  side: "A" | "B";
  who: string;
  mark: string;
  answer: string;
}) {
  return (
    <p className="grid grid-cols-[2ch_minmax(0,1fr)] gap-x-2 border-l-0 text-ink">
      <span aria-hidden="true" className="font-spine text-sm leading-7 text-ink-soft">
        {side}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-ink-soft">
          {who} · {mark}
        </span>
        <span className="block break-words font-hand text-hand text-ink">{answer}</span>
      </span>
    </p>
  );
}

// ---------- answer ----------

function AnswerStep({
  adapter,
  round,
  prompts,
}: {
  adapter: GameAdapter;
  round: number;
  prompts: Triple;
}) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const uid = useId();
  const [answers, setAnswers] = useState<Triple>(["", "", ""]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seal = async () => {
    const parsed = AnswerPayload.safeParse({ answers: answers.map((a) => a.trim()) });
    if (!parsed.success) {
      setError(ft("errAnswers"));
      return;
    }
    setBusy(true);
    setError(null);
    const r = await adapter.seal("answer", round, parsed.data);
    setBusy(false);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
  };
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void seal();
      }}
    >
      {round === 4 ? <p className="font-hand text-hand text-lantern">{ft("tender")}</p> : null}
      <JCard title={`${ft("roundN", { n: round })} · Remember When`} className="max-w-none">
        {prompts.map((p, i) => (
          <div key={i} className="flex flex-col gap-1">
            <label
              htmlFor={`${uid}-a${i}`}
              className="block text-base font-semibold text-ink"
              {...langAttr(lang)}
            >
              {p}
            </label>
            <textarea
              id={`${uid}-a${i}`}
              rows={2}
              maxLength={140}
              value={answers[i]}
              aria-describedby={`${uid}-help`}
              onChange={(e) =>
                setAnswers((xs) => xs.map((x, j) => (j === i ? e.target.value : x)) as Triple)
              }
              className="w-full resize-none border-0 border-b-2 border-ink-soft/50 bg-transparent px-1 py-1 font-hand text-hand text-ink"
              data-testid={`rw-answer-${i}`}
            />
          </div>
        ))}
      </JCard>
      <p id={`${uid}-help`} className="text-sm text-bone-dim">
        {ft("answerHelp")}
      </p>
      <p aria-live="assertive" className="min-h-5 text-sm text-lantern">
        {error}
      </p>
      <PrimaryButton type="submit" block busy={busy} data-testid="rw-seal">
        {t("CP-GAME-02")}
      </PrimaryButton>
    </form>
  );
}

// ---------- reveal + mark ----------

function MarkStep({
  adapter,
  round,
  prompts,
  mine,
  theirs,
}: {
  adapter: GameAdapter;
  round: number;
  prompts: Triple;
  mine: AnswerPayload;
  theirs: AnswerPayload;
}) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const uid = useId();
  const [marks, setMarks] = useState<Array<Mark | null>>([null, null, null]);
  const [focus, setFocus] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = themName(adapter.view);

  const setMark = (i: number, m: Mark) => setMarks((xs) => xs.map((x, j) => (j === i ? m : x)));

  const seal = useCallback(async () => {
    const parsed = MarkPayload.safeParse({ marks });
    if (!parsed.success) {
      setError(ft("errMarks"));
      return;
    }
    setBusy(true);
    setError(null);
    const r = await adapter.seal("mark", round, parsed.data);
    setBusy(false);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
  }, [marks, adapter, round, ft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.activeElement?.closest("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      const m: Mark | null = k === "s" ? "same" : k === "c" ? "close" : k === "n" ? "never" : null;
      if (m) {
        e.preventDefault();
        setMarks((xs) => xs.map((x, j) => (j === focus ? m : x)));
        setFocus((f) => Math.min(2, f + 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl text-bone">{ft("markTitle")}</h2>
        <KeyHint>{ft("markHelp")}</KeyHint>
      </div>
      {prompts.map((p, i) => (
        <fieldset
          key={i}
          onFocus={() => setFocus(i)}
          className={cx(
            "paper-card on-paper flex flex-col gap-2 px-4 py-3",
            focus === i && "outline-2 outline-offset-2 outline-lantern/70",
          )}
        >
          <legend className="sr-only">{p}</legend>
          <p className="text-base font-semibold text-ink" aria-hidden="true" {...langAttr(lang)}>
            <span className="mr-1 tabular-nums text-ink-soft">{i + 1}.</span>
            {p}
          </p>
          <div className="grid gap-1 sm:grid-cols-2 sm:gap-3">
            <p className="grid grid-cols-[2ch_minmax(0,1fr)] gap-x-2">
              <span aria-hidden="true" className="font-spine text-sm leading-7 text-ink-soft">
                A
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-ink-soft">{ft("you")}</span>
                <span
                  className="block break-words font-hand text-hand text-ink"
                  data-testid={`rw-mine-${i}`}
                >
                  {mine.answers[i]}
                </span>
              </span>
            </p>
            <p className="grid grid-cols-[2ch_minmax(0,1fr)] gap-x-2">
              <span aria-hidden="true" className="font-spine text-sm leading-7 text-ink-soft">
                B
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-ink-soft">{name}</span>
                <span
                  className="block break-words font-hand text-hand text-ink"
                  data-testid={`rw-theirs-${i}`}
                >
                  {theirs.answers[i]}
                </span>
              </span>
            </p>
          </div>
          <div role="radiogroup" aria-label={p} className="mt-2 grid grid-cols-3 gap-2">
            {(["same", "close", "never"] as const).map((m) => (
              <label
                key={m}
                className={cx(
                  "flex min-h-11 cursor-pointer items-center justify-center rounded-[3px] border-2 px-2 text-center text-sm font-semibold transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink",
                  marks[i] === m
                    ? "border-ink bg-ink text-paper"
                    : "border-ink-soft/50 text-ink hover-fine:border-ink",
                )}
              >
                <input
                  type="radio"
                  className="sr-only"
                  name={`${uid}-m${i}`}
                  checked={marks[i] === m}
                  onChange={() => setMark(i, m)}
                />
                {t(MARK_COPY[m])}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <p aria-live="assertive" className="min-h-5 text-sm text-lantern">
        {error}
      </p>
      <PrimaryButton block busy={busy} onClick={() => void seal()} data-testid="rw-seal-marks">
        {t("CP-GAME-02")}
      </PrimaryButton>
    </div>
  );
}

// ---------- the case ----------

/**
 * When the game is finished the J-card folds shut into its case (400 ms after it lands; Calm: instantly). The title
 * stays on the spine; "Open the case" unfolds it to read every track.
 */
function TapeCase({
  title,
  total,
  tracks,
}: {
  title: string;
  total: string | null;
  tracks: { n: number; side: "A" | "B"; title: string }[];
}) {
  const ft = useFeatureT(ARCADE_STRINGS);
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setFolded(true), 900);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="flex flex-wrap items-start gap-4">
      <JCard
        title={title}
        titleId="rw-case-title"
        tracks={tracks}
        folded={folded}
        sideLabel={(s) => ft("sideLabel", { s })}
        className={folded ? "max-h-64 !max-w-14 overflow-hidden" : "max-w-md"}
      />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        {total ? <p className="font-hand text-hand text-lantern">{total}</p> : null}
        <button
          type="button"
          aria-expanded={!folded}
          aria-controls="rw-case-title"
          onClick={() => setFolded((f) => !f)}
          className="key key-ghost min-h-11 normal-case tracking-normal"
        >
          {folded ? ft("caseOpen") : ft("caseFold")}
        </button>
      </div>
    </div>
  );
}

// ---------- board ----------

export function RememberWhenBoard({ adapter }: { adapter: GameAdapter }) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const pub = view.public as unknown as RwPublic;
  const me = view.yourSeat;
  const them = me === 0 ? 1 : 0;
  const yours = view.yours as Envs;
  const theirs = (view.theirs ?? {}) as Envs;
  const name = themName(view);
  const waiting = t("CP-GAME-03", { handle: name });
  const active = view.status === "active";

  const tender = useTenderIds(adapter, pub);
  const prompts = usePromptTexts(tender.ids);
  const hist = pub.history ?? [];
  const r1 = useRoundData(adapter, hist[0], null);
  const r2 = useRoundData(adapter, hist[1], null);
  const r3 = useRoundData(adapter, hist[2], null);
  const r4 = useRoundData(adapter, hist[3], tender.ids);
  const rounds = [r1, r2, r3, r4].slice(0, hist.length);
  const allOpen = rounds.every(Boolean);
  const inSyncTotal = rounds.reduce((n, r) => n + (r?.result.inSync ?? 0), 0);

  const myAnswer = useOpened(adapter, yours.answer, "answer", pub.round, me, AnswerPayload);
  const theirAnswer = useOpened(adapter, theirs.answer, "answer", pub.round, them, AnswerPayload);

  // the result of the round that just ended stays up until "Next round"
  const [seenRound, setSeenRound] = useState(0);
  const lastRec = hist[hist.length - 1];
  const lastData = rounds[rounds.length - 1] ?? null;
  const showLast =
    pub.phase === "answer" &&
    lastRec !== undefined &&
    lastRec.round === pub.round - 1 &&
    seenRound < pub.round;

  // deeper phase: report the 3-round score once (decision #27; scores only)
  const sent = useRef<string | null>(null);
  const reported = pub.reported?.[me]?.round === pub.round;
  useEffect(() => {
    if (pub.phase !== "deeper" || !active || reported || !allOpen || hist.length !== 3) return;
    const k = `${view.roomId}|deeper`;
    if (sent.current === k) return;
    sent.current = k;
    void adapter.send({ type: "result", summary: { scores: [inSyncTotal, inSyncTotal] } });
  }, [pub.phase, active, reported, allOpen, hist.length, view.roomId, adapter, inSyncTotal]);

  const [busy, setBusy] = useState<string | null>(null);
  const act = async (
    k: string,
    fn: () => Promise<{ ok: boolean; silent?: boolean; message?: string }>,
  ) => {
    setBusy(k);
    const r = await fn();
    setBusy(null);
    if (!r.ok && !r.silent) toast.error(r.message || ft("errorGeneric"));
  };

  let body: ReactNode = null;
  if (pub.phase === "answer") {
    if (showLast && lastData && lastRec) {
      body = (
        <div className="flex flex-col gap-3">
          <RoundResult data={lastData} round={lastRec.round} adapter={adapter} />
          <PrimaryButton block onClick={() => setSeenRound(pub.round)}>
            {ft("nextRound")}
          </PrimaryButton>
        </div>
      );
    } else if (pub.round === 4 && tender.ready && !tender.ids) {
      body = (
        <div className="flex flex-col gap-3">
          <p className="measure text-base text-bone">{ft("deeperNo")}</p>
          {active ? (
            <PrimaryButton
              busy={busy === "finish"}
              onClick={() => void act("finish", () => adapter.send({ type: "finish" }))}
            >
              {ft("finish")}
            </PrimaryButton>
          ) : null}
        </div>
      );
    } else if (!prompts) {
      body = (
        <p role="status" className="text-bone-dim">
          {ft("unsealing")}
        </p>
      );
    } else if (!pub.sealed.answer[me]) {
      body = active ? (
        <AnswerStep
          key={`${view.roomId}|${pub.round}`}
          adapter={adapter}
          round={pub.round}
          prompts={prompts}
        />
      ) : null;
    } else {
      body = <WaitingCard text={waiting} />;
    }
  } else if (pub.phase === "reveal" || pub.phase === "mark") {
    if (pub.sealed.mark[me]) body = <WaitingCard text={waiting} />;
    else if (!prompts || !myAnswer.value || !theirAnswer.value)
      body = (
        <p role="status" className="text-bone-dim">
          {ft("unsealing")}
        </p>
      );
    else
      body = (
        <MarkStep
          key={`${view.roomId}|${pub.round}`}
          adapter={adapter}
          round={pub.round}
          prompts={prompts}
          mine={myAnswer.value}
          theirs={theirAnswer.value}
        />
      );
  } else if (pub.phase === "deeper") {
    body = (
      <div className="flex flex-col gap-3">
        {lastData && lastRec ? (
          <RoundResult data={lastData} round={lastRec.round} adapter={adapter} />
        ) : null}
        {allOpen ? (
          <p className="font-hand text-hand text-lantern">
            {ft("totalSync", { n: inSyncTotal, m: hist.length * 3 })}
          </p>
        ) : null}
        {pub.sealed.deeper[me] ? (
          <WaitingCard text={waiting} />
        ) : active ? (
          <Panel title={t("CP-GAME-rw_go_deeper")} titleId="rw-deeper">
            <p className="measure mb-3 text-base text-ink-soft">{ft("deeperBody")}</p>
            <div className="flex flex-col gap-2 md:flex-row">
              <PrimaryButton
                busy={busy === "yes"}
                onClick={() =>
                  void act("yes", () =>
                    adapter.seal("deeper", pub.round, DeeperPayload.parse({ deeper: true })),
                  )
                }
              >
                {ft("yes")}
              </PrimaryButton>
              <GhostButton
                busy={busy === "no"}
                onClick={() =>
                  void act("no", () =>
                    adapter.seal("deeper", pub.round, DeeperPayload.parse({ deeper: false })),
                  )
                }
              >
                {ft("notThisTime")}
              </GhostButton>
            </div>
          </Panel>
        ) : null}
      </div>
    );
  }

  const done = pub.finished || view.status === "finished";
  return (
    <div className="flex flex-col gap-3">
      <p className="font-spine text-sm text-bone-dim">
        {ft("roundN", { n: pub.round })} <span aria-hidden="true">·</span> {pub.phase}
      </p>
      {adapter.botLine ? (
        <p className="text-base text-bone-dim" {...langAttr(lang)}>
          {adapter.botLine}
        </p>
      ) : null}
      {done ? (
        <div className="flex flex-col gap-4">
          <TapeCase
            title={ft("finalTitle")}
            total={allOpen ? ft("totalSync", { n: inSyncTotal, m: hist.length * 3 }) : null}
            tracks={rounds.flatMap((r, ri) =>
              r
                ? r.prompts.map((p, i) => ({
                    n: ri * 3 + i + 1,
                    side: (ri < 2 ? "A" : "B") as "A" | "B",
                    title: `${p} · ${t(RESULT_COPY[r.result.pairs[i] ?? "close_enough"])}`,
                  }))
                : [],
            )}
          />
          {rounds.map((r, i) =>
            r && hist[i] ? (
              <RoundResult key={i} data={r} round={hist[i].round} adapter={adapter} />
            ) : null,
          )}
        </div>
      ) : (
        // reveal → mark is one screen: the other side sealing their marks must not remount yours
        <RewindTransition
          transitionKey={`${pub.round}|${pub.phase === "reveal" ? "mark" : pub.phase}|${showLast ? 1 : 0}`}
          withSound={pub.phase === "reveal" || pub.phase === "mark"}
        >
          <div>{body}</div>
        </RewindTransition>
      )}
    </div>
  );
}
