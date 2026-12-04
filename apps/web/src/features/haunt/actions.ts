"use client";
// Client actions shared by /haunt, /u/[handle] and /haunt/claim: the Relight hand-off and the photo-avatar upload.
import { useCallback, useState } from "react";
import type { CandleState, ProfileDto, RelightResponse, UploadUrlResponse } from "@sd/contracts";
import { relightMessage } from "@sd/copy";
import { api, type ApiErr } from "@/lib/api";
import { getSupa } from "@/lib/supabase/client";
import { processImage, type ProcessedImage } from "@/lib/image";
import { sound } from "@/lib/sound";
import { whatsappUrl } from "@/lib/share";
import { toast } from "@/components/shared";
import { useT, useFeatureT } from "@/lib/i18n";
import { hauntStrings } from "./strings";
import type { FT } from "./util";

export type RelitCandle = { flame: number; candle: CandleState };

/**
 * Relight (FR-CANDLE-006): +15 once per bond per UTC day, then WhatsApp opens with a prefilled nudge. The tab is
 * opened inside the tap (popup blockers only allow it there) and pointed at wa.me once the server answers.
 */
export function useRelight(
  onRelit: (bondId: string, c: RelitCandle) => void,
  opts: { quietSuccess?: boolean } = {},
) {
  const quiet = opts.quietSuccess ?? false;
  const { t, lang } = useT();
  const ft = useFeatureT(hauntStrings);
  const [busyId, setBusyId] = useState<string | null>(null);

  const relight = useCallback(
    async (bondId: string) => {
      void sound.unlock();
      let win: Window | null = null;
      try {
        win = window.open("about:blank", "_blank");
        if (win) win.opener = null;
      } catch {
        win = null;
      }
      setBusyId(bondId);
      const r = await api.post<RelightResponse>(
        `/api/bonds/${encodeURIComponent(bondId)}/relight`,
        {},
      );
      setBusyId(null);
      if (!r.ok) {
        win?.close();
        toast.error(
          r.code === "rate_limited"
            ? ft("rate_limited")
            : r.code === "network"
              ? t("CP-ERR-03")
              : ft("relight_failed"),
        );
        return;
      }
      const text = lang === "en" ? r.data.shareText : relightMessage(lang);
      const { url } = whatsappUrl(text);
      if (win && !win.closed) win.location.href = url;
      else window.open(url, "_blank", "noopener");
      if (r.data.capped) {
        toast(ft("relight_capped"));
      } else if (!quiet) {
        // (the Haunt plays H4 instead and shows its own toast at the end of it)
        sound.play("candleRelight");
        toast.success(t("CP-CANDLE-05", { n: r.data.delta }));
      }
      onRelit(bondId, { flame: r.data.flame, candle: r.data.candle });
    },
    [ft, lang, onRelit, t, quiet],
  );

  return { relight, busyId };
}

export type AvatarUploadResult =
  { ok: true; profile: ProfileDto } | { ok: false; reason: "image" | "api"; err?: ApiErr };

/** Photo avatar (FR-PROF-004): resize + EXIF strip on the device → signed upload → PATCH /api/profile. */
export async function uploadAvatar(input: File | ProcessedImage): Promise<AvatarUploadResult> {
  let img: ProcessedImage;
  if (input instanceof File) {
    try {
      img = await processImage(input, "avatar");
    } catch {
      return { ok: false, reason: "image" };
    }
  } else img = input;
  const u = await api.post<UploadUrlResponse>("/api/polaroids/upload-url", {
    ext: img.ext,
    bytes: img.bytes,
    width: img.width,
    height: img.height,
    purpose: "avatar",
  });
  if (!u.ok) return { ok: false, reason: "api", err: u };
  const { error } = await (await getSupa())
    .storage.from("polaroids")
    .uploadToSignedUrl(u.data.path, u.data.token, img.blob, {
      contentType: img.ext === "webp" ? "image/webp" : "image/jpeg",
    });
  if (error) return { ok: false, reason: "api" };
  const p = await api.patch<{ profile: ProfileDto }>("/api/profile", {
    avatarKind: "photo",
    avatarPath: u.data.path,
  });
  if (!p.ok) return { ok: false, reason: "api", err: p };
  return { ok: true, profile: p.data.profile };
}

/** Message for a failed handle/name/epitaph write. */
export function profileErrorText(
  code: string,
  ft: FT,
  t: (id: "CP-ERR-03" | "CP-ERR-04" | "CP-SAFE-age_required") => string,
): string {
  switch (code) {
    case "handle_taken":
      return ft("handle_taken");
    case "handle_invalid":
    case "invalid_request":
      return ft("words_blocked");
    case "age_required":
      return t("CP-SAFE-age_required");
    case "rate_limited":
      return ft("rate_limited");
    case "network":
      return t("CP-ERR-03");
    default:
      return t("CP-ERR-04");
  }
}
