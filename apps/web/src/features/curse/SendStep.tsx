"use client";
// Step 4 — send it yourself (§17.2.4, §10.5.3, FR-CURSE-012, FR-GHOST-001, §13.9). The wa.me / SMS / share link is
// built on the device (with the locally saved number); the server never sees the message. The optional candle link
// is the only server call here (POST /api/ghost-link). "I sent it" queues offline (§6.6).
// The look (brief §6 /curse 4): the message is an editable index-card slip; the share buttons are labelled keys;
// "Did you send it?" is a RentalSlip with SENT / NOT YET stamp boxes (the buttons keep the names "I sent it" and
// "Not yet. The tape will wait.").
import { useEffect, useId, useRef, useState } from "react";
import type { GhostLinkCreateResponse, NodeResponse } from "@sd/contracts";
import { RentalSlip, StampBox } from "@/components/objects";
import { Sheet, Switch, toast } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { refreshMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { postOrQueue } from "@/lib/offline-queue";
import { withNameFragment } from "@/lib/share";
import { sound } from "@/lib/sound";
import { ShareButtons } from "./ShareButtons";
import { SESSION_KEYS, useDisplayName, useStoredString, writeStore } from "./local";
import { StepHeader, type FlowCtx } from "./flow";
import { CURSE_STRINGS } from "./strings";
import { StatusLine, useErrorText } from "./ui";

export function useCandleLink(ctx: FlowCtx) {
  const { t } = useT();
  const errorText = useErrorText();
  const url = useStoredString("session", SESSION_KEYS.candleUrl(ctx.node.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);
  const disabled = ctx.me.ghostLinksDisabled;

  async function create(): Promise<string | null> {
    if (url) return url;
    if (disabled) {
      setError(t("CP-ERR-candle_links_paused"));
      return null;
    }
    setBusy(true);
    setError(null);
    intent.current ??= newId();
    const r = await api.post<GhostLinkCreateResponse>("/api/ghost-link", {
      nodeId: ctx.node.id,
      clientEventId: intent.current,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.code !== "network") intent.current = null;
      setError(errorText(r));
      return null;
    }
    intent.current = null;
    writeStore("session", SESSION_KEYS.candleUrl(ctx.node.id), r.data.url);
    void ctx.refresh();
    return r.data.url;
  }
  return { url, busy, error, disabled, create };
}

export function SendStep({
  ctx,
  message,
  setMessage,
  candleOn,
  setCandleOn,
  onLifted,
  onBack,
}: {
  ctx: FlowCtx;
  message: string;
  setMessage: (s: string) => void;
  candleOn: boolean;
  setCandleOn: (v: boolean) => void;
  onLifted: () => void;
  onBack: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const uid = useId();
  const { node, ghost } = ctx;
  const displayName = useDisplayName();
  const candle = useCandleLink(ctx);
  const [sheet, setSheet] = useState(false);
  const [intended, setIntended] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentIntent = useRef<string | null>(null);
  const [stampKey, setStampKey] = useState(0);

  const tail =
    candleOn && candle.url
      ? t("CP-WA-03", { link: withNameFragment(candle.url, displayName) })
      : "";
  const empty = !message.trim();

  async function toggleCandle() {
    if (candleOn) {
      setCandleOn(false);
      return;
    }
    const u = await candle.create();
    if (u) setCandleOn(true);
  }

  async function sent() {
    // The chime must be allowed to play: unlock audio inside this tap.
    void sound.unlock();
    setBusy(true);
    setError(null);
    sentIntent.current ??= newId();
    const r = await postOrQueue<NodeResponse>("/api/curse/advance", {
      nodeId: node.id,
      event: "reached_out",
      clientEventId: sentIntent.current,
    });
    if (r.queued) {
      setSheet(false);
      setLifting(true);
      setBusy(false);
      return;
    }
    if (!r.res.ok) {
      setBusy(false);
      setStampKey((k) => k + 1);
      if (r.res.code !== "network") sentIntent.current = null;
      if (r.res.code === "illegal_transition") {
        const me = await ctx.refresh();
        if (me?.latestNode?.state === "lifted" || me?.activeNode?.state === "lifted")
          return onLifted();
      }
      setError(errorText(r.res));
      return;
    }
    sentIntent.current = null;
    await ctx.refresh();
    setBusy(false);
    setSheet(false);
    onLifted();
  }

  // Offline "I sent it": the queue flushes on reconnect (lib/offline-queue); watch for the lift to land.
  useEffect(() => {
    if (!lifting) return;
    let alive = true;
    const check = async () => {
      const me = await refreshMe();
      const n = me?.latestNode ?? me?.activeNode;
      if (alive && n?.id === node.id && n.state === "lifted") onLifted();
    };
    const onOnline = () => window.setTimeout(() => void check(), 1500);
    window.addEventListener("online", onOnline);
    const id = window.setInterval(() => {
      if (navigator.onLine) void check();
    }, 8000);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
      window.clearInterval(id);
    };
  }, [lifting, node.id, onLifted]);

  const stamps = (where: "inline" | "sheet") => (
    <>
      <StampBox
        key={`sent-${where}-${stampKey}`}
        stamp={ft("send_stamp_sent")}
        disabled={busy}
        onClick={() => void sent()}
        data-testid={where === "inline" ? "i-sent-it" : "sheet-i-sent-it"}
        className="flex-1"
      >
        {t("CP-CURSE-19")}
      </StampBox>
      <StampBox
        key={`not-yet-${where}-${stampKey}`}
        stamp={ft("send_stamp_not_yet")}
        ink="blue"
        disabled={busy}
        onClick={() => {
          setSheet(false);
          toast(t("CP-CURSE-10"));
          setStampKey((k) => k + 1);
        }}
        className="flex-1"
      >
        {t("CP-CURSE-10")}
      </StampBox>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <StepHeader step={4} title={t("CP-CURSE-08")} onBack={onBack} />

      <div className="paper-card ruled on-paper flex flex-col gap-1 px-4 pb-3 pt-3">
        <label htmlFor={`${uid}-msg`} className="font-spine text-xs text-ink-soft">
          {ft("send_label")}
        </label>
        <textarea
          id={`${uid}-msg`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={5}
          spellCheck
          autoComplete="off"
          aria-describedby={`${uid}-hint`}
          className="min-h-32 w-full resize-y bg-transparent px-0 py-1 text-lg leading-7 text-ink"
          data-testid="send-message"
        />
        <p id={`${uid}-hint`} className="text-sm text-ink-soft">
          {t("CP-AI-05")}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={candleOn}
          aria-describedby={`${uid}-candle-status`}
          disabled={candle.busy || candle.disabled}
          onClick={() => void toggleCandle()}
          className="flex min-h-11 w-full items-center gap-3 text-left text-bone disabled:opacity-60"
          data-testid="candle-toggle"
        >
          <span className="flex-1 text-base">{t("CP-GHOST-01")}</span>
          <span className="rounded-key bg-cold-surface px-3 py-1 shadow-[inset_0_2px_4px_rgb(0_0_0/0.7)]">
            <Switch on={candleOn} />
          </span>
        </button>
        <span id={`${uid}-candle-status`}>
          <StatusLine tone={candle.error || candle.disabled ? "warn" : "ok"}>
            {candle.disabled
              ? t("CP-ERR-candle_links_paused")
              : candle.busy
                ? ft("candle_link_making")
                : (candle.error ?? (candleOn ? ft("candle_link_on") : null))}
          </StatusLine>
        </span>
        {tail ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm text-bone-dim">{ft("send_tail_label")}</p>
            <p className="paper on-paper break-all px-3 py-1 text-sm text-ink">{tail}</p>
          </div>
        ) : null}
      </div>

      {ghost?.phone ? <p className="text-sm text-bone-dim">{ft("send_number_note")}</p> : null}
      {empty ? <p className="text-sm text-lantern">{ft("send_empty")}</p> : null}
      <ShareButtons
        text={message}
        tail={tail}
        phone={ghost?.phone ?? null}
        disabled={empty || lifting}
        label={t("CP-CURSE-08")}
        onShared={() => {
          setIntended(true);
          setSheet(true);
        }}
      />

      {lifting ? (
        <p role="status" className="text-base text-bone">
          {t("CP-OFFLINE-lifting")}
        </p>
      ) : intended ? (
        <RentalSlip title={t("CP-CURSE-09")} seed="did-you-send" stamps={stamps("inline")}>
          <p className="text-base text-ink">{ft("send_sent_inline")}</p>
        </RentalSlip>
      ) : null}
      <StatusLine tone="warn">{error}</StatusLine>

      <Sheet
        open={sheet}
        onOpenChange={setSheet}
        title={t("CP-CURSE-09")}
        description={ft("send_sheet_body")}
        hideClose
      >
        <div className="paper-card ruled on-paper flex flex-col gap-2 px-3 py-3">
          <div className="flex flex-col gap-2 sm:flex-row">{stamps("sheet")}</div>
          {error ? (
            <p role="alert" className="text-sm font-semibold text-stamp-red">
              {error}
            </p>
          ) : null}
        </div>
      </Sheet>
    </div>
  );
}
