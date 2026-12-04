"use client";
// /t/[token] — tape landing (§17.2.2, §10.5.1, FR-CURSE-001…007, FR-TAPE-001…007, FR-LINK-002; brief §5 H1, §6 /t).
// The server GET only read the invite; nothing changes until a human taps. The passer's first name comes from the
// `#f=` fragment, read on this device only (never sent). Errors never reveal whether a token existed: unknown and
// expired links look the same.
//
// The look: the tape plays on a TV over the VCR deck (TapePlayer, H1). Language and Calm switches sit on the VCR panel,
// so they're reachable before anything else. When the tape ends (or on SKIP) the rules arrive on a RentalSlip that asks
// one thing at a time: first 18+ and the "RENTED · DUE {date}" stamp (the button keeps its name "Accept the tape"),
// then, on the same slip, the optional city opt-in. The single claim POST carries that answer (brief §6: the city
// opt-in moved after Accept; same request, same fields).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CurseClaimResponse } from "@sd/contracts";
import { RentalSlip, Sleeve, Stamp, StampBox, TV } from "@/components/objects";
import { CalmToggle, ErrorState, PrimaryButton, toast } from "@/components/shared";
import { LanguageSwitch } from "@/components/shared/LanguageSwitch";
import { NoiseCanvas } from "@/components/tape/NoiseCanvas";
import { Scanlines } from "@/components/tape/Scanlines";
import { TapePlayer, type TapeCaption } from "@/components/tape/TapePlayer";
import { H1_CAPTION_AT } from "@/lib/fx/timelines/h1";
import { reportClientEvent } from "@/lib/analytics";
import { api, newId } from "@/lib/api";
import { addLocalNodeId } from "@/lib/ghosts";
import { refreshMe } from "@/lib/hooks/useMe";
import { ensureSession } from "@/lib/supabase/client";
import { useFeatureT, useT } from "@/lib/i18n";
import { copyText, isInAppBrowser, readFragment } from "@/lib/share";
import { StartTapeButton } from "./StartTapeButton";
import { markFlow, rememberAgeOk, useClientValue, useDeviceAgeOk } from "./local";
import { CURSE_STRINGS } from "./strings";
import { AgeCheckbox, PrivacyLine, StatusLine, useErrorText } from "./ui";

type Props = { token: string; live: boolean; depth: number | null; parentCity: string | null };

type Failure =
  | { kind: "claimed" }
  | { kind: "cursed" }
  | { kind: "self" }
  | { kind: "expired" }
  | { kind: "ancestor" }
  | { kind: "other"; text: string };

const DAY_MS = 86_400_000;

/** "11 DEC": the due date printed on the RENTED stamp, in the viewer's timezone. */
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

/** The switches printed on the VCR panel (brief §6 /t: reachable before the tape plays). */
export function DeckSwitches() {
  const ft = useFeatureT(CURSE_STRINGS);
  return (
    <div
      className="flex w-full flex-wrap items-center gap-x-4 gap-y-2"
      role="group"
      aria-label={ft("tape_settings")}
    >
      <LanguageSwitch hideLabel className="min-w-[232px] flex-1" />
      <CalmToggle label={ft("calm_label")} description="" className="w-auto flex-1 py-0" />
    </div>
  );
}

