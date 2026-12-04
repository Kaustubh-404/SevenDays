"use client";
// SummonComposer (§17.2.18, §8.9 step 1; FR-SUMMON-001/002): kind, title (≤ 60), 1–5 invitees from active bonds,
// 2–4 date-times picked in the viewer's zone (stored as UTC, default duration per kind, each ≥ 30 min ahead — checked
// here and on the server). One clientRef per opening, kept across retries.
import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "@/components/shared/icons";
import {
  SUMMON_DEFAULT_DURATION,
  SUMMON_MIN_LEAD_MS,
  type BondListItem,
  type SummonDto,
  type SummonKind,
} from "@sd/contracts";
import { api, newId } from "@/lib/api";
import { serverNow } from "@/lib/clock";
import { useFeatureT, useT } from "@/lib/i18n";
import { AvatarCostume } from "@/components/costumes";
import { GhostButton, PrimaryButton, Sheet } from "@/components/shared";
import { summonStrings } from "./strings";
import { defaultOptionInputs, nextDayInput, utcToLocalInput, zonedToUtc } from "./time";
import { KIND_ICON } from "./SummonCard";

const KINDS: readonly SummonKind[] = ["call", "meet", "game_night", "watch"];
const TITLE_MAX = 60;

export interface SummonComposerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Active bonds (null while loading). */
  bonds: BondListItem[] | null;
  viewerTz: string;
  /** Handle to preselect (?with=<handle>). */
  preselect?: string | null;
  onCreated: (summon: SummonDto) => void;
}

type Errors = Partial<Record<"kind" | "title" | "invitees" | "options" | "form", string>>;

