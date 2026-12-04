"use client";
// GameTile (§17.2.14; brief §6 /arcade): one board-game box in the cupboard. The GameBox lid carries the game's name
// and "2 players · {length}"; when a room of this game is open the lid sits ajar with the friend's shadow peeking
// out. Under the box: the mood line, the sealed note for catch-up games, and the three ways in — Play with a bond,
// Send as a link, Practise with Kavya (DEMO GHOST · bot). The box is a picture; the article's heading names it.
import Link from "next/link";
import type { ArcadeTile } from "@sd/games";
import type { CostumeId } from "@sd/contracts";
import { GameBox, ShadowPuppet } from "@/components/objects";
import { Icon } from "@/components/shared/Icon";
import { useFeatureT, useT } from "@/lib/i18n";
import { BotText } from "./SeatBadge";
import { ARCADE_STRINGS } from "./strings";

/** An open room of this game, for the ajar lid. */
export interface OpenRoom {
  /** "@meera", or null while nobody has joined. */
  handle: string | null;
  costumeId: CostumeId | null;
}

export interface GameTileProps {
  tile: ArcadeTile;
  playable: boolean;
  onPlayWithBond: () => void;
  onSendLink: () => void;
  busy?: boolean;
  /** A room of this game is open (the lid sits ajar). */
  open?: OpenRoom | null;
}

export function GameTile({
  tile,
  playable,
  onPlayWithBond,
  onSendLink,
  busy = false,
  open = null,
}: GameTileProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const n = tile.length.replace(/\s*min$/, "");
  const tag =
    tile.tag === "catch-up"
      ? t("CP-GAME-tile_catchup", { n })
      : tile.tag === "quick"
        ? t("CP-GAME-tile_quick", { n })
        : ft("liveTag", { n });
  const headingId = `tile-${tile.kind}`;
  const meta = ft("boxMeta", { len: tile.length });
  const openLine = open
    ? open.handle
      ? ft("roomOpen", { handle: open.handle })
      : ft("roomOpenAnon")
    : null;
  return (
    <article
      id={tile.kind}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="flex scroll-mt-20 flex-col gap-3"
      data-testid={`tile-${tile.kind}`}
      data-open={open ? "" : undefined}
    >
      <h2 id={headingId} className="sr-only">
        {tile.name}
      </h2>
      <div aria-hidden="true">
        <GameBox
          title={tile.name}
          meta={meta}
          ajar={Boolean(open)}
          peek={
            open?.costumeId ? (
              <ShadowPuppet costumeId={open.costumeId} flame={70} size={16} />
            ) : undefined
          }
        />
      </div>
      <div className="flex flex-col gap-1 px-1">
        <p className="sr-only">
          {meta}. {tag}.{tile.e2e ? ` ${ft("sealedNote")}` : ""}
        </p>
        <p aria-hidden="true" className="font-spine text-sm text-bone-dim">
          {tag}
        </p>
        <p className="text-base text-bone">{ft(`mood_${tile.kind}`)}</p>
        {tile.e2e ? (
          <p className="flex items-start gap-1.5 text-sm text-bone-dim" aria-hidden="true">
            <Icon name="lock" className="mt-0.5 size-4" /> {ft("sealedNote")}
          </p>
        ) : null}
        {openLine ? <p className="font-hand text-hand text-lantern">{openLine}</p> : null}
      </div>
      {playable ? (
        <div className="mt-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={onPlayWithBond}
            disabled={busy}
            className="key key-lantern w-full"
          >
            {t("CP-GAME-play_bond")}
          </button>
          <button
            type="button"
            onClick={onSendLink}
            disabled={busy}
            className="key key-ghost min-h-11 w-full normal-case tracking-normal"
          >
            {t("CP-GAME-send_link")}
          </button>
          <p className="flex flex-wrap items-center justify-center gap-x-2">
            <Link
              href={`/arcade/kavya/${tile.kind}`}
              className="ink-link text-sm font-semibold text-bone"
              data-testid={`kavya-${tile.kind}`}
            >
              {ft("practise")}
              <span className="sr-only"> DEMO GHOST · bot</span>
            </Link>
            <span aria-hidden="true">
              <BotText />
            </span>
          </p>
        </div>
      ) : (
        <p className="mt-auto font-spine text-sm text-bone-dim">{t("CP-GAME-coming_soon")}</p>
      )}
    </article>
  );
}
