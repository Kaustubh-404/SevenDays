"use client";
// /haunt/claim (§17.2.10; FR-PROF-001…005, FR-PROF-009, FR-SAFE-001): a 3-step setup — @handle, costume (or a photo,
// P2), then display name + epitaph + 18+. Dressing up is how you come in.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Camera, Lock } from "@/components/shared/icons";
import { DEFAULT_COSTUME, type CostumeId, type HauntClaimResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { processImage, type ProcessedImage } from "@/lib/image";
import { track } from "@/lib/analytics";
import { useT, useFeatureT } from "@/lib/i18n";
import { CostumePicker } from "@/components/costumes";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import { GhostButton, PrimaryButton, toast } from "@/components/shared";
import { rememberAgeOk, useDeviceAgeOk } from "@/features/curse/local";
import { hauntStrings } from "./strings";
import { HandleField, type HandleStatus } from "./HandleField";
import { profileErrorText, uploadAvatar } from "./actions";
import { browserTz, readNextParam, safeNext, validDisplayName } from "./util";

type Step = 1 | 2 | 3;

const destination = (fallback: string) =>
  safeNext(readNextParam(), window.location.origin) ?? fallback;

export function ClaimFlow() {
  const router = useRouter();
  const { t } = useT();
  const ft = useFeatureT(hauntStrings);
  const { me, loading } = useMe();
  const uid = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [step, setStep] = useState<Step>(1);
  const [handle, setHandle] = useState("");
  const [handleStatus, setHandleStatus] = useState<HandleStatus>("idle");
  const [costume, setCostume] = useState<CostumeId>(DEFAULT_COSTUME);
  const [photo, setPhoto] = useState<{ img: ProcessedImage; url: string } | null>(null);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [epitaph, setEpitaph] = useState("");
  const deviceAgeOk = useDeviceAgeOk();
  const [ageOkTicked, setAgeOk] = useState(false);
  const ageOk = ageOkTicked || deviceAgeOk;
  const [saveAfter, setSaveAfter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // Already have a Haunt → straight on.
  useEffect(() => {
    if (!loading && me?.profile && !busy && !leaving) router.replace(destination("/haunt"));
  }, [loading, me, busy, leaving, router]);

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );

  const go = (s: Step) => {
    setStep(s);
    setError(null);
    window.requestAnimationFrame(() => headingRef.current?.focus());
  };

  const pickPhoto = async (file: File | undefined) => {
    setPhotoErr(null);
    if (!file) return;
    try {
      const img = await processImage(file, "avatar");
      setPhoto({ img, url: URL.createObjectURL(img.blob) });
    } catch {
      setPhotoErr(t("CP-ERR-06"));
    }
  };

  const handleOk = handleStatus === "free" || handleStatus === "unknown";
  const nameOk = validDisplayName(name);
  const epitaphOk = epitaph.trim().length <= 80;

  const submit = async () => {
    if (!nameOk) {
      setNameTouched(true);
      return;
    }
    if (!ageOk) {
      setError(t("CP-SAFE-age_required"));
      return;
    }
    setBusy(true);
    setError(null);
    const tz = browserTz();
    const r = await api.post<HauntClaimResponse>("/api/haunt/claim", {
      handle,
      displayName: name.trim(),
      ...(epitaph.trim() ? { epitaph: epitaph.trim() } : {}),
      costumeId: costume,
      ...(tz ? { tz } : {}),
      ageOk,
    });
    if (!r.ok) {
      setBusy(false);
      if (r.code === "handle_taken") {
        setHandleStatus("taken");
        go(1);
        return;
      }
      setError(profileErrorText(r.code, ft, t));
      return;
    }
    setLeaving(true);
    rememberAgeOk(); // the 18+ answer is kept on this device, so /r#join doesn't ask again
    track("haunt_claimed");
    if (photo) {
      const up = await uploadAvatar(photo.img);
      if (!up.ok) toast(ft("photo_failed_after"));
    }
    await refreshMe();
    router.replace(destination(saveAfter ? "/settings#save" : "/haunt"));
  };

  // The form paints straight away (it is also the server HTML) instead of a "Loading…" line: a first-time visitor
  // sees it at once, and someone who already has a Haunt is sent on by the effect above as soon as /api/me answers.
  if (!loading && me?.profile && !leaving) {
    return (
      <p role="status" className="px-4 py-10 text-center text-base text-bone-dim">
        {ft("loading")}
      </p>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-12 pt-6">
      <p className="font-spine text-sm text-bone-dim">{ft("step", { n: step })}</p>
      <div aria-hidden="true" className="mt-2 grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={`h-1 rounded-paper ${n <= step ? "bg-lantern" : "bg-surface-2"}`}
          />
        ))}
      </div>
      <h1 ref={headingRef} tabIndex={-1} className="mt-5 text-2xl text-bone outline-none">
        {ft("claim_title")}
      </h1>
      <p className="mt-1 text-base text-bone-dim">{ft("claim_intro")}</p>

      <form
        className="light-pool mt-6 flex flex-col gap-6 py-2 [--pool-spread:12px]"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 1 && handleOk) go(2);
          else if (step === 2) go(3);
          else if (step === 3) void submit();
        }}
      >
        {step === 1 ? (
          <HandleField
            label={t("CP-PROF-01")}
            value={handle}
            onChange={setHandle}
            status={handleStatus}
            onStatus={setHandleStatus}
            autoFocus
          />
        ) : null}

        {step === 2 ? (
          <>
            <CostumePicker
              value={costume}
              onChange={setCostume}
              legend={t("CP-PROF-02")}
              hint={ft("costume_hint")}
            />
            <fieldset className="flex flex-col gap-3 pt-2">
              <legend className="px-1 text-base font-semibold text-bone">
                {ft("photo_title")}
              </legend>
              <p id={`${uid}-photo-note`} className="flex items-start gap-2 text-sm text-bone-dim">
                <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {ft("photo_note")}
              </p>
              {photo ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
                  <img
                    src={photo.url}
                    alt={ft("photo_preview_alt")}
                    width={64}
                    height={64}
                    className="size-16 rounded-full object-cover"
                  />
                  <div className="flex flex-col gap-1">
                    <p className="text-sm text-bone">{ft("photo_chosen")}</p>
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      className="ink-link self-start px-1 text-sm text-bone"
                    >
                      {ft("photo_remove")}
                    </button>
                  </div>
                </div>
              ) : (
                <label className="key key-ghost min-h-11 cursor-pointer self-start px-4 text-sm normal-case tracking-normal has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-dark">
                  <Camera aria-hidden="true" className="size-4" />
                  {ft("photo_pick")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    aria-describedby={`${uid}-photo-note`}
                    className="sr-only"
                    onChange={(e) => void pickPhoto(e.target.files?.[0])}
                  />
                </label>
              )}
              {photoErr ? (
                <p role="alert" className="text-sm text-lantern">
                  {photoErr}
                </p>
              ) : null}
            </fieldset>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <div className="flex items-center gap-3">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                <img
                  src={photo.url}
                  alt=""
                  width={56}
                  height={56}
                  className="size-14 rounded-full object-cover"
                />
              ) : (
                <CostumeAvatar costumeId={costume} size={56} alt="" />
              )}
              <p className="font-hand text-hand text-bone">@{handle}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-name`} className="text-base font-semibold text-bone">
                {ft("name_label")}
              </label>
              <p id={`${uid}-name-hint`} className="text-sm text-bone-dim">
                {ft("name_hint")}
              </p>
              <input
                id={`${uid}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setNameTouched(true)}
                maxLength={30}
                autoComplete="nickname"
                autoFocus
                aria-invalid={(nameTouched && !nameOk) || undefined}
                aria-describedby={`${uid}-name-hint${nameTouched && !nameOk ? ` ${uid}-name-err` : ""}`}
                className="min-h-12 px-3 text-base"
              />
              {nameTouched && !nameOk ? (
                <p id={`${uid}-name-err`} role="alert" className="text-sm text-lantern">
                  {ft("name_invalid")}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${uid}-epitaph`} className="text-base font-semibold text-bone">
                {ft("epitaph_label")}
              </label>
              <p id={`${uid}-epitaph-hint`} className="text-sm text-bone-dim">
                {ft("epitaph_hint")}
              </p>
              <input
                id={`${uid}-epitaph`}
                value={epitaph}
                onChange={(e) => setEpitaph(e.target.value.replace(/[\r\n]+/g, " "))}
                maxLength={80}
                placeholder={t("CP-PROF-03")}
                aria-describedby={`${uid}-epitaph-hint ${uid}-epitaph-count`}
                className="min-h-12 px-3 font-hand text-xl"
              />
              <p
                id={`${uid}-epitaph-count`}
                className="self-end text-sm tabular-nums text-bone-dim"
              >
                {epitaph.length}/80
              </p>
            </div>
            {deviceAgeOk ? null : (
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-base text-bone">
                <input
                  type="checkbox"
                  checked={ageOkTicked}
                  onChange={(e) => setAgeOk(e.target.checked)}
                  className="mt-0.5 shrink-0"
                  required
                />
                <span>{t("CP-SAFE-01")}</span>
              </label>
            )}
            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-bone-dim">
              <input
                type="checkbox"
                checked={saveAfter}
                onChange={(e) => setSaveAfter(e.target.checked)}
                className="mt-0.5 shrink-0"
              />
              <span>{ft("save_optional")}</span>
            </label>
          </>
        ) : null}

        {error ? (
          <p role="alert" className="paper on-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {step > 1 ? (
            <GhostButton onClick={() => go((step - 1) as Step)} disabled={busy}>
              {ft("back")}
            </GhostButton>
          ) : (
            <span className="hidden sm:block" />
          )}
          {step < 3 ? (
            <PrimaryButton type="submit" disabled={step === 1 && !handleOk}>
              {ft("next")}
            </PrimaryButton>
          ) : (
            <PrimaryButton type="submit" busy={busy} disabled={!epitaphOk}>
              {ft("claim_btn")}
            </PrimaryButton>
          )}
        </div>
      </form>

      <p className="mt-4 flex items-start gap-2 text-sm text-bone-dim">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-lantern" />
        <span>
          {t("CP-PROF-04")}{" "}
          <Link href="/about#privacy" className="ink-link text-bone">
            {ft("privacy_link")}
          </Link>
        </span>
      </p>
    </div>
  );
}
