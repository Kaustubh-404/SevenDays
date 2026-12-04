"use client";
// /u/[handle] (§17.2.11, §8.3; FR-PROF-003…008, FR-BOND-010, FR-CANDLE-006/007, §8.10). Bonds see the full profile,
// you see (and edit) your own, everyone else gets the minimal card. Blocked and unknown are the same 404.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { REPORT_REASONS, type ProfileViewResponse, type ReportReason } from "@sd/contracts";
import { candleAriaLabel } from "@sd/haunt-core";
import { BAND_WORD, Candle } from "@/components/objects/Candle";
import { LightPool } from "@/components/objects/LightPool";
import { Stamp } from "@/components/objects/Stamp";
import { Icon } from "@/components/shared/Icon";
import { CANDLE_LABEL, CANDLE_LINE } from "@sd/copy";
import { api } from "@/lib/api";
import { currentToken } from "@/lib/supabase/client";
import { refreshMe } from "@/lib/hooks/useMe";
import { track } from "@/lib/analytics";
import { useT, useFeatureT } from "@/lib/i18n";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import {
  EmptyState,
  ErrorState,
  GhostButton,
  PrimaryButton,
  SafetyLink,
  Sheet,
  toast,
  useOnline,
} from "@/components/shared";
import { hauntStrings, type HauntKey } from "./strings";
import { MinimalCard } from "./MinimalCard";
import { GamesTogether, PolaroidGrid, SleeveCover } from "./ProfileParts";
import { BondActions } from "./CandleCard";
import { useRelight, type RelitCandle } from "./actions";
import { ProfileEditor } from "./ProfileEditor";
import { ConfirmSheet, linkBtn, primaryLinkBtn } from "./ui";
import { KIND_KEY, PENDING_GHOST_KEY, agoDays, formatDate } from "./util";
import { serverNow } from "@/lib/clock";

type Loaded = Exclude<ProfileViewResponse, { kind: "redirect" }>;
type State =
  | { kind: "loading" }
  | { kind: "needs-claim" }
  | { kind: "nf" }
  | { kind: "error"; message: string }
  | { kind: "data"; data: Loaded };

const REASON_KEY: Record<ReportReason, HauntKey> = {
  harassment: "reason_harassment",
  unwanted_contact: "reason_unwanted_contact",
  inappropriate_photo: "reason_inappropriate_photo",
  impersonation: "reason_impersonation",
  other: "reason_other",
};

export function ProfileView({ handle }: { handle: string }) {
  const router = useRouter();
  const { t, lang } = useT();
  const ft = useFeatureT(hauntStrings);
  const online = useOnline();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    if (!(await currentToken())) {
      setState({ kind: "needs-claim" });
      return;
    }
    const r = await api.get<ProfileViewResponse>(`/api/profile/${encodeURIComponent(handle)}`, {
      auth: "token",
    });
    if (r.ok) {
      if (r.data.kind === "redirect") {
        router.replace(r.data.redirect);
        return;
      }
      setState({ kind: "data", data: r.data });
    } else if (r.status === 404) setState({ kind: "nf" });
    else if (r.code === "handle_required" || r.code === "unauthenticated")
      setState({ kind: "needs-claim" });
    else
      setState({
        kind: "error",
        message:
          r.code === "network"
            ? t("CP-ERR-03")
            : r.code === "rate_limited"
              ? ft("rate_limited")
              : t("CP-ERR-04"),
      });
  }, [handle, router, t, ft]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (state.kind === "loading") {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6" aria-busy="true">
        <p role="status" className="text-base text-bone-dim">
          {ft("loading")}
        </p>
      </div>
    );
  }
  if (state.kind === "nf") {
    return (
      <section className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-12 text-center">
        <Icon name="ghost" className="size-10 text-bone-dim" />
        <h1 className="text-xl text-bone">{ft("nf")}</h1>
        <Link href="/haunt" className={`${linkBtn} mt-2`}>
          {ft("inv_open_haunt")}
        </Link>
      </section>
    );
  }
  if (state.kind === "needs-claim") {
    return (
      <div className="px-4 py-10">
        <EmptyState
          title={ft("needs_claim")}
          action={
            <Link
              href={`/haunt/claim?next=${encodeURIComponent(`/u/${handle}`)}`}
              className={primaryLinkBtn}
            >
              {ft("claim_cta")}
            </Link>
          }
        />
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="px-4 py-10">
        <ErrorState
          title={state.message}
          live
          action={<PrimaryButton onClick={() => void load()}>{ft("retry")}</PrimaryButton>}
        />
      </div>
    );
  }

  const data = state.data;
  if (data.kind === "self") {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-12 pt-6">
        <SleeveCover
          handle={data.profile.handle}
          displayName={data.profile.displayName}
          costumeId={data.profile.avatar.costumeId}
          photoUrl={data.profile.avatar.kind === "photo" ? data.profile.avatar.url : null}
          epitaph={data.profile.epitaph}
          aside={<p className="text-sm text-ink-soft">{ft("this_is_you")}</p>}
        />
        <ProfileEditor
          profile={data.profile}
          offline={!online}
          onSaved={(p, handleChanged) => {
            if (handleChanged) {
              router.replace(`/u/${encodeURIComponent(p.handle)}`);
              return;
            }
            setState({ kind: "data", data: { ...data, profile: p } });
          }}
        />
        <PolaroidGrid
          items={data.polaroids}
          title={ft("your_polaroids")}
          onChanged={() => void load()}
        />
        <Link href="/settings" className={`${linkBtn} self-start`}>
          <Icon name="settings" className="size-4" />
          {ft("settings_link")}
        </Link>
      </div>
    );
  }

  if (data.kind === "minimal") {
    return <MinimalProfile data={data} offline={!online} onChanged={() => void load()} />;
  }

  return (
    <BondedProfile
      data={data}
      offline={!online}
      lang={lang}
      onChanged={() => void load()}
      onRelit={(c) =>
        setState({
          kind: "data",
          data: {
            ...data,
            bond: {
              ...data.bond,
              flame: c.flame,
              candle: c.candle,
              lastEventAt: serverNow().toISOString(),
              lastEventKind: "relight",
            },
          },
        })
      }
    />
  );
}

