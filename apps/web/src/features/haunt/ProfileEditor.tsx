"use client";
// Your own profile (§17.2.11, FR-PROF-003…005, FR-PROF-009): display name, epitaph, costume, photo avatar, and the
// once-per-30-days handle change.
import { useId, useState } from "react";
import { Camera, Lock } from "@/components/shared/icons";
import { HANDLE_CHANGE_EVERY_MS, type CostumeId, type ProfileDto } from "@sd/contracts";
import { api } from "@/lib/api";
import { refreshMe, useMe } from "@/lib/hooks/useMe";
import { useT, useFeatureT } from "@/lib/i18n";
import { CostumePicker } from "@/components/costumes";
import { GhostButton, PrimaryButton, toast } from "@/components/shared";
import { hauntStrings } from "./strings";
import { HandleField, type HandleStatus } from "./HandleField";
import { profileErrorText, uploadAvatar } from "./actions";
import { formatDate, validDisplayName } from "./util";

export function ProfileEditor({
  profile,
  offline,
  onSaved,
}: {
  profile: ProfileDto;
  offline: boolean;
  onSaved: (p: ProfileDto, handleChanged: boolean) => void;
}) {
  const { t, lang } = useT();
  const ft = useFeatureT(hauntStrings);
  const { me } = useMe();
  const uid = useId();

  const [name, setName] = useState(profile.displayName);
  const [epitaph, setEpitaph] = useState(profile.epitaph ?? "");
  const [costume, setCostume] = useState<CostumeId>(profile.avatar.costumeId);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);

  const [newHandle, setNewHandle] = useState(profile.handle);
  const [hStatus, setHStatus] = useState<HandleStatus>("idle");
  const [hBusy, setHBusy] = useState(false);
  const [hErr, setHErr] = useState<string | null>(null);

  const changedAt = me?.profile?.handleChangedAt ?? null;
  const nextChange = changedAt ? new Date(Date.parse(changedAt) + HANDLE_CHANGE_EVERY_MS) : null;
  const [mountedAt] = useState(() => Date.now());
  const tooSoon = nextChange !== null && nextChange.getTime() > mountedAt;

  const nameOk = validDisplayName(name);
  const dirty =
    name.trim() !== profile.displayName ||
    epitaph.trim() !== (profile.epitaph ?? "") ||
    costume !== profile.avatar.costumeId;

  const save = async () => {
    if (!nameOk) {
      setErr(ft("name_invalid"));
      return;
    }
    setSaving(true);
    setErr(null);
    const body: { displayName?: string; epitaph?: string | null; costumeId?: CostumeId } = {};
    if (name.trim() !== profile.displayName) body.displayName = name.trim();
    if (epitaph.trim() !== (profile.epitaph ?? "")) body.epitaph = epitaph.trim() || null;
    if (costume !== profile.avatar.costumeId) body.costumeId = costume;
    const r = await api.patch<{ profile: ProfileDto }>("/api/profile", body);
    setSaving(false);
    if (!r.ok) {
      setErr(profileErrorText(r.code, ft, t));
      return;
    }
    toast.success(ft("saved_toast"));
    void refreshMe();
    onSaved(r.data.profile, false);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoErr(null);
    const r = await uploadAvatar(file);
    setPhotoBusy(false);
    if (!r.ok) {
      setPhotoErr(
        r.reason === "image"
          ? t("CP-ERR-06")
          : r.err
            ? profileErrorText(r.err.code, ft, t)
            : t("CP-ERR-04"),
      );
      return;
    }
    toast.success(ft("photo_set"));
    void refreshMe();
    onSaved(r.profile, false);
  };

  const switchToCostume = async () => {
    setPhotoBusy(true);
    const r = await api.patch<{ profile: ProfileDto }>("/api/profile", { avatarKind: "costume" });
    setPhotoBusy(false);
    if (!r.ok) {
      setPhotoErr(profileErrorText(r.code, ft, t));
      return;
    }
    toast(ft("photo_removed"));
    void refreshMe();
    onSaved(r.data.profile, false);
  };

  const changeHandle = async () => {
    if (newHandle === profile.handle || (hStatus !== "free" && hStatus !== "unknown")) return;
    setHBusy(true);
    setHErr(null);
    const r = await api.patch<{ profile: ProfileDto }>("/api/profile", { handle: newHandle });
    setHBusy(false);
    if (!r.ok) {
      if (r.code === "handle_change_too_soon")
        setHErr(
          `${ft("handle_rule")} ${nextChange ? ft("handle_next", { date: formatDate(nextChange.toISOString(), lang) }) : ""}`.trim(),
        );
      else if (r.code === "handle_taken") setHStatus("taken");
      else if (r.code === "handle_invalid" || r.code === "invalid_request") setHStatus("invalid");
      else setHErr(profileErrorText(r.code, ft, t));
      return;
    }
    toast.success(ft("handle_changed", { handle: r.data.profile.handle }));
    await refreshMe();
    onSaved(r.data.profile, true);
  };

  return (
    <section aria-labelledby={`${uid}-edit`} className="flex flex-col gap-8 pt-2">
      <h2 id={`${uid}-edit`} className="text-xl font-bold [font-stretch:87.5%] text-bone">
        {ft("edit_title")}
      </h2>

      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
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
            onChange={(e) => {
              setName(e.target.value);
              setErr(null);
            }}
            maxLength={30}
            aria-invalid={!nameOk || undefined}
            aria-describedby={`${uid}-name-hint`}
            className="min-h-12 px-3 text-base"
          />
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
            aria-describedby={`${uid}-epitaph-hint`}
            className="min-h-12 px-3 font-hand text-xl"
          />
        </div>
        <CostumePicker
          value={costume}
          onChange={setCostume}
          legend={t("CP-PROF-02")}
          hint={ft("costume_hint")}
        />
        {err ? (
          <p role="alert" className="text-sm text-lantern">
            {err}
          </p>
        ) : null}
        <PrimaryButton
          type="submit"
          busy={saving}
          disabled={!dirty || offline}
          className="self-start"
        >
          {ft("save_changes")}
        </PrimaryButton>
      </form>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-bold text-bone">{ft("photo_title")}</legend>
        <p className="flex items-start gap-2 text-sm text-bone-dim">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {ft("photo_note")}
        </p>
        <div className="flex flex-wrap gap-2" aria-live="polite">
          <label
            aria-disabled={photoBusy || offline || undefined}
            className={`key key-ghost min-h-11 cursor-pointer px-4 text-sm normal-case tracking-normal has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-dark ${photoBusy || offline ? "pointer-events-none opacity-50" : ""}`}
          >
            <Camera aria-hidden="true" className="size-4" />
            {photoBusy ? ft("photo_uploading") : ft("photo_upload")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="sr-only"
              disabled={photoBusy || offline}
              onChange={(e) => {
                void upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {profile.avatar.kind === "photo" ? (
            <GhostButton onClick={() => void switchToCostume()} disabled={photoBusy || offline}>
              {ft("photo_remove")}
            </GhostButton>
          ) : null}
        </div>
        {photoErr ? (
          <p role="alert" className="text-sm text-lantern">
            {photoErr}
          </p>
        ) : null}
      </fieldset>

      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void changeHandle();
        }}
      >
        <HandleField
          label={ft("handle_new_label")}
          value={newHandle}
          onChange={setNewHandle}
          status={hStatus}
          onStatus={setHStatus}
          currentHandle={profile.handle}
          disabled={tooSoon || offline}
        />
        <p className="text-sm text-bone-dim">
          {ft("handle_rule")}
          {tooSoon && nextChange
            ? ` ${ft("handle_next", { date: formatDate(nextChange.toISOString(), lang) })}`
            : ""}
        </p>
        {hErr ? (
          <p role="alert" className="text-sm text-lantern">
            {hErr}
          </p>
        ) : null}
        <GhostButton
          type="submit"
          busy={hBusy}
          disabled={
            tooSoon ||
            offline ||
            newHandle === profile.handle ||
            (hStatus !== "free" && hStatus !== "unknown")
          }
          className="self-start"
        >
          {ft("handle_change")}
        </GhostButton>
      </form>
    </section>
  );
}
