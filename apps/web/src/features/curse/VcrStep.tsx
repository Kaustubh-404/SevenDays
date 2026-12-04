"use client";
// Step 6 — the VCR (§17.2.4, §6.4, §6.5): the status of your tape any time later. Countdown from server time
// (never red, never a skull), the pass candles, the ghost's lantern (amber → green, ✓ when verified), the
// self-reported reply prompt (changeable for 30 days), reminders (.ics + WhatsApp to self), the D1/D3/D6 line once
// a day (FR-TAPE-010) and "Break the chain" (always available, FR-CURSE-018).
// The look (brief §6 VCR status): the VCRPanel with the DSEG7 countdown and three copy LEDs; the ghost's candle is the
// one Candle object with its state in words; notes are paper, sections sit in light (no bordered cards).
import { CalendarPlus, MessageCircle } from "@/components/shared/icons";
import { Candle, VCRPanel } from "@/components/objects";
import type { CopyCount } from "@/components/objects/VCRPanel";
import { Icon } from "@/components/shared/Icon";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { currentReminderDay, countdownParts } from "@sd/chain-core";
import {
  CURSE_MS,
  DAY_MS,
  GHOST_REPLY_WINDOW_MS,
  type NodeDto,
  type NodeResponse,
} from "@sd/contracts";
import type { CopyId } from "@sd/copy";
import { firstNameOf } from "@sd/privacy";
import { Chip, GhostButton, PrimaryButton, Sheet } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { shareVia } from "@/lib/share";
import { downloadText } from "@/lib/share/ics";
import { sound } from "@/lib/sound";
import { MorePasses } from "./LiftedStep";
import { PassCandleRow } from "./PassCandleRow";
import { StartTapeButton } from "./StartTapeButton";
import { LOCAL_KEYS, readStore, writeStore } from "./local";
import { StepHeader, isActive, nextStep, type FlowCtx } from "./flow";
import { CURSE_STRINGS, type CurseKey } from "./strings";
import { StatusLine, useErrorText, useServerNow } from "./ui";

export function VcrStep({ ctx }: { ctx: FlowCtx }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const { node, me, ghost } = ctx;
  const now = useServerNow(30_000);
  const active = isActive(node);
  const lifted = node.state === "lifted";
  const friend = ghost ? firstNameOf(ghost.name) : null;
  const step = active ? nextStep(node, Boolean(ghost)) : null;
  const continueKey: CurseKey | null =
    step === "pass"
      ? "vcr_continue_pass"
      : step === "ghost"
        ? "vcr_continue_ghost"
        : step === "draft"
          ? "vcr_continue_draft"
          : null;
  const liftedAt = node.liftedAt ? Date.parse(node.liftedAt) : null;
  const replyOpen =
    lifted && liftedAt !== null && now > 0 && now - liftedAt <= GHOST_REPLY_WINDOW_MS;
  // §6.4 "D1+ | lifted, ghost_replied='unknown' | 'Did they reply?' card on return".
  const askFirst =
    replyOpen && node.ghostReplied === "unknown" && now - Date.parse(node.cursedAt) >= DAY_MS;

  return (
    <div className="flex flex-col gap-6">
      <StepHeader title={ft("vcr_title")} />

      {now > 0 ? (
        <Countdown
          deadlineAt={node.deadlineAt}
          now={now}
          active={active}
          copies={node.passesUsed}
        />
      ) : null}
      {active && now > 0 ? (
        <ReminderLine node={node} now={now} onPickDifferent={() => ctx.go("ghost")} />
      ) : null}
      {continueKey && step ? (
        <PrimaryButton block onClick={() => ctx.go(step)} data-testid="vcr-continue">
          {ft(continueKey)}
        </PrimaryButton>
      ) : null}

      {askFirst ? <ReplyPrompt ctx={ctx} friend={friend} prominent /> : null}

      <GhostLantern node={node} />

      {lifted && node.passesUsed < 3 ? (
        <MorePasses ctx={ctx} />
      ) : (
        <PassCandleRow passes={me.passes} labels={ctx.labels} />
      )}

      {replyOpen && !askFirst ? <ReplyPrompt ctx={ctx} friend={friend} /> : null}

      {active ? <Reminders node={node} friend={friend} /> : null}

      {lifted ? (
        <div className="flex flex-col gap-3">
          <Link
            href={me.profile ? "/haunt" : "/haunt/claim"}
            className="key key-lantern w-full no-underline"
          >
            {t("CP-CURSE-14")}
          </Link>
          <Link href="/spread" className="ink-link justify-center text-sm text-bone">
            {t("CP-CURSE-see_spread")}
          </Link>
          {!me.activeNode ? (
            <StartTapeButton
              label={ft("vcr_new_tape")}
              variant="ghost"
              rootAvailableAt={me.rootAvailableAt}
            />
          ) : null}
        </div>
      ) : null}

      {active ? <BreakChain ctx={ctx} /> : null}
    </div>
  );
}

