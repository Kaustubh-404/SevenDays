"use client";
// SummonCard (§17.2.18/§17.2.19, §8.9; FR-SUMMON-002…009; ui-brief §6 /summons): a NOW SHOWING Poster on newsprint.
// Kind, title (the screen's one signage element; `plain` for the rest of a list), members, 2–4 options as showtimes
// (TicketStubs in the viewer's zone, the creator's zone in small text when it differs), vote marks per option,
// Yes/Maybe/No (voting Yes tears your stub, with your costume on it), the creator's Confirm / Cancel / Add new times,
// the rising sticker, and once confirmed a HOUSEFULL stamp with the hand-offs (client-built .ics + WhatsApp).
import { useId, useState } from "react";
import {
  CalendarPlus,
  Copy,
  Gamepad2,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Popcorn,
  Share2,
  Trash2,
  X,
} from "@/components/shared/icons";
import {
  SUMMON_DEFAULT_DURATION,
  SUMMON_MIN_LEAD_MS,
  type SummonDto,
  type SummonKind,
  type SummonVoteValue,
} from "@sd/contracts";
import {
  formatDateIn,
  formatOptionForViewer,
  formatTimeIn,
  formatWeekdayIn,
  zoneCity,
} from "@sd/haunt-core/summons";
import { api, type ApiErr } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import { downloadSummonIcs } from "@/lib/share/ics";
import { canWebShare, copyText, shareVia } from "@/lib/share";
import { track } from "@/lib/analytics";
import { useFeatureT, useT } from "@/lib/i18n";
import { AvatarCostume } from "@/components/costumes";
import { Poster } from "@/components/objects/Poster";
import { Stamp } from "@/components/objects/Stamp";
import { Sticker } from "@/components/objects/Sticker";
import { TicketStub } from "@/components/objects/TicketStub";
import { sound } from "@/lib/sound";
import { GhostButton, PrimaryButton, Sheet, toast } from "@/components/shared";
import { summonStrings } from "./strings";
import { daysUntil, defaultOptionInputs, nextDayInput, utcToLocalInput, zonedToUtc } from "./time";
import { useVoteLabels, VoteButtons } from "./VoteButtons";

export const KIND_ICON: Record<SummonKind, typeof Phone> = {
  call: Phone,
  meet: MapPin,
  game_night: Gamepad2,
  watch: Popcorn,
};

export interface SummonCardProps {
  summon: SummonDto;
  viewerTz: string;
  onChange: (next: SummonDto) => void;
  /** Something moved on the server (already confirmed, expired): re-read the list. */
  onStale?: () => void;
  highlight?: boolean;
  headingLevel?: 2 | 3;
  /** Title in the heading face (only one Yatra One sign per screen: the first poster of a list keeps it). */
  plain?: boolean;
}

type Option = SummonDto["options"][number];

