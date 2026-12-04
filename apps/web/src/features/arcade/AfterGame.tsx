"use client";
// After a game (§17.2.15): Rematch (a new room, seats swapped; FR-ENGINE-015), leave, and for players who aren't
// bonded "Bond with {handle}?" (FR-ENGINE-014). Warm world: a pool of light under the board, no card and no static.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HeartHandshake, RotateCcw } from "@/components/shared/icons";
import { LightPool } from "@/components/objects";
import { GhostButton, PrimaryButton, toast } from "@/components/shared";
import { api, newId } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { opponentOf, themName, type GameAdapter } from "./core";
import { pickLine } from "./lines";
import { ShareLinkSheet } from "./ShareLinkSheet";
import { roomHref, startRoom } from "./start";
import { ARCADE_STRINGS } from "./strings";

export interface AfterGameProps {
  adapter: GameAdapter;
  /** Bot games: start a fresh local game. */
  onPlayAgain?: () => void;
}

export function AfterGame({ adapter, onPlayAgain }: AfterGameProps) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const router = useRouter();
  const view = adapter.view;
  const opp = opponentOf(view);
  const bot = adapter.source === "bot";
  const [busy, setBusy] = useState<"rematch" | "bond" | null>(null);
  const [bondSent, setBondSent] = useState(false);
  const [share, setShare] = useState<{ url: string; roomId: string; e2e: boolean } | null>(null);
  const [rematchRef] = useState(() => newId());
  const rematchLine =
    view.kind === "coffin_drop"
      ? pickLine("coffin_drop", "rematch", adapter.locale, view.roomId, lang)
      : null;
  const winnerText =
    view.winnerSeat === null
      ? null
      : view.winnerSeat === view.yourSeat
        ? ft("winnerYou")
        : ft("winnerThem", { handle: themName(view) });

  const rematch = async () => {
    if (bot) {
      onPlayAgain?.();
      return;
    }
    setBusy("rematch");
    const r = await startRoom({ kind: view.kind, clientRef: rematchRef, rematchOf: view.roomId });
    setBusy(null);
    if (!r.ok) {
      toast.error(r.code === "rate_limited" ? t("CP-ERR-05") : r.message);
      return;
    }
    if (r.status === "active") {
      toast(ft("rematchSent"));
      router.push(roomHref(r.roomId));
    } else setShare({ url: r.url, roomId: r.roomId, e2e: r.e2e });
  };

  const bond = async () => {
    if (!opp.handle) return;
    setBusy("bond");
    const r = await api.post<unknown>("/api/bonds/request", { handle: opp.handle });
    setBusy(null);
    if (r.ok) {
      setBondSent(true);
      toast(ft("bondSent"));
    } else toast.error(r.code === "rate_limited" ? t("CP-ERR-05") : r.message);
  };

  return (
    <LightPool
      intensity={0.6}
      spread={32}
      className="flex flex-col items-center gap-4 py-4 text-center"
    >
      <section
        aria-labelledby="after-game"
        className="flex w-full max-w-lg flex-col items-center gap-4"
      >
        <h2 id="after-game" className="text-2xl text-bone">
          {view.status === "abandoned"
            ? ft("roomEnded")
            : view.status === "expired"
              ? ft("roomWorn")
              : ft("gameOver")}
          {winnerText ? (
            <span className="block font-hand text-hand font-normal text-lantern">{winnerText}</span>
          ) : null}
        </h2>
        {rematchLine ? <p className="text-base text-bone-dim">{rematchLine}</p> : null}
        <div className="flex w-full flex-col gap-2 md:flex-row">
          {view.status !== "expired" ? (
            <PrimaryButton
              busy={busy === "rematch"}
              icon={<RotateCcw className="size-4" />}
              onClick={() => void rematch()}
              className="md:flex-1"
            >
              {bot ? ft("playAgain") : t("CP-GAME-rematch")}
            </PrimaryButton>
          ) : null}
          <Link href="/arcade" className="key key-ghost no-underline md:flex-1">
            {bot ? ft("back") : t("CP-GAME-leave")}
          </Link>
        </div>
        {!bot && !view.bonded && opp.handle && !bondSent ? (
          <GhostButton
            busy={busy === "bond"}
            icon={<HeartHandshake className="size-4" />}
            onClick={() => void bond()}
          >
            {ft("bondWith", { handle: themName(view) })}
          </GhostButton>
        ) : null}
        {share ? (
          <ShareLinkSheet
            open={Boolean(share)}
            onOpenChange={(o) => {
              if (!o) setShare(null);
            }}
            url={share.url}
            e2e={share.e2e}
            roomHref={roomHref(share.roomId)}
          />
        ) : null}
      </section>
    </LightPool>
  );
}