export function TapeLanding({ token, live, depth }: Props) {
  const router = useRouter();
  const { t, lang } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const errorText = useErrorText();
  const inApp = useClientValue(isInAppBrowser, false);
  const fromName = useClientValue(() => readFragment("f"), null, ["hashchange"]);
  const deviceAge = useDeviceAgeOk();
  const [ended, setEnded] = useState(false);
  const [age, setAge] = useState<boolean | null>(null);
  const ageChecked = age ?? deviceAge;
  const [ageError, setAgeError] = useState<string | null>(null);
  // One decision at a time: "rules" (18+ and the stamp) → "city" (optional opt-in) → the claim.
  const [stage, setStage] = useState<"rules" | "city">("rules");
  const [stampKey, setStampKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [due, setDue] = useState("");
  const cityChoice = useRef(false);
  const intent = useRef<string | null>(null);
  const reported = useRef(false);
  const ageRef = useRef<HTMLInputElement>(null);
  const rulesRef = useRef<HTMLHeadingElement>(null);
  const cityRef = useRef<HTMLParagraphElement>(null);

  const counter = (depth ?? 0) + 1;
  const captions: TapeCaption[] = [
    { atMs: H1_CAPTION_AT[0], text: t("CP-TAPE-02") },
    { atMs: H1_CAPTION_AT[1], text: t("CP-TAPE-03") },
    { atMs: H1_CAPTION_AT[2], text: t("CP-TAPE-04") },
    { atMs: H1_CAPTION_AT[3], text: t("CP-TAPE-caption_promise") },
  ];

  useEffect(() => {
    if (ended) rulesRef.current?.focus({ preventScroll: false });
  }, [ended]);
  useEffect(() => {
    if (stage === "city") cityRef.current?.focus({ preventScroll: false });
  }, [stage]);

  function stampAccept() {
    if (!ageChecked) {
      setAgeError(t("CP-SAFE-age_required"));
      // The StampBox lands its stamp on tap; remount it so a refused tap leaves the box empty.
      setStampKey((k) => k + 1);
      window.setTimeout(() => ageRef.current?.focus(), 0);
      return;
    }
    setAgeError(null);
    setDue(dueDate(Date.now(), lang));
    // Let the stamp land (120 ms) before the next question replaces the box.
    window.setTimeout(() => setStage("city"), 320);
  }

  async function claim(cityOptIn: boolean) {
    cityChoice.current = cityOptIn;
    setBusy(true);
    setFailure(null);
    intent.current ??= newId();
    // ensureSession() also runs inside api.post (auth "session"), so a failed INSERT TAPE sign-in is retried here.
    const r = await api.post<CurseClaimResponse>("/api/curse/claim", {
      token,
      ageOk: true,
      cityOptIn,
      clientEventId: intent.current,
    });
    if (r.ok) {
      rememberAgeOk();
      await addLocalNodeId(r.data.node.id);
      markFlow(r.data.node.id);
      await refreshMe();
      router.push("/curse");
      return;
    }
    setBusy(false);
    if (r.code !== "network") intent.current = null;
    switch (r.code) {
      case "already_claimed":
        return setFailure({ kind: "claimed" });
      case "already_cursed":
        return setFailure({ kind: "cursed" });
      case "self_claim":
        return setFailure({ kind: "self" });
      case "invite_expired":
      case "not_found":
        return setFailure({ kind: "expired" });
      case "illegal_transition":
        return setFailure({ kind: "ancestor" });
      case "age_required":
        setStage("rules");
        setStampKey((k) => k + 1);
        setAgeError(t("CP-SAFE-age_required"));
        ageRef.current?.focus();
        return;
      default:
        return setFailure({ kind: "other", text: errorText(r) });
    }
  }

  async function copyLink() {
    const ok = await copyText(window.location.href);
    toast(ok ? t("CP-SHARE-copied") : ft("share_failed"));
  }

  const inAppNotice = inApp ? (
    <aside
      className="paper-card on-paper flex flex-col gap-2 px-4 py-3"
      role="note"
      aria-labelledby="inapp-title"
    >
      <h2 id="inapp-title" className="text-lg text-ink">
        {t("CP-HOME-open_browser")}
      </h2>
      <p className="text-sm text-ink-soft">{ft("tape_inapp_body")}</p>
      <button
        type="button"
        className="ink-link self-start text-base font-semibold text-ink"
        onClick={() => void copyLink()}
      >
        {ft("tape_inapp_copy")}
      </button>
    </aside>
  ) : null;

  // A link that is no longer live: the crumbled tape (never says whether it existed).
  if (!live) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-gutter py-8">
        {inAppNotice}
        <TV ratio={4 / 3} className="w-full">
          <NoiseCanvas opacity={0.16} fps={12} />
          <Scanlines />
          <p className="absolute inset-0 grid place-items-center px-4 text-center font-osd text-osd uppercase text-bone chroma">
            {ft("tape_crumbled_title")}
          </p>
        </TV>
        <h1 className="text-2xl text-bone">{t("CP-ERR-02")}</h1>
        <StartTapeButton label={ft("tape_start_own")} fromUsedInvite />
        <Link href="/about" className="ink-link text-sm text-bone-dim">
          {ft("tape_what")}
        </Link>
      </div>
    );
  }

  const player = (
    <TapePlayer
      vcrClockLabel={ft("vcr_clock_sr", { d: 7, h: 0, m: 0 })}
      vcrCopiesTitle={ft("vcr_copies")}
      vcrCopiesLabel={ft("vcr_copies_sr", { n: 0 })}
      counter={counter}
      fromName={fromName ?? undefined}
      captions={captions}
      insertLabel={t("CP-TAPE-01")}
      deck={<DeckSwitches />}
      cassetteLabel={ft("tape_label")}
      cassetteSubLabel={ft("tape_sublabel")}
      passedPre={ft("tape_passed_pre")}
      passedPost={ft("tape_passed_post")}
      passedPostOne={ft("tape_passed_post_one")}
      skipLabel={ft("tape_skip")}
      captionsLabel={ft("tape_captions")}
      dayLabel={ft("tape_day")}
      fromLabel={ft("tape_from")}
      onInsert={() => {
        // FR-CURSE-001: the anonymous session exists from INSERT TAPE on; claim retries it if this one fails.
        void ensureSession().catch(() => undefined);
        if (!reported.current) {
          reported.current = true;
          reportClientEvent("tape_opened", { channel: "direct" });
        }
      }}
      onEnded={() => setEnded(true)}
      onSkip={() => setEnded(true)}
    />
  );

  return (
    <div className="mx-auto w-full max-w-md px-gutter py-4 md:grid md:max-w-5xl md:grid-cols-[minmax(0,min(420px,calc((100dvh-360px)*0.8)))_minmax(0,1fr)] md:items-start md:gap-10 md:px-gutter-laptop md:py-8">
      <h1 className="sr-only">{t("CP-TAPE-og_title")}</h1>
      <p className="sr-only">{ft("tape_counter_sr", { n: counter })}</p>
      <div className="flex flex-col gap-4">
        {inAppNotice}
        {player}
      </div>

      <div className="mt-6 flex flex-col gap-4 md:mt-0 md:pt-6">
        {ended ? (
          failure ? (
            <FailureCard failure={failure} onRetry={() => void claim(cityChoice.current)} />
          ) : (
            <RentalSlip
              enter
              seed={`rules-${token.slice(0, 4)}`}
              titleId="rules-slip"
              title={ft("tape_slip_title")}
              className="md:max-w-lg"
              stamps={
                stage === "rules" ? (
                  <StampBox
                    key={stampKey}
                    stamp={ft("tape_stamp_rented", { date: due || "…" })}
                    block
                    onClick={stampAccept}
                  >
                    {t("CP-TAPE-09")}
                  </StampBox>
                ) : (
                  <div className="flex w-full flex-col gap-3">
                    <div className="flex min-h-14 items-center gap-3 px-3">
                      <Stamp ink="red" size="sm" seed="rented">
                        {ft("tape_stamp_rented", { date: due })}
                      </Stamp>
                    </div>
                    <p ref={cityRef} tabIndex={-1} className="font-semibold text-ink outline-none">
                      {ft("tape_city_title")}
                    </p>
                    <p className="text-base text-ink">{ft("tape_city_label")}?</p>
                    <p className="text-sm text-ink-soft">{ft("tape_city_hint")}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void claim(false)}
                        className="key key-lantern w-full"
                      >
                        {ft("tape_city_no")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void claim(true)}
                        className="key key-ghost w-full"
                      >
                        {ft("tape_city_yes")}
                      </button>
                    </div>
                    <StatusLine tone="paper">{busy ? ft("tape_claiming") : null}</StatusLine>
                  </div>
                )
              }
            >
              <h2
                id="rules-title"
                ref={rulesRef}
                tabIndex={-1}
                className="text-2xl text-ink outline-none"
              >
                {ft("tape_rules_title")}
              </h2>
              <ol className="flex list-none flex-col gap-3">
                {(["CP-TAPE-05", "CP-TAPE-06", "CP-TAPE-07"] as const).map((id, i) => (
                  <li key={id} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="font-spine text-lg leading-7 text-stamp-blue"
                    >
                      {i + 1}.
                    </span>
                    <span className="measure text-base text-ink">{t(id)}</span>
                  </li>
                ))}
              </ol>
              {fromName ? (
                <p className="-rotate-1 self-start font-hand text-hand text-stamp-blue">
                  {t("CP-TAPE-08", { name: fromName })}
                </p>
              ) : null}
              {stage === "rules" ? (
                <>
                  <AgeCheckbox
                    checked={ageChecked}
                    onChange={(v) => {
                      setAge(v);
                      if (v) setAgeError(null);
                    }}
                    error={ageError}
                    hint={ft("age_hint")}
                    inputRef={ageRef}
                    tone="paper"
                  />
                  <PrivacyLine tone="paper" />
                </>
              ) : null}
            </RentalSlip>
          )
        ) : null}
        <StatusLine />
      </div>
    </div>
  );
}

