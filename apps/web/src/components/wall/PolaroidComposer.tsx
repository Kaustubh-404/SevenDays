"use client";
// PolaroidComposer (§17.2.17, §8.8, §10.5.6; FR-WALL-001…004/012). Pick → processImage (≤ 1600 px, WebP/JPEG re-encode:
// EXIF and GPS never leave the phone) → preview → caption (≤ 280, no links) → alt text (required, starts as the caption)
// → tags (≤ 5 active bonds) → Post: signed upload URL → PUT → create. The processed image stays in memory only, so a
// failed upload can be retried without picking again. The photo side is an instant camera (DevelopStage): a viewfinder,
// then H5 (ui-brief §5): flash, eject, a 3 s develop you can hurry, and hanging the print on the string once posted.
import { useEffect, useId, useRef, useState } from "react";
import { Camera, ImagePlus, Lock, RotateCcw, ShieldCheck } from "@/components/shared/icons";
import { CAPTION_MAX, URL_RE, type BondListItem, type PolaroidDto, type UploadUrlResponse } from "@sd/contracts";
import { api, newId, type ApiErr } from "@/lib/api";
import { getSupa } from "@/lib/supabase/client";
import { ImageError, processImage, type ProcessedImage } from "@/lib/image";
import { sound } from "@/lib/sound";
import { serverNow } from "@/lib/clock";
import { isCalm } from "@/lib/fx/timeline";
import { H5_HANG } from "@/lib/fx/timelines/h5";
import { stampDate } from "@/features/wall/format";
import { DevelopStage, unlockForShutter } from "./DevelopStage";
import { track } from "@/lib/analytics";
import { useFeatureT, useT } from "@/lib/i18n";
import { GhostButton, PrimaryButton } from "@/components/shared";
import { wallStrings } from "@/features/wall/strings";
import { TagPicker } from "./TagPicker";

const ALT_MAX = 200;

export interface PolaroidComposerProps {
  /** Active bonds for tagging (null while loading). */
  bonds: BondListItem[] | null;
  /** Called with the new Polaroid's id after a successful post. */
  onPosted: (id: string) => void;
}

type Photo = ProcessedImage & { previewUrl: string };
type Stage = "idle" | "uploading" | "posting";
type FieldErrors = { photo?: string | undefined; caption?: string | undefined; alt?: string | undefined };

