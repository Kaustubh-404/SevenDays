"use client";
// InviteCard (§17.2.9 item 5, FR-BOND-008): a single-use "Haunt me" link (/h/[token], 7 days) shared with CP-WA-06.
import { useRef, useState } from "react";
import { Copy, Link2, MessageCircle, Share2 } from "@/components/shared/icons";
import { hauntMeMessage } from "@sd/copy";
import { api, newId } from "@/lib/api";
import { canWebShare, shareVia } from "@/lib/share";
import { GhostButton, PrimaryButton, toast } from "@/components/shared";
import { useT, useFeatureT } from "@/lib/i18n";
import { hauntStrings } from "./strings";

export function InviteCard({ offline }: { offline: boolean }) {
  const { t, lang } = useT();
  const ft = useFeatureT(hauntStrings);
  // one clientRef per "make my link" intent, stable across retries (§13.1.3)
  const clientRef = useRef<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const make = async () => {
    clientRef.current ??= newId();
    setBusy(true);
    setErr(null);
    const r = await api.post<{ url: string; expiresAt: string }>("/api/bonds/invite", {
      clientRef: clientRef.current,
    });
    setBusy(false);
    if (!r.ok) {
      setErr(
        r.code === "network"
          ? t("CP-ERR-03")
          : r.code === "rate_limited"
            ? ft("rate_limited")
            : ft("invite_failed"),
      );
      return;
    }
    setUrl(r.data.url);
  };

  const text = url ? hauntMeMessage(lang, url) : "";
  const share = async (channel: "share" | "whatsapp" | "copy") => {
    if (!url) return;
    const res = await shareVia(channel, text);
    if (channel === "copy") {
      if (res.ok) toast.success(ft("invite_copied"));
    }
  };

  return (
    <section aria-labelledby="invite-title" className="paper on-paper p-4 text-ink md:p-6">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-1 inline-flex size-10 shrink-0 items-center justify-center text-ink"
        >
          <Link2 className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="invite-title" className="text-xl font-bold [font-stretch:87.5%] text-ink">
            {t("CP-HAUNT-haunt_me")}
          </h2>
          <p className="measure mt-1 text-base text-ink-soft">{t("CP-HAUNT-03")}</p>
        </div>
      </div>
      <div className="mt-4" aria-live="polite">
        {url ? (
          <>
            <p className="break-all border-b-2 border-ink/40 py-2 text-base leading-6 text-ink">
              {url}
            </p>
            <p className="mt-1 text-xs text-ink-soft">{ft("invite_body_made")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {canWebShare() ? (
                <PrimaryButton
                  onClick={() => void share("share")}
                  icon={<Share2 className="size-4" />}
                >
                  {ft("invite_share")}
                </PrimaryButton>
              ) : null}
              <GhostButton
                onClick={() => void share("whatsapp")}
                icon={<MessageCircle className="size-4" />}
              >
                {ft("invite_whatsapp")}
              </GhostButton>
              <GhostButton onClick={() => void share("copy")} icon={<Copy className="size-4" />}>
                {ft("invite_copy")}
              </GhostButton>
            </div>
            <button
              type="button"
              onClick={() => {
                // each link works once: a new intent mints a fresh one
                clientRef.current = null;
                setUrl(null);
              }}
              className="ink-link mt-2 px-1 text-sm text-ink"
            >
              {ft("invite_another")}
            </button>
          </>
        ) : (
          <PrimaryButton onClick={() => void make()} busy={busy} disabled={offline}>
            {ft("invite_make")}
          </PrimaryButton>
        )}
        {err ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-ink">
            {err}
          </p>
        ) : null}
      </div>
    </section>
  );
}
