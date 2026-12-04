"use client";
// One room on screen, from either adapter: the header (the friend's lit row) + board (+ the rules card on laptops) +
// after-game actions. Warm world: no cards; the rules sit on a sheet of card stock.
import type { ReactNode } from "react";
import { Sticker } from "@/components/objects";
import { api } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { cx, themName, yourMove, type GameAdapter } from "./core";
import { RoomChrome } from "./RoomChrome";
import { RoomMenu, RulesText, nudgeText } from "./RoomMenu";
import { AfterGame } from "./AfterGame";
import { CoffinDropBoard } from "./boards/CoffinDropBoard";
import { RememberWhenBoard } from "./boards/RememberWhenBoard";
import { SwlsBoard } from "./boards/SwlsBoard";
import { TrackingBoard } from "./boards/TrackingBoard";
import { TrickOrTreatBoard } from "./boards/TrickOrTreatBoard";
import { WaitingCard, WhatsAppLink } from "./boards/fx";
import { ARCADE_STRINGS } from "./strings";

export function RoomBoard({ adapter }: { adapter: GameAdapter }) {
  switch (adapter.view.kind) {
    case "since_we_last_spoke":
      return <SwlsBoard adapter={adapter} />;
    case "remember_when":
      return <RememberWhenBoard adapter={adapter} />;
    case "coffin_drop":
      return <CoffinDropBoard adapter={adapter} />;
    case "trick_or_treat":
      return <TrickOrTreatBoard adapter={adapter} />;
    case "tracking":
      return <TrackingBoard adapter={adapter} />;
  }
}

export interface RoomViewProps {
  adapter: GameAdapter;
  onChanged?: () => void;
  onPlayAgain?: () => void;
  /** Shown above the board (e.g. the Kavya intro). */
  notice?: ReactNode;
  live?: boolean;
}

export function RoomView({ adapter, onChanged, onPlayAgain, notice, live = true }: RoomViewProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const view = adapter.view;
  const bot = adapter.source === "bot";
  const terminal =
    view.status === "finished" || view.status === "abandoned" || view.status === "expired";
  const stuck =
    !bot &&
    view.status === "active" &&
    view.mode === "sealed_rounds" &&
    !yourMove(view) &&
    view.canNudge &&
    adapter.link;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-4 lg:px-8">
      <RoomChrome
        view={view}
        demo={bot}
        menu={<RoomMenu adapter={adapter} {...(onChanged ? { onChanged } : {})} />}
        {...(!bot && adapter.realtime ? { partnerOnline: adapter.realtime.partnerOnline } : {})}
      />
      {notice}
      {!bot && !live && view.status === "active" ? (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-bone-dim">
          <Sticker kind="liveish" />
          {ft("slowLive")}
        </p>
      ) : null}
      {view.status === "waiting" ? (
        <WaitingCard text={ft("waitingRoom")}>
          {adapter.link ? (
            <WhatsAppLink text={nudgeText(t, adapter.link)} link={adapter.link}>
              {ft("sendLinkAgain")}
            </WhatsAppLink>
          ) : null}
        </WaitingCard>
      ) : null}
      {stuck && adapter.link ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-bone-dim">
            {t("CP-GAME-waiting_nudge", { handle: themName(view) })}
          </p>
          <WhatsAppLink
            text={nudgeText(t, adapter.link)}
            link={adapter.link}
            variant="ghost"
            onClick={() =>
              void api.post(`/api/rooms/${view.roomId}/nudge`, {}).then(() => onChanged?.())
            }
          >
            {ft("nudge")}
          </WhatsAppLink>
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div
          className={cx("min-w-0", view.status === "waiting" && "pointer-events-none")}
          aria-disabled={view.status === "waiting" || undefined}
        >
          <RoomBoard adapter={adapter} />
        </div>
        <aside
          aria-labelledby="room-info"
          className="paper-card on-paper hidden h-fit p-4 lg:block"
          style={{ transform: "rotate(0.6deg)" }}
        >
          <h2 id="room-info" className="mb-2 text-lg text-ink">
            {ft("rules")}
          </h2>
          <RulesText view={view} onPaper />
        </aside>
      </div>
      {terminal ? <AfterGame adapter={adapter} {...(onPlayAgain ? { onPlayAgain } : {})} /> : null}
    </div>
  );
}
