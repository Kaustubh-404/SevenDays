"use client";
// /demo chapter 4 (ui-brief §6 /curse 3, FR-AI-010, FR-PRIV-008, spec decisions #64–#65): three openers on MessageSlips
// (the slips are the selector: one radiogroup, no duplicate chip row), `{friend}` a hand-ruled blank with the name
// written back in on this device. The privacy proof is a Receipt, "WHAT LEFT YOUR BROWSER", built by receiptLines()
// from the request alone (the name line is always the blank), with the raw request one tap away (open by default on a
// laptop). Not live → the cached openers, headed by an OFFLINE DRAFTS sticker (only when true). "Use this one" is
// pinned in the thumb zone on phones.
import { useEffect, useRef, useState } from "react";
import type { DraftRequest, Opener } from "@sd/contracts";
import { LANG_LABEL, type CopyId } from "@sd/copy";
import { draftPayloadPreview } from "@sd/privacy";
import { MessageSlip, Receipt, receiptLines, Sticker } from "@/components/objects";
import { PrimaryButton } from "@/components/shared";
import { useT, useFeatureT } from "@/lib/i18n";
import { CURSE_STRINGS } from "@/features/curse/strings";
import { demoStrings } from "./strings";

export type DraftState =
  | { status: "idle" }
  | { status: "loading"; payload: DraftRequest; sent: boolean }
  | {
      status: "ready";
      payload: DraftRequest;
      sent: boolean;
      openers: readonly Opener[];
      cached: boolean;
      notice: string | null;
    };

const TONE_ID: Record<Opener["tone"], CopyId> = {
  warm: "CP-AI-tone_warm",
  funny: "CP-AI-tone_funny",
  nostalgic: "CP-AI-tone_nostalgic",
};

export function PayloadReceipt({
  payload,
  sent,
  cached,
  rawOpen,
}: {
  payload: DraftRequest;
  sent: boolean;
  cached: boolean;
  rawOpen: boolean;
}) {
  const { t } = useT();
  const ft = useFeatureT(demoStrings);
  const ct = useFeatureT(CURSE_STRINGS);
  return (
    <Receipt
      testId="payload-preview"
      title={ft("receipt_title")}
      header={
        cached ? (
          <span data-testid="cached-badge">
            <Sticker kind="offline">{ct("receipt_offline")}</Sticker>
          </span>
        ) : undefined
      }
      lines={receiptLines(payload, {
        language: ct("receipt_language"),
        tone: ct("receipt_tone"),
        memory: ct("receipt_memory"),
        name: ct("receipt_name"),
        noMemory: ct("receipt_none"),
        langValue: LANG_LABEL,
        toneValue: {
          warm: t(TONE_ID.warm),
          funny: t(TONE_ID.funny),
          nostalgic: t(TONE_ID.nostalgic),
        },
      })}
      blankLabel={t("CP-PRIV-demo_lock")}
      rawLabel={ct("receipt_raw")}
      rawOpen={rawOpen}
      raw={
        <pre
          tabIndex={0}
          aria-label={ct("receipt_raw")}
          className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-4 text-ink"
        >
          {draftPayloadPreview(payload)}
        </pre>
      }
      footer={sent ? ft("payload_note") : ft("payload_not_sent")}
      className="mx-auto"
    />
  );
}

export function DraftsBeat({
  state,
  name,
  selected,
  onSelect,
  onUse,
  laptop,
}: {
  state: DraftState;
  name: string;
  selected: number;
  onSelect: (i: number) => void;
  onUse: () => void;
  laptop: boolean;
}) {
  const { t } = useT();
  const ft = useFeatureT(demoStrings);
  const ct = useFeatureT(CURSE_STRINGS);
  const ready = state.status === "ready";
  const useBtn = useRef<HTMLButtonElement>(null);
  // The raw request is open by default on a laptop (brief §6), one tap away on a phone. Fixed at mount.
  const [rawOpen] = useState(laptop);
  useEffect(() => {
    if (ready) useBtn.current?.focus({ preventScroll: true });
  }, [ready]);
  if (state.status === "idle") return null;
  return (
    <section
      aria-labelledby="demo-drafts-title"
      className="mx-auto grid w-full max-w-3xl gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,272px)] lg:items-start"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <h2 id="demo-drafts-title" className="text-2xl text-bone">
          {t("CP-AI-01")}
        </h2>
        <div aria-live="polite" aria-busy={!ready} className="flex flex-col gap-3">
          {!ready ? (
            <p className="text-lg text-bone-dim">{ft("drafting")}</p>
          ) : (
            <div
              role="radiogroup"
              aria-labelledby="demo-drafts-title"
              className="flex flex-col gap-3"
            >
              {state.openers.map((o, i) => (
                <MessageSlip
                  key={o.id + i}
                  testId="draft-card"
                  name="demo-opener"
                  index={i}
                  text={o.text}
                  selected={selected === i}
                  onSelect={() => onSelect(i)}
                  friendLabel={ct("draft_friend_pill")}
                  friendName={name}
                  meta={
                    <span className="normal-case tracking-normal">{`${LANG_LABEL[o.language]} · ${t(TONE_ID[o.tone])}`}</span>
                  }
                  lang={o.language === "hi" ? "hi" : undefined}
                />
              ))}
            </div>
          )}
          {ready && state.notice ? (
            <p role="alert" className="text-sm text-lantern">
              {state.notice}
            </p>
          ) : null}
          {ready ? <p className="text-sm text-bone-dim">{ft("reinserted", { name })}</p> : null}
        </div>
        {/* The thumb zone on phones: one pinned commit, above the screener's Next dock. */}
        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 lg:static">
          <PrimaryButton ref={useBtn} onClick={onUse} disabled={!ready} block>
            {ft("use_draft")}
          </PrimaryButton>
        </div>
      </div>
      <PayloadReceipt
        payload={state.payload}
        sent={state.sent}
        cached={ready && state.cached}
        rawOpen={rawOpen}
      />
    </section>
  );
}
