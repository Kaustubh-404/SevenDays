"use client";
// /demo chapters 1–3 (ui-brief §5 H1, §6 /demo; spec decision #65).
// - ColdOpen: the real TapePlayer (H1). No timer runs before INSERT TAPE. The chapter moves on when the captions end
//   (onEnded) or at once on SKIP. After the captions a visible 3 s countdown runs with a Pause key (WCAG 2.2.1); Next
//   is always there too. INSERT TAPE is focused on arrival so a keyboard visitor can press Enter, then Tab to SKIP.
// - RulesBeat: the rules on a RentalSlip; "Accept the tape" is a StampBox (RENTED · DUE {date} lands, then the ghost).
// - GhostBeat: the name is written ON a blank cassette label (BlankLabel), with the "stays in this browser" padlock
//   sticker inside the field; the memory chips; Draft.
import { useEffect, useRef, useState } from "react";
import { DEMO_MEMORY } from "@sd/copy";
import { BLANK_LABEL_INPUT, BlankLabel, RentalSlip, StampBox, Sticker } from "@/components/objects";
import { TapePlayer, type TapeCaption } from "@/components/tape/TapePlayer";
import { Chip, PrimaryButton } from "@/components/shared";
import { Icon } from "@/components/shared/Icon";
import { H1_CAPTION_AT } from "@/lib/fx/timelines/h1";
import { useT, useFeatureT } from "@/lib/i18n";
import { CURSE_STRINGS } from "@/features/curse/strings";
import { demoStrings } from "./strings";

/** The countdown after the captions end (s). Pausable; Next skips it. */
export const COLD_COUNTDOWN_S = 3;