function MinimalProfile({
  data,
  offline,
  onChanged,
}: {
  data: Extract<Loaded, { kind: "minimal" }>;
  offline: boolean;
  onChanged: () => void;
}) {
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const [busy, setBusy] = useState(false);
  const p = data.profile;

  const request = async () => {
    setBusy(true);
    const r = await api.post<{ bond: { status: string } }>("/api/bonds/request", {
      handle: p.handle,
    });
    setBusy(false);
    if (!r.ok) {
      toast.error(
        r.code === "bond_exists"
          ? ft("request_failed_exists")
          : r.code === "bond_limit"
            ? ft("request_limit")
            : r.code === "rate_limited"
              ? ft("rate_limited")
              : r.code === "network"
                ? t("CP-ERR-03")
                : t("CP-ERR-04"),
      );
      return;
    }
    if (r.data.bond.status === "active") {
      track("bond_formed");
      toast.success(t("CP-HAUNT-04", { handle: p.displayName }));
      void refreshMe();
    } else toast.success(ft("request_sent_toast"));
    onChanged();
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-12 pt-6">
      <MinimalCard
        handle={p.handle}
        displayName={p.displayName}
        costumeId={p.avatar.costumeId}
        headingLevel={1}
        note={t("CP-PROF-nonbond_note")}
      >
        {data.pending === "outgoing" ? (
          <div className="flex flex-wrap items-center gap-3">
            <Stamp ink="blue" size="sm" seed={`pending:${p.handle}`}>
              {t("CP-HAUNT-request_sent")}
            </Stamp>
            <span className="text-sm text-ink-soft">{ft("pending_note")}</span>
          </div>
        ) : data.pending === "incoming" ? (
          <div className="flex flex-col gap-2">
            <p className="text-base text-ink">{ft("incoming_note", { handle: p.handle })}</p>
            <PrimaryButton
              onClick={() => void request()}
              busy={busy}
              disabled={offline}
              className="self-start"
            >
              {t("CP-HAUNT-accept")}
            </PrimaryButton>
          </div>
        ) : data.canRequest ? (
          <PrimaryButton
            onClick={() => void request()}
            busy={busy}
            disabled={offline}
            icon={<Icon name="user-plus" className="size-4" />}
            className="self-start"
          >
            {t("CP-HAUNT-request_bond")}
          </PrimaryButton>
        ) : null}
      </MinimalCard>
    </div>
  );
}