export function SummonCard({
  summon,
  viewerTz,
  onChange,
  onStale,
  highlight = false,
  headingLevel = 3,
  plain = false,
}: SummonCardProps) {
  const ft = useFeatureT(summonStrings);
  const { t } = useT();
  const voteLabels = useVoteLabels();
  const [busyOption, setBusyOption] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [notice, setNotice] = useState<string>("");
  const titleId = useId();

  const now = serverNow();
  const me = summon.members.find((m) => m.isYou);
  const creator = summon.members.find((m) => m.isCreator);
  const others = summon.members.filter((m) => !m.isYou);
  const Icon = KIND_ICON[summon.kind];
  const confirmed = summon.options.find((o) => o.id === summon.confirmedOptionId) ?? null;
  const isOpen = summon.status === "open";

  const when = (o: Option) => {
    const d = new Date(o.startsAt);
    return `${formatDateIn(d, viewerTz)}, ${formatTimeIn(d, viewerTz)}`;
  };

  function errorText(r: ApiErr): string {
    if (r.code === "option_past") return ft("option_past");
    if (r.code === "already_confirmed")
      return t("CP-SUMMON-03", {
        title: summon.title,
        date: confirmed ? when(confirmed) : "",
      }).trim();
    if (r.code === "summon_expired") return t("CP-SUMMON-expired");
    if (r.code === "rate_limited") return t("CP-ERR-05");
    if (r.code === "network") return t("CP-ERR-03");
    if (r.code === "privacy_block") return r.message;
    return t("CP-ERR-04");
  }

  function afterUpdate(next: SummonDto) {
    onChange(next);
    if (summon.status !== "confirmed" && next.status === "confirmed") {
      const opt = next.options.find((o) => o.id === next.confirmedOptionId);
      const line = t("CP-SUMMON-03", { title: next.title, date: opt ? when(opt) : "" });
      setNotice(line);
      toast.success(line);
      track("summon_confirmed");
    }
  }

  async function vote(optionId: string, value: SummonVoteValue) {
    // Voting Yes tears your stub (the tear cue is silent until the first gesture, which this tap is).
    if (value === "yes") sound.play("tear");
    setBusyOption(optionId);
    const r = await api.post<{ summon: SummonDto }>(`/api/summons/${summon.id}/vote`, {
      votes: [{ optionId, value }],
    });
    setBusyOption(null);
    if (r.ok) return afterUpdate(r.data.summon);
    const msg = errorText(r);
    setNotice(msg);
    toast.error(msg);
    if (r.code === "already_confirmed" || r.code === "summon_expired" || r.code === "option_past")
      onStale?.();
  }

  async function confirm(optionId: string) {
    setBusyOption(optionId);
    const r = await api.post<{ summon: SummonDto }>(`/api/summons/${summon.id}/confirm`, {
      optionId,
    });
    setBusyOption(null);
    if (r.ok) return afterUpdate(r.data.summon);
    const msg = errorText(r);
    setNotice(msg);
    toast.error(msg);
    if (r.code === "already_confirmed" || r.code === "summon_expired" || r.code === "option_past")
      onStale?.();
  }

  async function cancel() {
    setCancelBusy(true);
    const r = await api.post<{ ok: true }>(`/api/summons/${summon.id}/cancel`, {});
    setCancelBusy(false);
    if (!r.ok) return toast.error(errorText(r));
    setCancelOpen(false);
    toast(ft("cancelled_done"));
    onChange({ ...summon, status: "cancelled" });
  }

  async function share() {
    if (!summon.url) return;
    // CP-WA-summon with the link passed separately, so a long title is trimmed before the link ever is (§13.9 rule 4).
    const text = t("CP-WA-summon", { title: summon.title, link: "" }).trim();
    // Web Share where it exists (closing the sheet is fine), else WhatsApp with the link kept whole.
    await shareVia(canWebShare() ? "share" : "whatsapp", text, summon.url);
  }

  async function copyLink() {
    if (!summon.url) return;
    const ok = await copyText(summon.url);
    toast(ok ? ft("link_copied") : t("CP-ERR-04"));
  }

  function tellWhatsApp(opt: Option) {
    const d = new Date(opt.startsAt);
    const text = t(`CP-SUMMON-handoff_${summon.kind}`, {
      title: summon.title,
      date: formatDateIn(d, viewerTz),
      time: formatTimeIn(d, viewerTz),
    });
    void shareVia("whatsapp", text);
  }

  function addToCalendar(opt: Option) {
    downloadSummonIcs({
      id: summon.id,
      title: summon.title,
      startsAt: opt.startsAt,
      durationMin: opt.durationMin,
      members: summon.members.map((m) => m.handle),
    });
  }

  const nameOf = (handle: string) => (handle === me?.handle ? ft("you") : `@${handle}`);

  const isPast = (o: Option) =>
    new Date(o.startsAt).getTime() + o.durationMin * 60_000 < now.getTime();
  void headingLevel; // the Poster's title is an h2 on both screens that render a card

  return (
    <Poster
      id={summon.id}
      tabIndex={-1}
      titleId={titleId}
      seed={summon.id}
      plain={plain}
      kicker={ft("now_showing")}
      title={summon.title}
      stamp={
        summon.status === "confirmed" && confirmed && !isPast(confirmed) ? (
          <Stamp ink="red" size="md" seed={`housefull:${summon.id}`}>
            {ft("housefull")}
          </Stamp>
        ) : undefined
      }
      className={`mx-auto scroll-mt-24 outline-none transition-[outline-color] duration-500 ${
        highlight ? "outline-2 outline-offset-4 outline-lantern" : ""
      }`}
    >
      {/* Kind + status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-soft">
          <Icon aria-hidden="true" className="size-5" />
          {t(`CP-SUMMON-kind_${summon.kind}`)}
        </span>
        {isOpen ? (
          <Sticker kind="custom" ink="blue" seed={`rise:${summon.id}`}>
            {summon.riseCount < 3
              ? t("CP-SUMMON-rises_in", { n: daysUntil(summon.nextRiseAt, now) })
              : ft("rests_in", { n: daysUntil(summon.nextRiseAt, now) })}
          </Sticker>
        ) : null}
      </div>

      {/* Members */}
      <div className="flex items-center gap-3">
        <ul className="flex -space-x-2" aria-hidden="true">
          {summon.members.map((m) => (
            <li key={m.handle} className="rounded-full ring-2 ring-paper-shade">
              <AvatarCostume costumeId={m.costumeId} size={32} alt="" />
            </li>
          ))}
        </ul>
        <p className="min-w-0 text-sm text-ink-soft">
          {ft("with")}{" "}
          {others.map((m, i) => (
            <span key={m.handle}>
              {i > 0 ? ", " : null}
              <span className="font-semibold text-ink">@{m.handle}</span>
              {m.isCreator ? <span> ({ft("planner")})</span> : null}
            </span>
          ))}
          {me?.isCreator ? <span>{` · ${ft("you")} (${ft("planner")})`}</span> : null}
        </p>
      </div>

      {/* Rising (zombie plan) */}
      {isOpen && summon.riseCount >= 1 ? (
        <p className="text-sm font-semibold text-stamp-blue">{t("CP-SUMMON-02")}</p>
      ) : null}

      {/* Status lines */}
      {summon.status === "cancelled" ? (
        <p className="text-base text-ink-soft">
          {t("CP-SUMMON-cancelled", { title: summon.title })}
        </p>
      ) : null}
      {summon.status === "expired" ? (
        <p className="text-base text-ink-soft">{t("CP-SUMMON-expired")}</p>
      ) : null}
      {summon.status === "confirmed" && confirmed ? (
        isPast(confirmed) ? (
          <p className="text-base text-ink-soft">{ft("happened", { date: when(confirmed) })}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-base font-semibold text-ink">
              {t("CP-SUMMON-03", { title: summon.title, date: when(confirmed) })}
            </p>
            <div className="flex flex-wrap gap-2">
              <PrimaryButton
                onClick={() => addToCalendar(confirmed)}
                icon={<CalendarPlus className="size-5" />}
              >
                {t("CP-SUMMON-add_calendar")}
              </PrimaryButton>
              <GhostButton
                onClick={() => tellWhatsApp(confirmed)}
                icon={<MessageCircle className="size-5" />}
              >
                {t("CP-SUMMON-tell_whatsapp")}
              </GhostButton>
            </div>
          </div>
        )
      ) : null}

      {/* Options: the showtimes */}
      <h3 className="font-spine text-sm text-ink-soft">{ft("showtimes")}</h3>
      <ol className="flex list-none flex-col gap-5 p-0">
        {summon.options.map((o) => {
          const d = new Date(o.startsAt);
          // "Sat 7:30 pm your time · 9:00 am in Toronto" when the creator's clock differs (§8.9 step 2).
          const zones = formatOptionForViewer(d, viewerTz, summon.creatorTz).includes(" · ")
            ? t("CP-SUMMON-zones", {
                mine: `${formatWeekdayIn(d, viewerTz)} ${formatTimeIn(d, viewerTz)}`,
                theirs: formatTimeIn(d, summon.creatorTz),
                place: zoneCity(summon.creatorTz),
              })
            : null;
          const mine = o.votes.find((v) => v.handle === me?.handle)?.value ?? null;
          const isConfirmed = o.id === summon.confirmedOptionId;
          const label = when(o);
          if (summon.status === "confirmed" && !isConfirmed) return null;
          const torn = mine === "yes" || isConfirmed;
          return (
            <li
              key={o.id}
              className={`flex flex-col gap-2 ${o.past && isOpen ? "opacity-70" : ""}`}
            >
              <TicketStub
                admit={ft("admit_one")}
                torn={torn}
                costume={
                  torn && me ? (
                    <AvatarCostume costumeId={me.costumeId} size={32} alt="" />
                  ) : undefined
                }
                label={
                  <>
                    {isConfirmed ? (
                      <span className="sr-only">{ft("confirmed_option")}: </span>
                    ) : null}
                    {label}
                  </>
                }
              >
                {ft("minutes", { n: o.durationMin })}
                {zones ? ` · ${zones}` : ""}
                {mine === "yes" ? <span className="sr-only">. {ft("torn_yours")}</span> : null}
              </TicketStub>
              <VoteDots option={o} members={summon.members} nameOf={nameOf} labels={voteLabels} />
              {isOpen ? (
                <div className="flex flex-col gap-2">
                  {o.past ? (
                    <p className="text-sm text-ink-soft">{ft("option_past")}</p>
                  ) : (
                    <>
                      <VoteButtons
                        value={mine}
                        label={ft("vote_for", { option: label })}
                        busy={busyOption === o.id}
                        onVote={(v) => void vote(o.id, v)}
                      />
                      {summon.isCreator ? (
                        <GhostButton
                          className="self-start text-sm"
                          disabled={busyOption === o.id}
                          onClick={() => void confirm(o.id)}
                        >
                          {t("CP-SUMMON-confirm")}
                          <span className="sr-only">: {label}</span>
                        </GhostButton>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      {/* All options past (FR-SUMMON-008) */}
      {isOpen && summon.allOptionsPast ? (
        summon.isCreator ? (
          <AddTimes summon={summon} viewerTz={viewerTz} onAdded={(s) => onChange(s)} />
        ) : (
          <p className="text-sm text-ink-soft">
            {ft("add_times_wait", { handle: creator ? `@${creator.handle}` : "" })}
          </p>
        )
      ) : null}

      {/* Footer actions */}
      {isOpen ? (
        <div className="flex flex-wrap gap-2 border-t-2 border-ink/30 pt-4">
          {summon.url ? (
            <>
              <GhostButton onClick={() => void share()} icon={<Share2 className="size-4" />}>
                {ft("share_link")}
              </GhostButton>
              <GhostButton
                onClick={() => void copyLink()}
                icon={<Copy className="size-4" />}
                className="px-3"
              >
                <span className="sr-only">{ft("copy_link")}</span>
              </GhostButton>
            </>
          ) : null}
          {summon.isCreator ? (
            <Sheet
              open={cancelOpen}
              onOpenChange={setCancelOpen}
              title={ft("cancel_title")}
              trigger={
                <GhostButton className="ml-auto" icon={<X className="size-4" />}>
                  {ft("cancel_plan")}
                </GhostButton>
              }
              footer={
                <>
                  <PrimaryButton
                    block
                    busy={cancelBusy}
                    onClick={() => void cancel()}
                    icon={<Trash2 className="size-4" />}
                  >
                    {ft("cancel_plan")}
                  </PrimaryButton>
                  <GhostButton block onClick={() => setCancelOpen(false)}>
                    {ft("keep")}
                  </GhostButton>
                </>
              }
            >
              <p className="measure text-base text-bone-dim">{ft("cancel_body")}</p>
            </Sheet>
          ) : null}
        </div>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {notice}
      </p>
    </Poster>
  );
}

function VoteDots({
  option,
  members,
  nameOf,
  labels,
}: {
  option: Option;
  members: SummonDto["members"];
  nameOf: (handle: string) => string;
  labels: Record<SummonVoteValue, string>;
}) {
  const ft = useFeatureT(summonStrings);
  const byValue = (v: SummonVoteValue) =>
    option.votes.filter((x) => x.value === v).map((x) => nameOf(x.handle));
  const voted = new Set(option.votes.map((v) => v.handle));
  const notVoted = members.filter((m) => !voted.has(m.handle)).map((m) => nameOf(m.handle));
  const summary = [
    ...(["yes", "maybe", "no"] as const)
      .filter((v) => byValue(v).length)
      .map((v) => ft("votes_summary", { value: labels[v], who: byValue(v).join(", ") })),
    ...(notVoted.length
      ? [ft("votes_summary", { value: ft("not_voted"), who: notVoted.join(", ") })]
      : []),
  ].join(". ");
  const badge: Record<SummonVoteValue, { cls: string; glyph: string }> = {
    yes: { cls: "bg-ink text-paper", glyph: "✓" },
    maybe: { cls: "bg-paper text-ink", glyph: "?" },
    no: { cls: "bg-ink-soft text-paper", glyph: "×" },
  };
  return (
    <div className="mt-2">
      <p className="sr-only">{summary || ft("no_votes")}</p>
      <ul aria-hidden="true" className="flex flex-wrap gap-2">
        {members.map((m) => {
          const v = option.votes.find((x) => x.handle === m.handle)?.value;
          return (
            <li
              key={m.handle}
              className="relative"
              title={`${nameOf(m.handle)}: ${v ? labels[v] : ft("not_voted")}`}
            >
              <span>
                <AvatarCostume costumeId={m.costumeId} size={28} alt="" />
              </span>
              {v ? (
                <span
                  className={`absolute -bottom-1.5 -right-1.5 inline-flex size-5 items-center justify-center rounded-full text-xs font-bold leading-none ring-2 ring-paper-shade ${badge[v].cls}`}
                >
                  {badge[v].glyph}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AddTimes({
  summon,
  viewerTz,
  onAdded,
}: {
  summon: SummonDto;
  viewerTz: string;
  onAdded: (s: SummonDto) => void;
}) {
  const ft = useFeatureT(summonStrings);
  const { t } = useT();
  const [inputs, setInputs] = useState<string[]>(() => defaultOptionInputs(serverNow(), viewerTz));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const baseId = useId();
  const min = utcToLocalInput(new Date(serverNow().getTime() + SUMMON_MIN_LEAD_MS), viewerTz);

  async function save() {
    const dates = inputs.map((v) => zonedToUtc(v, viewerTz));
    if (dates.some((d) => !d)) return setError(ft("need_options"));
    const soon = serverNow().getTime() + SUMMON_MIN_LEAD_MS;
    if (dates.some((d) => d!.getTime() < soon)) return setError(ft("too_soon"));
    if (new Set(dates.map((d) => d!.getTime())).size !== dates.length)
      return setError(ft("duplicate"));
    setError(null);
    setBusy(true);
    const r = await api.post<{ summon: SummonDto }>(`/api/summons/${summon.id}/options`, {
      options: dates.map((d) => ({
        startsAt: d!.toISOString(),
        durationMin: SUMMON_DEFAULT_DURATION[summon.kind],
      })),
    });
    setBusy(false);
    if (!r.ok)
      return setError(
        r.code === "option_past"
          ? ft("too_soon")
          : r.code === "rate_limited"
            ? t("CP-ERR-05")
            : t("CP-ERR-04"),
      );
    onAdded(r.data.summon);
  }

  return (
    <fieldset className="flex flex-col gap-3 border-t-2 border-ink/30 pt-3">
      <legend className="text-sm font-semibold text-ink">{t("CP-SUMMON-add_times")}</legend>
      <p className="text-sm text-ink-soft">{ft("add_times_help")}</p>
      {inputs.map((v, i) => (
        <div key={i} className="flex items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={`${baseId}-${i}`} className="text-xs text-ink-soft">
              {ft("time_n", { n: i + 1 })}
            </label>
            <input
              id={`${baseId}-${i}`}
              type="datetime-local"
              value={v}
              min={min}
              onChange={(e) =>
                setInputs((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))
              }
              className="w-full px-3 text-base"
            />
          </div>
          {inputs.length > 1 ? (
            <button
              type="button"
              aria-label={ft("remove_time", { n: i + 1 })}
              onClick={() => setInputs((cur) => cur.filter((_, j) => j !== i))}
              className="inline-flex size-11 items-center justify-center rounded-key text-ink-soft hover-fine:text-ink"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {inputs.length < 4 ? (
          <GhostButton
            onClick={() =>
              setInputs((cur) => [...cur, nextDayInput(cur[cur.length - 1] ?? min, viewerTz)])
            }
            icon={<Plus className="size-4" />}
          >
            {ft("add_time")}
          </GhostButton>
        ) : null}
        <PrimaryButton busy={busy} onClick={() => void save()}>
          {ft("save_times")}
        </PrimaryButton>
      </div>
      <p role="alert" className="text-sm font-semibold text-ink empty:hidden">
        {error ?? ""}
      </p>
    </fieldset>
  );
}
