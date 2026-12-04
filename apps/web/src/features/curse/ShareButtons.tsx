"use client";
// ShareSheet (§17.4, §13.9 rule 5): Web Share → WhatsApp → Copy → SMS, all built on the device. The server never
// sees the text. `tail` (a link line) is never trimmed when WhatsApp's 2,000-character cap bites.
import { Copy, MessageCircle, MessageSquareText, Share2 } from "@/components/shared/icons";
import { useState } from "react";
import { GhostButton, PrimaryButton, toast } from "@/components/shared";
import { useFeatureT, useT } from "@/lib/i18n";
import { canWebShare, shareVia, type Channel } from "@/lib/share";
import { useClientValue } from "./local";
import { CURSE_STRINGS } from "./strings";

export function ShareButtons({
  text,
  tail,
  phone,
  onShared,
  disabled,
  label,
}: {
  /** The message (may be shortened for WhatsApp). */
  text: string;
  /** A link line appended after the message; never shortened. */
  tail?: string;
  /** A locally stored number (wa.me/<digits>), never sent to our server. */
  phone?: string | null;
  onShared?: (ch: Channel) => void;
  disabled?: boolean;
  /** Accessible name for the group. */
  label: string;
}) {
  const { t } = useT();
  const ft = useFeatureT(CURSE_STRINGS);
  const webShare = useClientValue(canWebShare, false);
  const [busy, setBusy] = useState<Channel | null>(null);

  async function go(ch: Channel) {
    setBusy(ch);
    const res = await shareVia(ch, text, tail || undefined, phone ?? null);
    setBusy(null);
    if (!res.ok) {
      if (ch !== "share") toast(ft("share_failed"));
      return;
    }
    if (res.shortened) toast(t("CP-CURSE-wa_shortened"));
    if (ch === "copy") toast.success(t("CP-SHARE-copied"));
    onShared?.(ch);
  }

  const items: { ch: Channel; label: string; Icon: typeof Share2 }[] = [
    ...(webShare ? [{ ch: "share" as const, label: t("CP-SHARE-share"), Icon: Share2 }] : []),
    { ch: "whatsapp", label: t("CP-SHARE-whatsapp"), Icon: MessageCircle },
    { ch: "copy", label: t("CP-SHARE-copy"), Icon: Copy },
    { ch: "sms", label: t("CP-SHARE-sms"), Icon: MessageSquareText },
  ];

  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {items.map(({ ch, label: l, Icon }, i) => {
        const Btn = i === 0 ? PrimaryButton : GhostButton;
        return (
          <Btn
            key={ch}
            block
            className={i === 0 ? "col-span-2" : ""}
            icon={<Icon className="size-5" />}
            busy={busy === ch}
            disabled={disabled}
            onClick={() => void go(ch)}
            data-channel={ch}
          >
            {l}
          </Btn>
        );
      })}
    </div>
  );
}