export function PolaroidComposer({ bonds, onPosted }: PolaroidComposerProps) {
  const ft = useFeatureT(wallStrings);
  const { t } = useT();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [processing, setProcessing] = useState(false);
  const [caption, setCaption] = useState("");
  const [altEdited, setAltEdited] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage>("idle");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [postError, setPostError] = useState<{ message: string; retry: boolean } | null>(null);
  const [hung, setHung] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const pickBtnRef = useRef<HTMLButtonElement>(null);
  const altRef = useRef<HTMLTextAreaElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  /** One posting intent per composer: the same clientRef across retries (idempotent create). */
  const clientRef = useRef<string>("");
  /** The uploaded object for the current blob, so a retry after a failed create skips the upload. */
  const uploaded = useRef<{ blob: Blob; path: string } | null>(null);

  const captionId = useId();
  const captionHelpId = useId();
  const altId = useId();
  const altHelpId = useId();
  const photoErrId = useId();

  // Free the preview object URL when it changes or the composer unmounts.
  useEffect(() => {
    const url = photo?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo?.previewUrl]);

  const alt = (altEdited ?? caption).slice(0, ALT_MAX);
  const captionHasUrl = URL_RE.test(caption);
  const busy = stage !== "idle";

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // picking the same file again still fires change
    if (!file) return;
    setProcessing(true);
    setErrors((x) => ({ ...x, photo: undefined }));
    setPostError(null);
    try {
      const out = await processImage(file, "polaroid");
      setPhoto({ ...out, previewUrl: URL.createObjectURL(out.blob) });
      uploaded.current = null;
    } catch (err) {
      const code = err instanceof ImageError ? err.code : "decode_failed";
      // HEIC decodes where the browser can (Safari); elsewhere it lands here as decode_failed → CP-ERR-06.
      setErrors((x) => ({ ...x, photo: code === "too_large" ? t("CP-ERR-too_large") : t("CP-ERR-06") }));
    } finally {
      setProcessing(false);
    }
  }

  function messageFor(r: ApiErr, at: "url" | "upload" | "create", bytes: number): { message: string; retry: boolean } {
    switch (r.code) {
      case "payload_too_large":
        // ≤ 2 MB on our side means the soft 200 MB per-player quota said no.
        return { message: at === "url" && bytes <= 2_097_152 ? t("CP-ERR-wall_quota") : t("CP-ERR-too_large"), retry: false };
      case "unsupported_media_type":
        return { message: t("CP-ERR-06"), retry: false };
      case "rate_limited":
        return { message: ft("daily_limit"), retry: false };
      case "caption_has_url":
        return { message: ft("caption_url"), retry: false };
      case "not_bonded":
        return { message: ft("not_bonded"), retry: false };
      case "privacy_block":
        return { message: r.message, retry: false };
      case "invalid_request":
        return { message: r.message || t("CP-ERR-04"), retry: false };
      case "handle_required":
      case "unauthenticated":
        return { message: t("CP-SUMMON-needs_handle"), retry: false };
      default:
        return { message: t("CP-ERR-upload_retry"), retry: true };
    }
  }

  async function post() {
    void sound.unlock(); // inside the tap, so the shutter can play after the awaits
    const next: FieldErrors = {};
    if (!photo) next.photo = ft("photo_required");
    if (captionHasUrl) next.caption = ft("caption_url");
    if (!alt.trim()) next.alt = ft("alt_required");
    setErrors(next);
    if (next.photo) return pickBtnRef.current?.focus();
    if (next.caption) return captionRef.current?.focus();
    if (next.alt) return altRef.current?.focus();
    if (!photo || busy) return;
    setPostError(null);
    if (!clientRef.current) clientRef.current = newId();

    let path = uploaded.current?.blob === photo.blob ? uploaded.current.path : null;
    if (!path) {
      setStage("uploading");
      const u = await api.post<UploadUrlResponse>("/api/polaroids/upload-url", {
        ext: photo.ext,
        bytes: photo.bytes,
        width: photo.width,
        height: photo.height,
      });
      if (!u.ok) {
        setStage("idle");
        return setPostError(messageFor(u, "url", photo.bytes));
      }
      try {
        const { error } = await (await getSupa())
          .storage.from("polaroids")
          .uploadToSignedUrl(u.data.path, u.data.token, photo.blob, { contentType: photo.blob.type });
        if (error) throw error;
      } catch {
        setStage("idle");
        return setPostError({ message: t("CP-ERR-upload_retry"), retry: true });
      }
      uploaded.current = { blob: photo.blob, path: u.data.path };
      path = u.data.path;
    }

    setStage("posting");
    const c = await api.post<{ polaroid: PolaroidDto }>("/api/polaroids", {
      path,
      caption: caption.trim(),
      alt: alt.trim(),
      tagHandles: tags,
      width: photo.width,
      height: photo.height,
      clientRef: clientRef.current,
    });
    if (!c.ok) {
      setStage("idle");
      if (c.code === "not_found") uploaded.current = null; // the object didn't land: upload again on retry
      if (c.code === "caption_has_url") setErrors((x) => ({ ...x, caption: ft("caption_url") }));
      return setPostError(messageFor(c, "create", photo.bytes));
    }
    track("polaroid_posted");
    // H5 "hang": the clothespin clips the print to the string, then the wall opens on it.
    const id = c.data.polaroid.id;
    setHung(true);
    window.setTimeout(() => onPosted(id), (isCalm() ? H5_HANG.calm.total : H5_HANG.full.total) + 500);
  }

  const pickers = (
    <div className="flex flex-wrap gap-2">
      <GhostButton ref={pickBtnRef} onClick={() => { unlockForShutter(); cameraRef.current?.click(); }} disabled={processing || busy} icon={<Camera className="size-5" />}
        aria-describedby={errors.photo ? photoErrId : undefined}>
        {ft("pick_camera")}
      </GhostButton>
      <GhostButton onClick={() => { unlockForShutter(); galleryRef.current?.click(); }} disabled={processing || busy} icon={<ImagePlus className="size-5" />}>
        {photo ? ft("change_photo") : ft("pick_gallery")}
      </GhostButton>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onPick(e)} data-testid="pick-camera" />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => void onPick(e)} data-testid="pick-gallery" />
    </div>
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void post();
      }}
      className="grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start"
    >
      {/* The instant camera: viewfinder → H5 develop → hang */}
      <section aria-labelledby="pc-photo" className="flex flex-col gap-3 lg:sticky lg:top-20">
        <h2 id="pc-photo" className="text-sm font-semibold text-bone">{ft("photo_label")}</h2>
        <DevelopStage
          previewUrl={photo?.previewUrl ?? null}
          alt={alt || ft("preview")}
          caption={caption}
          date={t("CP-WALL-date_stamp", { date: stampDate(serverNow().toISOString()) })}
          onPick={() => { unlockForShutter(); galleryRef.current?.click(); }}
          pickDisabled={processing || busy}
          processingLabel={processing ? ft("processing") : null}
          onHang={() => { if (!busy && !hung) formRef.current?.requestSubmit(); }}
          hung={hung}
        >
          {pickers}
          <p role="status" aria-live="polite" className="text-sm text-bone-dim empty:hidden">
            {processing ? ft("processing") : photo ? ft("stripped") : ""}
          </p>
          {errors.photo ? (
            <p id={photoErrId} role="alert" className="text-sm text-lantern">{errors.photo}</p>
          ) : null}
        </DevelopStage>
      </section>

      {/* Words, tags, post */}
      <section aria-label={ft("new_title")} className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={captionId} className="text-sm font-semibold text-bone">{ft("caption_label")}</label>
          <textarea
            ref={captionRef}
            id={captionId}
            value={caption}
            maxLength={CAPTION_MAX}
            rows={2}
            placeholder={ft("caption_ph")}
            aria-invalid={captionHasUrl || undefined}
            aria-describedby={captionHelpId}
            onChange={(e) => {
              setCaption(e.target.value);
              if (errors.caption || (errors.alt && altEdited === null)) setErrors((x) => ({ ...x, caption: undefined, alt: undefined }));
            }}
            className="w-full px-3 py-2 text-base"
          />
          <div id={captionHelpId} className="flex justify-between gap-3 text-xs">
            <span className={captionHasUrl ? "text-lantern" : "text-bone-dim"} role={captionHasUrl ? "alert" : undefined}>
              {captionHasUrl ? ft("caption_url") : errors.caption ?? ""}
            </span>
            <span className="shrink-0 tabular-nums text-bone-dim">{ft("caption_count", { n: caption.length })}</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={altId} className="text-sm font-semibold text-bone">
            {t("CP-WALL-alt_label")} <span aria-hidden="true" className="text-lantern">*</span>
          </label>
          <textarea
            ref={altRef}
            id={altId}
            value={alt}
            required
            maxLength={ALT_MAX}
            rows={2}
            aria-required="true"
            aria-invalid={Boolean(errors.alt) || undefined}
            aria-describedby={altHelpId}
            onChange={(e) => {
              setAltEdited(e.target.value);
              if (errors.alt) setErrors((x) => ({ ...x, alt: undefined }));
            }}
            className="w-full px-3 py-2 text-base"
          />
          <p id={altHelpId} className={`text-xs ${errors.alt ? "text-lantern" : "text-bone-dim"}`} role={errors.alt ? "alert" : undefined}>
            {errors.alt ?? ft("alt_hint")}
          </p>
        </div>

        <TagPicker bonds={bonds} selected={tags} onChange={setTags} />

        <div className="paper on-paper flex flex-col gap-2 p-4 text-sm">
          <p className="flex items-start gap-2 text-ink">
            <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {t("CP-WALL-who_can_see")}
            </span>
          </p>
          <p className="flex items-start gap-2 text-ink-soft">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t("CP-SAFE-05")}</span>
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div role="alert" className="empty:hidden">
            {postError ? (
              <div className="paper on-paper flex flex-col gap-3 p-4 text-sm text-ink">
                <p>{postError.message}</p>
                {postError.retry ? (
                  <GhostButton type="submit" icon={<RotateCcw className="size-4" />} className="self-start">
                    {t("CP-ERR-retry")}
                  </GhostButton>
                ) : null}
              </div>
            ) : null}
          </div>
          <PrimaryButton type="submit" block busy={busy} disabled={processing}>
            {stage === "uploading" ? ft("uploading") : stage === "posting" ? ft("posting") : t("CP-WALL-02")}
          </PrimaryButton>
          <p className="sr-only" aria-live="polite">{busy ? (stage === "uploading" ? ft("uploading") : ft("posting")) : ""}</p>
        </div>
      </section>
    </form>
  );
}