function FailureCard({ failure, onRetry }: { failure: Failure; onRetry: () => void }) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  switch (failure.kind) {
    case "claimed":
      // An empty sleeve: someone else rented this one. Same copy and the same way out as before.
      return (
        <div role="alert" className="flex flex-col gap-4">
          <Sleeve
            title={t("CP-ERR-claimed_title")}
            titleId="claimed-title"
            className="relative max-w-lg"
          >
            <div className="flex min-h-24 items-center justify-center">
              <Stamp ink="red" size="lg" land seed="rented-out">
                {ft("tape_rented_out")}
              </Stamp>
            </div>
            <p className="text-base text-ink">{t("CP-ERR-01")}</p>
          </Sleeve>
          <StartTapeButton label={t("CP-HOME-start_tape")} fromUsedInvite />
        </div>
      );
    case "expired":
      return (
        <ErrorState
          live
          title={ft("tape_crumbled_title")}
          body={t("CP-ERR-02")}
          action={<StartTapeButton label={ft("tape_start_own")} fromUsedInvite />}
        />
      );
    case "ancestor":
      return (
        <ErrorState
          live
          title={ft("tape_crumbled_title")}
          body={ft("tape_ancestor")}
          action={<StartTapeButton label={ft("tape_start_own")} fromUsedInvite />}
        />
      );
    case "cursed":
      return (
        <ErrorState
          live
          title={t("CP-ERR-07")}
          action={
            <Link href="/curse" className="key key-lantern no-underline">
              {ft("tape_go_mine")}
            </Link>
          }
        />
      );
    case "self":
      return (
        <ErrorState
          live
          title={t("CP-ERR-08")}
          action={
            <Link href="/curse" className="key key-ghost no-underline">
              {ft("tape_go_mine")}
            </Link>
          }
        />
      );
    default:
      return (
        <ErrorState
          live
          title={failure.text}
          action={<PrimaryButton onClick={onRetry}>{ft("retry")}</PrimaryButton>}
        />
      );
  }
}
