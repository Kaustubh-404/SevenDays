"use client";
// /arcade/kavya/[kind] (FR-ENGINE-010): play Kavya (DEMO GHOST · bot) entirely in this tab, through the SAME
// reducers and the SAME boards as a server room. No /api/rooms calls; one `bot_game` analytics event per game.
import type { CostumeId, RoomKind } from "@sd/contracts";
import { Sticker } from "@/components/objects";
import { useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { useMemo } from "react";
import { viewerLocale } from "./core";
import { RoomView } from "./RoomView";
import { BotText } from "./SeatBadge";
import { useBotRoom } from "./useBotRoom";
import { ARCADE_STRINGS } from "./strings";

export function KavyaRoom({ kind }: { kind: RoomKind }) {
  const { lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const { me } = useMe();
  const locale = useMemo(() => viewerLocale(), []);
  const { adapter, restart } = useBotRoom({
    kind,
    lang,
    locale,
    me: {
      handle: me?.profile?.handle ?? null,
      costumeId: (me?.profile?.costumeId as CostumeId | undefined) ?? null,
    },
  });
  if (!adapter) {
    return (
      <p role="status" className="px-4 py-8 text-xl text-bone-dim">
        {ft("loading")}
      </p>
    );
  }
  return (
    <RoomView
      adapter={adapter}
      onPlayAgain={restart}
      notice={
        // one SCREENER COPY sticker per demo room, plus the honest bot text (brief §0.7)
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-bone-dim">
          <Sticker kind="screener" size="md">
            {ft("screener")}
          </Sticker>
          <BotText />
          <span className="min-w-0 basis-full sm:basis-auto sm:flex-1">{ft("kavyaIntro")}</span>
        </p>
      }
    />
  );
}