export function SummonComposer({
  open,
  onOpenChange,
  bonds,
  viewerTz,
  preselect,
  onCreated,
}: SummonComposerProps) {
  const ft = useFeatureT(summonStrings);
  const { t } = useT();
  const [kind, setKind] = useState<SummonKind>("call");
  const [title, setTitle] = useState("");
  const [invitees, setInvitees] = useState<string[]>([]);
  const [times, setTimes] = useState<string[]>(() => defaultOptionInputs(serverNow(), viewerTz));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const clientRef = useRef<string>("");
  const seeded = useRef<string | null>(null);
  const ids = { title: useId(), titleHelp: useId(), opts: useId(), err: useId() };

  // A fresh intent each time the composer opens; ?with=<handle> preselects an active bond.
  useEffect(() => {
    if (!open) return;
    clientRef.current = newId();
    const h = preselect?.replace(/^@/, "").toLowerCase() ?? null;
    if (h && bonds?.some((b) => b.other.handle === h) && seeded.current !== h) {
      seeded.current = h;
      queueMicrotask(() => setInvitees((cur) => (cur.includes(h) ? cur : [...cur, h].slice(0, 5))));
    }
  }, [open, preselect, bonds]);

  const min = utcToLocalInput(new Date(serverNow().getTime() + SUMMON_MIN_LEAD_MS), viewerTz);

  function toggleInvitee(handle: string) {
    setInvitees((cur) =>
      cur.includes(handle)
        ? cur.filter((h) => h !== handle)
        : cur.length >= 5
          ? cur
          : [...cur, handle],
    );
  }

  async function submit() {
    const next: Errors = {};
    const clean = title.trim();
    if (!clean) next.title = ft("need_title");
    if (invitees.length < 1) next.invitees = ft("need_invitee");
    const dates = times.map((v) => zonedToUtc(v, viewerTz));
    const soon = serverNow().getTime() + SUMMON_MIN_LEAD_MS;
    if (dates.length < 2 || dates.some((d) => !d)) next.options = ft("need_options");
    else if (dates.some((d) => d!.getTime() < soon)) next.options = ft("too_soon");
    else if (new Set(dates.map((d) => d!.getTime())).size !== dates.length)
      next.options = ft("duplicate");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const r = await api.post<{ summon: SummonDto }>("/api/summons", {
      kind,
      title: clean,
      inviteeHandles: invitees,
      options: dates.map((d) => ({
        startsAt: d!.toISOString(),
        durationMin: SUMMON_DEFAULT_DURATION[kind],
      })),
      tz: viewerTz,
      clientRef: clientRef.current || (clientRef.current = newId()),
    });
    setBusy(false);
    if (!r.ok) {
      const msg =
        r.code === "option_past"
          ? ft("too_soon")
          : r.code === "rate_limited"
            ? t("CP-ERR-05")
            : r.code === "network"
              ? t("CP-ERR-03")
              : r.code === "not_bonded" ||
                  r.code === "privacy_block" ||
                  r.code === "invalid_request"
                ? r.message
                : t("CP-ERR-04");
      return setErrors({ form: msg });
    }
    // reset for the next summon
    setTitle("");
    setInvitees([]);
    setTimes(defaultOptionInputs(serverNow(), viewerTz));
    setErrors({});
    seeded.current = null;
    onCreated(r.data.summon);
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p role="alert" className="text-sm text-lantern">
        {errors[k]}
      </p>
    ) : null;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={ft("composer_title")}
      description={ft("composer_sub")}
      footer={
        <>
          <PrimaryButton block busy={busy} onClick={() => void submit()}>
            {ft("send")}
          </PrimaryButton>
          {errors.form ? (
            <p role="alert" className="text-sm text-lantern md:mr-auto md:self-center">
              {errors.form}
            </p>
          ) : null}
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-6 pb-2"
      >
        {/* Kind */}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold text-bone">{ft("kind_label")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map((k) => {
              const Icon = KIND_ICON[k];
              return (
                <label key={k} className="relative cursor-pointer">
                  <input
                    type="radio"
                    name="summon-kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => setKind(k)}
                    className="peer sr-only"
                  />
                  <span className="key key-ghost min-h-12 w-full justify-start gap-2 px-3 py-2 text-sm normal-case tracking-normal peer-checked:bg-lantern peer-checked:font-bold peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-dark">
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1">{t(`CP-SUMMON-kind_${k}`)}</span>
                    {kind === k ? (
                      <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 shrink-0">
                        <path
                          d="M2 6.5 L5 9 L10 3"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
          <p className="text-xs text-bone-dim">
            {ft("duration_note", { n: SUMMON_DEFAULT_DURATION[kind] })}
          </p>
        </fieldset>

        {/* Title */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.title} className="text-sm font-semibold text-bone">
            {ft("title_label")}
          </label>
          <input
            id={ids.title}
            type="text"
            value={title}
            maxLength={TITLE_MAX}
            placeholder={ft("title_ph")}
            aria-invalid={Boolean(errors.title) || undefined}
            aria-describedby={ids.titleHelp}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 text-base"
          />
          <div id={ids.titleHelp} className="flex justify-between gap-3 text-xs">
            <span>{err("title")}</span>
            <span className="shrink-0 tabular-nums text-bone-dim">
              {ft("title_count", { n: title.length })}
            </span>
          </div>
        </div>

        {/* Invitees */}
        <div role="group" aria-labelledby={`${ids.err}-inv`} className="flex flex-col gap-2">
          <span id={`${ids.err}-inv`} className="text-sm font-semibold text-bone">
            {ft("invitees_label")}
          </span>
          {bonds === null ? (
            <p role="status" className="text-sm text-bone-dim">
              {ft("loading")}
            </p>
          ) : bonds.length === 0 ? (
            <p className="text-sm text-bone-dim">{ft("invitees_none")}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {bonds.map((b) => {
                const on = invitees.includes(b.other.handle);
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={!on && invitees.length >= 5}
                      onClick={() => toggleInvitee(b.other.handle)}
                      className={`key ${on ? "key-lantern" : "key-ghost"} min-h-12 gap-2 py-1 pl-1.5 pr-4 text-sm normal-case tracking-normal`}
                    >
                      <AvatarCostume
                        costumeId={b.other.avatar.costumeId}
                        photoUrl={b.other.avatar.kind === "photo" ? b.other.avatar.url : null}
                        alt=""
                        size={32}
                      />
                      @{b.other.handle}
                      {on ? (
                        <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 text-lantern">
                          <path
                            d="M2 6.5 L5 9 L10 3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {invitees.length >= 5 ? (
            <p className="text-xs text-bone-dim">{ft("invitees_max")}</p>
          ) : null}
          {err("invitees")}
        </div>

        {/* Options */}
        <fieldset className="flex flex-col gap-2" aria-describedby={ids.opts}>
          <legend className="mb-1 text-sm font-semibold text-bone">{ft("options_label")}</legend>
          <p id={ids.opts} className="text-xs text-bone-dim">
            {ft("tz_note", { tz: viewerTz })}
          </p>
          {times.map((v, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label htmlFor={`${ids.opts}-${i}`} className="text-xs text-bone-dim">
                  {ft("time_n", { n: i + 1 })}
                </label>
                <input
                  id={`${ids.opts}-${i}`}
                  type="datetime-local"
                  value={v}
                  min={min}
                  required
                  onChange={(e) =>
                    setTimes((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))
                  }
                  className="w-full px-3 text-base"
                />
              </div>
              {times.length > 2 ? (
                <button
                  type="button"
                  aria-label={ft("remove_time", { n: i + 1 })}
                  onClick={() => setTimes((cur) => cur.filter((_, j) => j !== i))}
                  className="inline-flex size-11 items-center justify-center rounded-key text-bone-dim hover-fine:text-bone"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              ) : null}
            </div>
          ))}
          {times.length < 4 ? (
            <GhostButton
              className="self-start"
              onClick={() =>
                setTimes((cur) => [...cur, nextDayInput(cur[cur.length - 1] ?? min, viewerTz)])
              }
              icon={<Plus className="size-4" />}
            >
              {ft("add_time")}
            </GhostButton>
          ) : null}
          {err("options")}
        </fieldset>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Sheet>
  );
}