function BondedProfile({
  data,
  offline,
  lang,
  onChanged,
  onRelit,
}: {
  data: Extract<Loaded, { kind: "bonded" }>;
  offline: boolean;
  lang: "en" | "hinglish" | "hi";
  onChanged: () => void;
  onRelit: (c: RelitCandle) => void;
}) {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const p = data.profile;
  const b = data.bond;
  const [sheet, setSheet] = useState<null | "menu" | "unbind" | "block" | "report" | "tape">(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [note, setNote] = useState("");
  const relit = useCallback(
    (_id: string, c: RelitCandle) => {
      if (c.flame > b.flame) toast.success(ft("remember_toast", { name: p.displayName }));
      onRelit(c);
    },
    [onRelit, b.flame, ft, p.displayName],
  );
  const { relight, busyId } = useRelight(relit, { quietSuccess: true });
  const [nowMs] = useState(() => serverNow().getTime());
  const name = p.displayName;
  const kind = b.lastEventKind ? ft(KIND_KEY[b.lastEventKind]) : "";

  const unbind = async () => {
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/bonds/end", { bondId: b.id });
    setBusy(false);
    if (!r.ok) {
      toast.error(r.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04"));
      return;
    }
    setSheet(null);
    toast(ft("unbind_done"));
    onChanged();
  };
  const block = async () => {
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/blocks", { handle: p.handle });
    setBusy(false);
    if (!r.ok) {
      toast.error(r.code === "network" ? t("CP-ERR-03") : t("CP-ERR-04"));
      return;
    }
    setSheet(null);
    toast(t("CP-SAFE-blocked_done"));
    void refreshMe();
    onChanged();
  };
  const report = async () => {
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/reports", {
      targetType: "profile",
      handle: p.handle,
      reason,
      ...(note.trim() ? { note: note.trim().slice(0, 280) } : {}),
    });
    setBusy(false);
    if (!r.ok) {
      toast.error(
        r.code === "network"
          ? t("CP-ERR-03")
          : r.code === "rate_limited"
            ? ft("rate_limited")
            : t("CP-ERR-04"),
      );
      return;
    }
    setSheet(null);
    setNote("");
    toast.success(t("CP-SAFE-report_confirm"), {
      action: { label: ft("block_too"), onClick: () => setSheet("block") },
      duration: 8000,
    });
  };
  const sendTape = () => {
    try {
      sessionStorage.setItem(PENDING_GHOST_KEY, name);
    } catch {
      /* storage unavailable */
    }
    setSheet(null);
    router.push("/");
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-12 pt-6">
      <SleeveCover
        handle={p.handle}
        displayName={p.displayName}
        costumeId={p.avatar.costumeId}
        photoUrl={p.avatar.kind === "photo" ? p.avatar.url : null}
        band={b.candle}
        flame={b.flame}
        epitaph={p.epitaph}
        aside={
          b.formedAt ? (
            <Stamp ink="blue" size="sm" seed={`since:${b.id}`}>
              {t("CP-PROF-together_since", { date: formatDate(b.formedAt, lang) })}
            </Stamp>
          ) : null
        }
      />

      {/* the shared candle (FR-CANDLE-002/008): a candle in its pool of light, the band word in handwriting */}
      <LightPool
        as="section"
        intensity={b.candle === "ghosting" ? 0.05 : b.flame / 100}
        spread={12}
        className="flex flex-col gap-4 py-2"
      >
        <h2 id="candle-title" className="sr-only">
          {candleAriaLabel(b.candle, b.flame, name)}
        </h2>
        <div className="flex items-end gap-4">
          <Candle flame={b.flame} band={b.candle} size="lg" decorative />
          <div className="min-w-0 flex-1 pb-1">
            <p aria-hidden="true" className="font-hand text-hand text-bone">
              {(lang === "en"
                ? BAND_WORD[b.candle]
                : t(CANDLE_LABEL[b.candle])
              ).toLocaleLowerCase()}
            </p>
            <p className="mt-1 text-base text-bone">{t(CANDLE_LINE[b.candle], { name })}</p>
            <p className="mt-1 text-sm text-bone-dim">
              {kind
                ? t("CP-CANDLE-last_lit", { ago: agoDays(b.lastEventAt, nowMs, ft), game: kind })
                : t("CP-CANDLE-last_together", { ago: agoDays(b.lastEventAt, nowMs, ft) })}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <BondActions
              handle={p.handle}
              name={name}
              bondId={b.id}
              disabled={offline}
              busy={busyId === b.id}
              onRelight={(id) => void relight(id)}
            />
          </div>
          <button
            type="button"
            onClick={() => setSheet("menu")}
            aria-label={ft("more_actions", { handle: p.handle })}
            aria-haspopup="dialog"
            className="key key-ghost size-11 min-h-11 shrink-0 px-0"
          >
            <Icon name="more" className="size-5" />
          </button>
        </div>
        {b.candle === "ghosting" ? (
          <GhostButton
            block
            onClick={() => setSheet("tape")}
            icon={<Icon name="ghost" className="size-4" />}
          >
            {t("CP-CANDLE-send_tape")}
          </GhostButton>
        ) : null}
      </LightPool>

      {data.mutualBonds.length > 0 ? (
        <section aria-labelledby="mutual-title">
          <h2 id="mutual-title" className="mb-3 text-xl text-bone">
            {ft("mutual")}
          </h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {data.mutualBonds.map((m) => (
              <li key={m.handle}>
                <Link
                  href={`/u/${encodeURIComponent(m.handle)}`}
                  className="flex min-h-11 items-center gap-2 text-sm text-bone no-underline hover-fine:underline"
                >
                  <CostumeAvatar costumeId={m.costumeId} size={36} alt="" />@{m.handle}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <PolaroidGrid items={data.polaroids} title={ft("polaroids")} onChanged={onChanged} />
      <GamesTogether record={data.record} />

      {/* ⋯ menu: Unbind, Block, Report (§8.3 item 7) */}
      <Sheet
        open={sheet === "menu"}
        onOpenChange={(o) => setSheet(o ? "menu" : null)}
        title={ft("more_actions", { handle: p.handle })}
      >
        <div className="flex flex-col gap-2">
          <GhostButton
            block
            onClick={() => setSheet("unbind")}
            icon={<Icon name="unlink" className="size-4" />}
            disabled={offline}
          >
            {t("CP-PROF-unbind")}
          </GhostButton>
          <GhostButton
            block
            onClick={() => setSheet("block")}
            icon={<Icon name="ban" className="size-4" />}
            disabled={offline}
          >
            {t("CP-PROF-block")}
          </GhostButton>
          <GhostButton
            block
            onClick={() => setSheet("report")}
            icon={<Icon name="flag" className="size-4" />}
            disabled={offline}
          >
            {t("CP-PROF-report")}
          </GhostButton>
        </div>
      </Sheet>
      <ConfirmSheet
        open={sheet === "unbind"}
        onOpenChange={(o) => setSheet(o ? "unbind" : null)}
        title={ft("unbind_title", { handle: p.handle })}
        body={ft("unbind_body")}
        confirmLabel={t("CP-PROF-unbind")}
        cancelLabel={ft("cancel")}
        onConfirm={() => void unbind()}
        busy={busy}
      />
      <ConfirmSheet
        open={sheet === "block"}
        onOpenChange={(o) => setSheet(o ? "block" : null)}
        title={`${t("CP-PROF-block")} @${p.handle}`}
        body={t("CP-SAFE-03", { handle: `@${p.handle}` })}
        confirmLabel={t("CP-PROF-block")}
        cancelLabel={ft("cancel")}
        onConfirm={() => void block()}
        busy={busy}
      />
      <ConfirmSheet
        open={sheet === "tape"}
        onOpenChange={(o) => setSheet(o ? "tape" : null)}
        title={ft("send_tape_title", { name })}
        body={ft("send_tape_body", { name })}
        confirmLabel={ft("send_tape_go")}
        cancelLabel={ft("cancel")}
        onConfirm={sendTape}
      />
      <ConfirmSheet
        open={sheet === "report"}
        onOpenChange={(o) => setSheet(o ? "report" : null)}
        title={ft("report_title", { handle: p.handle })}
        confirmLabel={ft("report_send")}
        cancelLabel={ft("cancel")}
        onConfirm={() => void report()}
        busy={busy}
      >
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-base font-semibold text-bone">{ft("report_reason")}</legend>
          {REPORT_REASONS.map((r) => (
            <label
              key={r}
              className="flex min-h-11 cursor-pointer items-center gap-3 px-2 text-base text-bone"
            >
              <input
                type="radio"
                name="report-reason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
              />
              {ft(REASON_KEY[r])}
            </label>
          ))}
        </fieldset>
        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor="report-note" className="text-base font-semibold text-bone">
            {ft("report_note")}
          </label>
          <p id="report-note-hint" className="text-sm text-bone-dim">
            {ft("report_note_hint")}
          </p>
          <textarea
            id="report-note"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 280))}
            maxLength={280}
            rows={3}
            aria-describedby="report-note-hint"
            className="px-3 py-2 text-base"
          />
          <p className="self-end text-sm tabular-nums text-bone-dim">{note.length}/280</p>
        </div>
        <SafetyLink className="mt-3" />
      </ConfirmSheet>
    </div>
  );
}