function Countdown({
  deadlineAt,
  now,
  active,
  copies,
}: {
  deadlineAt: string;
  now: number;
  active: boolean;
  copies: number;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const { days, hours, minutes } = countdownParts(Math.max(0, Date.parse(deadlineAt) - now));
  const lit = Math.max(0, Math.min(3, copies)) as CopyCount;
  return (
    <div className="flex flex-col gap-2" data-testid="countdown">
      <VCRPanel
        {...(active
          ? {
              clock: { d: days, h: hours, m: minutes },
              clockLabel: ft("vcr_clock_sr", { d: days, h: hours, m: minutes }),
            }
          : {})}
        copies={lit}
        copiesTitle={ft("vcr_copies")}
        copiesLabel={ft("vcr_copies_sr", { n: lit })}
      />
      {active ? (
        <>
          <p aria-hidden="true" className="font-osd text-sm uppercase text-osd chroma">
            {t("CP-CURSE-18", { d: days, h: hours })}
          </p>
          <p className="sr-only">{ft("vcr_countdown_sr", { d: days, h: hours })}</p>
        </>
      ) : null}
    </div>
  );
}

const REMIND_ID: Record<1 | 3 | 6, CopyId> = {
  1: "CP-REMIND-d1",
  3: "CP-REMIND-d3",
  6: "CP-REMIND-d6",
};

/** FR-TAPE-010: the D1/D3/D6 line, once per day per tape (a local "seen" flag). */
function ReminderLine({
  node,
  now,
  onPickDifferent,
}: {
  node: NodeDto;
  now: number;
  onPickDifferent: () => void;
}) {
  const { t } = useT();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const windowStart = new Date(Date.parse(node.deadlineAt) - CURSE_MS);
  const day = currentReminderDay(windowStart, new Date(now), tz);
  const key = day ? `${node.id}:${day}:${new Date(now).toDateString()}` : null;
  const [seenAtMount] = useState(() => readStore("local", LOCAL_KEYS.reminderSeen));
  useEffect(() => {
    if (key) writeStore("local", LOCAL_KEYS.reminderSeen, key);
  }, [key]);
  if (!day || seenAtMount === key) return null;
  return (
    <div className="paper on-paper flex flex-col gap-2 px-4 py-3" role="note">
      <p className="text-base text-ink">{t(REMIND_ID[day])}</p>
      {day === 3 ? (
        <button
          type="button"
          onClick={onPickDifferent}
          className="ink-link self-start text-left text-sm text-ink"
        >
          {t("CP-CURSE-pick_different")}
        </button>
      ) : null}
    </div>
  );
}

/** The ghost's lantern (§6.5): amber = you reached out, ✓ = their candle link was opened, green = a reply. */
function GhostLantern({ node }: { node: NodeDto }) {
  const ft = useFeatureT(CURSE_STRINGS);
  const { t } = useT();
  const sent = Boolean(node.reachedOutAt);
  const green = node.replyLevel > 0;
  const verified = node.replyLevel === 2 || (!green && node.ghostVerified);
  const key: CurseKey = !sent
    ? "vcr_lantern_waiting"
    : node.replyLevel === 2
      ? "vcr_lantern_green_verified"
      : node.replyLevel === 1
        ? "vcr_lantern_green_self"
        : node.ghostVerified
          ? "vcr_lantern_verified"
          : "vcr_lantern_amber";
  return (
    <div
      className="light-pool flex items-center gap-4 py-2"
      data-testid="ghost-lantern"
      data-level={green ? "green" : sent ? "amber" : "none"}
    >
      <Candle flame={sent ? 100 : 0} band={sent ? "lit" : "ghosting"} size="sm" decorative />
      <div className="flex min-w-0 flex-col">
        <h2 className="font-spine text-sm text-bone-dim">{ft("vcr_lantern_title")}</h2>
        <p className={`text-base ${green ? "text-phosphor" : "text-bone"}`}>
          {ft(key)}
          {sent ? (
            <span className="text-sm text-bone-dim">
              {" "}
              ·{" "}
              {verified ? (
                <>
                  <Icon name="check" size={14} className="inline align-[-0.1em] text-phosphor" />{" "}
                  {ft("vcr_verified")}
                </>
              ) : (
                t("CP-CURSE-self_reported")
              )}
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}

/** FR-CURSE-014: Yes / Not yet / No, self-reported, changeable for 30 days after the lift. */
function ReplyPrompt({
  ctx,
  friend,
  prominent = false,
}: {
  ctx: FlowCtx;
  friend: string | null;
  prominent?: boolean;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const { node } = ctx;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const options: { v: "yes" | "not_yet" | "no"; id: CopyId }[] = [
    { v: "yes", id: "CP-CURSE-16" },
    { v: "not_yet", id: "CP-CURSE-17" },
    { v: "no", id: "CP-CURSE-reply_no" },
  ];

  async function answer(v: "yes" | "not_yet" | "no") {
    void sound.unlock();
    setBusy(v);
    setError(null);
    const r = await api.post<NodeResponse>("/api/curse/advance", {
      nodeId: node.id,
      event: "ghost_replied",
      value: v,
      clientEventId: newId(),
    });
    setBusy(null);
    if (!r.ok) {
      setError(errorText(r));
      return;
    }
    if (v === "yes") sound.play("replyGlow");
    await ctx.refresh();
  }

  const question = t("CP-CURSE-15", { friend: friend ?? ft("vcr_reply_fallback") });
  return (
    <section className="light-pool flex flex-col gap-3 py-2" aria-labelledby="reply-q">
      {prominent ? (
        <p className="text-xl font-bold text-bone">{t("CP-REMIND-reply_check")}</p>
      ) : null}
      <h2 id="reply-q" className={prominent ? "text-base text-bone" : "text-xl text-bone"}>
        {question}
      </h2>
      <div role="group" aria-labelledby="reply-q" className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip
            key={o.v}
            selected={node.ghostReplied === o.v}
            disabled={busy !== null}
            onClick={() => void answer(o.v)}
          >
            {t(o.id)}
          </Chip>
        ))}
      </div>
      <p className="text-sm text-bone-dim">
        {t("CP-CURSE-self_reported")} · {ft("vcr_reply_change")}
      </p>
      <StatusLine tone="warn">{error}</StatusLine>
    </section>
  );
}

/** FR-TAPE-009: both optional. The .ics comes from our server (no names); the WhatsApp note is built here. */
function Reminders({ node, friend }: { node: NodeDto; friend: string | null }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function calendar() {
    setBusy(true);
    const r = await api.text(`/api/calendar/${node.id}.ics`);
    setBusy(false);
    if (r.ok && r.text.startsWith("BEGIN:VCALENDAR")) {
      downloadText("seven-days-tape.ics", r.text);
      setStatus({ ok: true, text: ft("vcr_calendar_done") });
    } else {
      setStatus({ ok: false, text: ft("vcr_calendar_failed") });
    }
  }

  function selfReminder() {
    // CP-WA-02 with {friend} filled on the device; it opens WhatsApp's chooser (pick your own chat).
    void shareVia("whatsapp", t("CP-WA-02", { friend: friend ?? ft("vcr_friend_fallback") }));
  }

  return (
    <section aria-labelledby="reminders" className="flex flex-col gap-2">
      <h2 id="reminders" className="font-spine text-sm text-bone-dim">
        {ft("vcr_reminders")}
      </h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <GhostButton
          block
          busy={busy}
          icon={<CalendarPlus className="size-5" />}
          onClick={() => void calendar()}
        >
          {t("CP-CURSE-calendar")}
        </GhostButton>
        <GhostButton block icon={<MessageCircle className="size-5" />} onClick={selfReminder}>
          {t("CP-CURSE-self_reminder")}
        </GhostButton>
      </div>
      <StatusLine tone={status?.ok === false ? "warn" : "ok"}>{status?.text}</StatusLine>
    </section>
  );
}

/** FR-CURSE-018: always available; nobody is ever told (FR-CURSE-019). */
function BreakChain({ ctx }: { ctx: FlowCtx }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intent = useRef<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    intent.current ??= newId();
    const r = await api.post<NodeResponse>("/api/curse/advance", {
      nodeId: ctx.node.id,
      event: "break",
      clientEventId: intent.current,
    });
    setBusy(false);
    if (!r.ok) {
      if (r.code !== "network") intent.current = null;
      setError(errorText(r));
      return;
    }
    intent.current = null;
    setOpen(false);
    await ctx.refresh();
    ctx.go("broken");
  }

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      title={ft("vcr_break_title")}
      description={ft("vcr_break_body")}
      trigger={
        <button
          type="button"
          className="ink-link mt-6 self-center px-3 text-sm text-bone-dim hover-fine:text-bone"
        >
          {t("CP-CURSE-20")}
        </button>
      }
      footer={
        <>
          <PrimaryButton block busy={busy} onClick={() => void confirm()}>
            {ft("vcr_break_yes")}
          </PrimaryButton>
          <GhostButton block onClick={() => setOpen(false)}>
            {ft("vcr_break_keep")}
          </GhostButton>
        </>
      }
    >
      <StatusLine tone="warn">{error}</StatusLine>
    </Sheet>
  );
}
