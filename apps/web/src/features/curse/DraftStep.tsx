"use client";
// Step 3 — draft (§17.2.4, §10.5.2, §14, FR-AI-001…008, FR-PRIV-008). The request is built and redacted on the
// device (@sd/privacy) and shown BEFORE it is sent on a Receipt, "WHAT LEFT YOUR PHONE" (objects/Receipt, built by
// receiptLines() from that request alone; the name slot is always the blank), with the raw JSON one tap away. The
// three openers are MessageSlips in a radiogroup (the slips are the selector); `{friend}` is the hand-ruled blank with
// the first name written on it on this device. Tone is a SlideSwitch (SP warm / LP funny / EP nostalgic, named by the
// tone word), the language a 3-way switch; "Use this one" is pinned in the thumb zone. After 15 s (or offline / on
// error) the local template deck takes over, labelled honestly with an OFFLINE DRAFTS sticker on the receipt.
import { RefreshCw } from "@/components/shared/icons";
import { useMemo, useRef, useState } from "react";
import { MessageSlip, Receipt, receiptLines, SlideSwitch, Sticker } from "@/components/objects";
import {
  GAPS,
  HOW_WE_KNEW,
  type DraftResponse,
  type DraftTone,
  type Lang,
  type Opener,
} from "@sd/contracts";
import { LANG_LABEL, templatesFor, type CopyId } from "@sd/copy";
import { buildDraftPayload, draftPayloadPreview, firstNameOf, restoreOpener } from "@sd/privacy";
import { Chip, GhostButton, PrimaryButton } from "@/components/shared";
import { api } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { StepHeader, type DraftState, type FlowCtx, type Gap, type HowWeKnew } from "./flow";
import { CURSE_STRINGS, type CurseKey } from "./strings";
import { StatusLine, useErrorText } from "./ui";

const TONES: readonly DraftTone[] = ["warm", "funny", "nostalgic"];
/** The VCR speed printed for each tone (brief §3 SlideSwitch: SP = warm, LP = funny, EP = the third). */
const TONE_SPEED: Record<DraftTone, string> = { warm: "SP", funny: "LP", nostalgic: "EP" };
const LANG_SHORT: Record<Lang, string> = { en: "EN", hinglish: "Hinglish", hi: "हिन्दी" };
const HOW_KEY: Record<HowWeKnew, CurseKey> = {
  school: "how_school",
  college: "how_college",
  work: "how_work",
  neighbour: "how_neighbour",
  family: "how_family",
  hostel: "how_hostel",
  other: "how_other",
};
const GAP_KEY: Record<Gap, CurseKey> = {
  "<1y": "gap_lt1",
  "1-3y": "gap_1_3",
  "3-10y": "gap_3_10",
  "10y+": "gap_10",
};
const TONE_ID: Record<DraftTone, CopyId> = {
  warm: "CP-AI-tone_warm",
  funny: "CP-AI-tone_funny",
  nostalgic: "CP-AI-tone_nostalgic",
};
const SOURCE_ID: Record<Opener["source"], CopyId> = {
  ai: "CP-AI-badge_ai",
  template: "CP-AI-04",
  mock: "CP-AI-badge_mock",
  cached: "CP-AI-06",
};

/**
 * §0.2 rule 1 (the more private choice): @sd/privacy swaps name tokens of 3+ letters for {friend} (§14.3); a 2-letter
 * first name ("Al", "Jo") would otherwise reach the request. Swap those too, on the device, before redaction.
 */