export function ColdOpen({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const ft = useFeatureT(demoStrings);
  const ct = useFeatureT(CURSE_STRINGS);
  const box = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  // Focus INSERT TAPE on arrival (the demo is a guided film; one key starts it).
  useEffect(() => {
    const id = window.setTimeout(() => {
      const key = box.current?.querySelector<HTMLButtonElement>(
        '[data-phase="preview"] button.key-lantern',
      );
      key?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // The countdown: only after the captions ended, only while not paused.
  useEffect(() => {
    if (left === null || paused) return;
    if (left <= 0) {
      done.current();
      return;
    }
    const id = window.setTimeout(() => setLeft((n) => (n === null ? n : n - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [left, paused]);

  const captions: TapeCaption[] = [
    { atMs: H1_CAPTION_AT[0], text: t("CP-TAPE-02") },
    { atMs: H1_CAPTION_AT[1], text: t("CP-TAPE-03") },
    { atMs: H1_CAPTION_AT[2], text: t("CP-TAPE-04") },
    { atMs: H1_CAPTION_AT[3], text: t("CP-TAPE-caption_promise") },
  ];

  return (
    <div ref={box} className="flex w-full flex-col items-center gap-3">
      <div
        className="w-full min-w-[232px] max-w-[min(100%,400px,calc((100dvh-var(--demo-chrome,320px))*0.8))]"
        data-testid="demo-tape"
      >
        <TapePlayer
          vcrClockLabel={ct("vcr_clock_sr", { d: 7, h: 0, m: 0 })}
          vcrCopiesTitle={ct("vcr_copies")}
          vcrCopiesLabel={ct("vcr_copies_sr", { n: 0 })}
          counter={1}
          captions={captions}
          insertLabel={t("CP-TAPE-01")}
          cassetteLabel={ct("tape_label")}
          cassetteSubLabel={ct("tape_sublabel")}
          passedPre={ct("tape_passed_pre")}
          passedPost={ct("tape_passed_post")}
          passedPostOne={ct("tape_passed_post_one")}
          skipLabel={ct("tape_skip")}
          captionsLabel={ct("tape_captions")}
          dayLabel={ct("tape_day")}
          fromLabel={ct("tape_from")}
          onEnded={() => setLeft(COLD_COUNTDOWN_S)}
          onSkip={() => done.current()}
        />
      </div>
      {left !== null ? (
        <div
          className="flex w-full max-w-[400px] items-center justify-between gap-3"
          data-testid="demo-countdown"
        >
          <p role="status" className="text-base text-bone">
            {paused ? ft("countdown_paused") : ft("countdown", { n: Math.max(0, left) })}
          </p>
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="key key-ghost min-h-11 shrink-0 px-4 text-sm"
          >
            <Icon name={paused ? "tr-play" : "tr-pause"} className="size-5" />
            {paused ? ft("resume") : ft("pause")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

const DAY_MS = 86_400_000;
function dueDate(now: number, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
      day: "numeric",
      month: "short",
    })
      .format(new Date(now + 7 * DAY_MS))
      .toUpperCase();
  } catch {
    return "";
  }
}

export function RulesBeat({ onAccept }: { onAccept: () => void }) {
  const { t, lang } = useT();
  const ft = useFeatureT(demoStrings);
  const ct = useFeatureT(CURSE_STRINGS);
  const [due] = useState(() => dueDate(Date.now(), lang));
  const accepted = useRef(false);
  return (
    <RentalSlip
      enter
      seed="demo-rules"
      titleId="demo-rules-slip"
      title={ct("tape_slip_title")}
      className="mx-auto md:max-w-lg"
      stamps={
        <StampBox
          autoFocus
          block
          stamp={ct("tape_stamp_rented", { date: due })}
          onClick={() => {
            if (accepted.current) return;
            accepted.current = true;
            // Let the stamp land (120 ms) before the next chapter replaces the slip.
            const calm = document.documentElement.classList.contains("calm");
            window.setTimeout(onAccept, calm ? 160 : 320);
          }}
        >
          {t("CP-TAPE-09")}
        </StampBox>
      }
    >
      <h2 id="demo-rules-title" className="text-2xl text-ink">
        {ct("tape_rules_title")}
      </h2>
      <ol className="flex list-none flex-col gap-3">
        {(["CP-TAPE-05", "CP-TAPE-06", "CP-TAPE-07"] as const).map((id, i) => (
          <li key={id} className="flex gap-3">
            <span aria-hidden="true" className="font-spine text-lg leading-7 text-stamp-blue">
              {i + 1}.
            </span>
            <span className="measure text-base text-ink">{t(id)}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm leading-5 text-ink-soft">{ft("age_line")}</p>
    </RentalSlip>
  );
}

export const MEMORY_CHIPS = (
  ft: (k: "memory_chip_2" | "memory_chip_3" | "memory_chip_4") => string,
) => [DEMO_MEMORY, ft("memory_chip_2"), ft("memory_chip_3"), ft("memory_chip_4")];

export function GhostBeat({
  name,
  onName,
  memory,
  onMemory,
  onDraft,
  busy,
}: {
  name: string;
  onName: (v: string) => void;
  memory: string;
  onMemory: (v: string) => void;
  onDraft: () => void;
  busy: boolean;
}) {
  const { t } = useT();
  const ft = useFeatureT(demoStrings);
  const chips = MEMORY_CHIPS(ft);
  return (
    <section
      aria-labelledby="demo-ghost-title"
      className="mx-auto flex w-full max-w-xl flex-col gap-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="demo-ghost-title" className="text-2xl text-bone">
          {t("CP-CURSE-04")}
        </h2>
        <p className="text-base text-bone-dim">{t("CP-SAFE-pick_drifted")}</p>
      </div>
      <BlankLabel
        heading={<label htmlFor="demo-ghost-name">{ft("ghost_label")}</label>}
        aside={
          <Sticker kind="custom" ink="ink" seed="demo-lock">
            <span id="demo-ghost-lock" className="inline-flex items-center gap-1.5">
              <Icon name="lock" className="size-4" />
              {t("CP-PRIV-demo_lock")}
            </span>
          </Sticker>
        }
      >
        <input
          id="demo-ghost-name"
          value={name}
          onChange={(e) => onName(e.target.value)}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          aria-describedby="demo-ghost-lock demo-ghost-hint"
          className={`${BLANK_LABEL_INPUT} text-2xl`}
        />
      </BlankLabel>
      <p id="demo-ghost-hint" className="-mt-2 text-sm text-bone-dim">
        {ft("ghost_hint")}
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-bone">{t("CP-CURSE-06")}</legend>
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <Chip key={c} selected={memory === c} onClick={() => onMemory(memory === c ? "" : c)}>
              {c}
            </Chip>
          ))}
        </div>
      </fieldset>
      <PrimaryButton autoFocus onClick={onDraft} busy={busy} block>
        {ft("draft_btn")}
      </PrimaryButton>
    </section>
  );
}
