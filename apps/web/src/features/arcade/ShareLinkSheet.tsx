"use client";
// "Your game link is ready": WhatsApp (CP-WA-04), Web Share, copy, then open the room. Catch-up links carry the
// room key in `#k=` (fragments never reach a server, §15.4 layer 5).
import Link from "next/link";
import { Copy, Share2 } from "@/components/shared/icons";
import { GhostButton, Sheet, toast } from "@/components/shared";
import { useFeatureT, useT } from "@/lib/i18n";
import { canWebShare, copyText, shareVia } from "@/lib/share";
import { WhatsAppLink } from "./boards/fx";
import { ARCADE_STRINGS } from "./strings";

export interface ShareLinkSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  url: string;
  e2e: boolean;
  /** In-app route to the room. */
  roomHref: string;
}

export function waNudgeText(t: ReturnType<typeof useT>["t"]): string {
  return t("CP-WA-04", { link: "" }).trim();
}

export function ShareLinkSheet({ open, onOpenChange, url, e2e, roomHref }: ShareLinkSheetProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const text = waNudgeText(t);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={ft("linkReadyTitle")}
      description={e2e ? ft("linkReadyBody") : ft("linkReadyQuick")}
      footer={
        <Link
          href={roomHref}
          onClick={() => onOpenChange(false)}
          className="key key-ghost no-underline"
          data-testid="open-room"
        >
          {ft("openRoom")}
        </Link>
      }
    >
      <div className="flex flex-col gap-2">
        <WhatsAppLink text={text} link={url} className="w-full">
          {ft("sendWhatsApp")}
        </WhatsAppLink>
        {canWebShare() ? (
          <GhostButton
            block
            icon={<Share2 className="size-4" />}
            onClick={() => void shareVia("share", text, url)}
          >
            {ft("shareOther")}
          </GhostButton>
        ) : null}
        <GhostButton
          block
          icon={<Copy className="size-4" />}
          onClick={() => void copyText(url).then((ok) => ok && toast(ft("copied")))}
        >
          {ft("copyLink")}
        </GhostButton>
        <p
          className="receipt break-all px-3 py-2 text-sm leading-5 text-ink"
          data-testid="room-link"
        >
          {url}
        </p>
      </div>
    </Sheet>
  );
}