function redactShortNameParts(memory: string, name: string): string {
  const parts = name
    .normalize("NFC")
    .split(/[^\p{L}\p{M}]+/u)
    .filter((p) => (p.match(/\p{L}/gu)?.length ?? 0) === 2);
  let out = memory.normalize("NFC");
  for (const p of parts) {
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(
      new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${esc}(?![\\p{L}\\p{M}\\p{N}])`, "giu"),
      "{friend}",
    );
  }
  return out;
}

export function DraftStep({
  ctx,
  draft,
  setDraft,
  candleOn,
  onPick,
  onBack,
}: {
  ctx: FlowCtx;
  draft: DraftState;
  setDraft: (d: DraftState) => void;
  candleOn: boolean;
  onPick: (text: string) => void;
  onBack: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const { node, ghost, labels } = ctx;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const firstName = ghost ? firstNameOf(ghost.name) : "";

  // The exact body of POST /api/draft (§14.2): chips + a redacted memory. No field for a name or number.
  const payload = useMemo(() => {
    if (!ghost) return null;
    try {
      return buildDraftPayload({
        nodeId: node.id,
        lang: draft.lang,
        vibe: draft.vibe,
        howWeKnew: draft.how,
        gap: draft.gap,
        ghost: { name: ghost.name, phone: ghost.phone ?? undefined },
        memory: ghost.memory ? redactShortNameParts(ghost.memory, ghost.name) : undefined,
        alsoRedact: [...labels.values()],
        includeCandleLink: candleOn,
      });
    } catch {
      return null;
    }
  }, [ghost, node.id, draft.lang, draft.vibe, draft.how, draft.gap, labels, candleOn]);

  const set = (patch: Partial<DraftState>) => setDraft({ ...draft, ...patch });

  function fallBackToTemplates(note: string, base: DraftState = draft) {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const openers: Opener[] = templatesFor(base.lang, base.vibe, 3, seed).map((x) => ({
      id: x.id,
      text: x.text,
      tone: x.tone,
      language: x.lang,
      source: "template",
    }));
    setPicked(0);
    setDraft({ ...base, openers, mode: "local", note });
  }

  // "Try other words" (CP-AI-03): a counter so a regenerate isn't served from the server's double-tap dedupe.
  const regenRef = useRef(0);
  async function write(regenerate = false) {
    if (!payload) return;
    if (regenerate) regenRef.current = Math.min(50, regenRef.current + 1);
    setBusy(true);
    setError(null);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      fallBackToTemplates(t("CP-OFFLINE-drafts"));
      setBusy(false);
      return;
    }
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, 15_000);
    const body = regenRef.current > 0 ? { ...payload, regen: regenRef.current } : payload;
    const r = await api.post<DraftResponse>("/api/draft", body, { signal: ctrl.signal });
    window.clearTimeout(timer);
    setBusy(false);
    if (r.ok) {
      setPicked(0);
      setDraft({
        ...draft,
        openers: r.data.openers,
        mode: r.data.mode,
        remaining: r.data.remainingThisHour,
        note: r.data.mode === "template" ? t("CP-ERR-ai_unavailable") : null,
      });
    } else if (r.code === "privacy_block" || r.code === "pii_detected") {
      // Nothing was sent. Say so plainly, then offer the local deck.
      setError(errorText(r));
      fallBackToTemplates(errorText(r));
    } else if (r.code === "rate_limited") {
      fallBackToTemplates(t("CP-ERR-05"), { ...draft, remaining: 0 });
    } else {
      if (r.code === "illegal_transition") void ctx.refresh();
      fallBackToTemplates(
        timedOut
          ? ft("draft_timeout")
          : r.code === "network"
            ? t("CP-OFFLINE-drafts")
            : ft("draft_failed"),
      );
    }
    window.setTimeout(() => resultsRef.current?.focus(), 0);
  }

  const offline = draft.openers !== null && (draft.mode === "local" || draft.mode === "template");
  const receipt = payload ? (
    <Receipt
      testId="payload-preview"
      title={ft("receipt_title")}
      header={offline ? <Sticker kind="offline">{ft("receipt_offline")}</Sticker> : undefined}
      lines={receiptLines(payload, {
        language: ft("receipt_language"),
        tone: ft("receipt_tone"),
        memory: ft("receipt_memory"),
        name: ft("receipt_name"),
        noMemory: ft("receipt_none"),
        langValue: LANG_LABEL,
        toneValue: {
          warm: t(TONE_ID.warm),
          funny: t(TONE_ID.funny),
          nostalgic: t(TONE_ID.nostalgic),
        },
      })}
      blankLabel={t("CP-CURSE-field_lock")}
      rawLabel={ft("receipt_raw")}
      raw={
        <pre
          tabIndex={0}
          aria-label={t("CP-PRIV-02")}
          className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-ink"
        >
          {draftPayloadPreview(payload)}
        </pre>
      }
      footer={ft("draft_preview_hint")}
      className="mx-auto"
    />
  ) : null;
  const chosen = draft.openers?.[picked] ?? draft.openers?.[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      <StepHeader step={3} title={t("CP-AI-01")} onBack={onBack}>
        <button
          type="button"
          onClick={() => ctx.go("ghost")}
          className="ink-link self-start text-left text-sm text-bone"
        >
          {t("CP-CURSE-pick_different")}
        </button>
      </StepHeader>

      <div className="flex flex-col gap-4 rounded-key bg-cold-surface p-3 shadow-[inset_0_1px_0_rgb(237_230_214/0.08),inset_0_-2px_6px_rgb(0_0_0/0.5)]">
        <SlideSwitch
          label={ft("draft_lang")}
          value={draft.lang}
          onChange={(l) => set({ lang: l })}
          options={(["en", "hinglish", "hi"] as const).map((l) => ({
            value: l,
            label: LANG_SHORT[l],
            ariaLabel: LANG_LABEL[l],
            ...(l === "hi" ? { lang: "hi" } : {}),
          }))}
        />
        <SlideSwitch
          label={ft("draft_tone")}
          value={draft.vibe}
          onChange={(v) => set({ vibe: v })}
          options={TONES.map((v) => ({
            value: v,
            ariaLabel: t(TONE_ID[v]),
            label: (
              <span className="flex flex-col items-center leading-tight">
                <span>{TONE_SPEED[v]}</span>
                <span className="font-body text-xs normal-case tracking-normal">
                  {t(TONE_ID[v])}
                </span>
              </span>
            ),
          }))}
        />
      </div>
      <ChipGroup legend={ft("draft_how")}>
        {HOW_WE_KNEW.map((h) => (
          <Chip key={h} selected={draft.how === h} onClick={() => set({ how: h })}>
            {ft(HOW_KEY[h])}
          </Chip>
        ))}
      </ChipGroup>
      <ChipGroup legend={ft("draft_gap")}>
        {GAPS.map((g) => (
          <Chip key={g} selected={draft.gap === g} onClick={() => set({ gap: g })}>
            {ft(GAP_KEY[g])}
          </Chip>
        ))}
      </ChipGroup>

      {!draft.openers ? (
        <>
          {receipt}
          <div className="flex flex-col gap-2">
            <PrimaryButton
              block
              busy={busy}
              onClick={() => void write()}
              disabled={!payload}
              data-testid="draft-write"
            >
              {ft("draft_write")}
            </PrimaryButton>
            <StatusLine>{busy ? t("CP-CURSE-drafting") : null}</StatusLine>
          </div>
        </>
      ) : null}

      {draft.openers ? (
        <section aria-labelledby="openers-title" className="flex flex-col gap-4">
          <h2
            id="openers-title"
            ref={resultsRef}
            tabIndex={-1}
            className="text-xl text-bone outline-none"
          >
            {ft("draft_pick")}
          </h2>
          {draft.note ? (
            <p role="status" className="text-base text-bone">
              {draft.note}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-lantern">
              {error}
            </p>
          ) : null}
          <div role="radiogroup" aria-labelledby="openers-title" className="flex flex-col gap-4">
            {draft.openers.map((o, i) => (
              <MessageSlip
                key={o.id + i}
                testId="draft-card"
                name="opener"
                index={i}
                text={o.text}
                selected={picked === i}
                onSelect={() => setPicked(i)}
                friendLabel={ft("draft_friend_pill")}
                friendName={firstName || undefined}
                meta={
                  <span className="normal-case tracking-normal">{`${t(TONE_ID[o.tone])} · ${t(SOURCE_ID[o.source])}`}</span>
                }
                lang={o.language === "hi" ? "hi" : undefined}
              />
            ))}
          </div>
          <p className="text-sm text-bone-dim">{t("CP-AI-05")}</p>
          <div className="flex flex-col gap-1">
            <GhostButton
              block
              busy={busy}
              icon={<RefreshCw className="size-4" />}
              disabled={draft.remaining === 0 || !payload}
              onClick={() => void write(true)}
            >
              {t("CP-AI-03", { n: draft.remaining ?? "…" })}
            </GhostButton>
            {draft.remaining === 0 ? (
              <p className="text-sm text-bone-dim">{ft("draft_regen_none")}</p>
            ) : null}
            <StatusLine>{busy ? t("CP-CURSE-drafting") : null}</StatusLine>
          </div>
          {receipt}
          {/* The thumb zone: one pinned commit. */}
          <div className="sticky bottom-0 z-10 -mx-gutter bg-void/95 px-gutter pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_20px_-12px_rgb(0_0_0/0.9)]">
            <PrimaryButton
              block
              disabled={!chosen}
              onClick={() => chosen && onPick(restoreOpener(chosen.text, firstName))}
            >
              {ft("draft_use")}
            </PrimaryButton>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function ChipGroup({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-spine text-sm text-bone-dim">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
