"use client";
// Whispers inbox (§8.7, FR-WHISPER-001…005): rows carry ids and a kind only; the text is rendered here from
// packages/copy. Every whisper deep-links to its subject; opening one marks it read.
import Link from "next/link";
import { Bell } from "@/components/shared/icons";
import { GAME_NAMES, type SummonDto, type WhisperItem } from "@sd/contracts";
import { whisperText } from "@sd/copy";
import { deepLink, type DeepLinkInput } from "@sd/haunt-core";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import { GhostButton } from "@/components/shared";
import { useT, useFeatureT } from "@/lib/i18n";
import { hauntStrings } from "./strings";
import { SectionTitle } from "./ui";
import { ago, formatDate } from "./util";
import { Icon } from "@/components/shared/Icon";

function linkFor(w: WhisperItem): string {
  const refId = w.ref?.id ?? "";
  const handle = w.actor?.handle;
  let input: DeepLinkInput | null = null;
  switch (w.kind) {
    case "bond_request":
    case "curse_reminder":
      input = { kind: w.kind };
      break;
    case "bond_formed":
    case "candle_flickering":
      input = handle ? { kind: w.kind, handle } : null;
      break;
    case "your_turn":
    case "game_finished":
      input = refId ? { kind: w.kind, roomId: refId } : null;
      break;
    case "polaroid_tagged":
    case "reaction":
      input = refId ? { kind: w.kind, polaroidId: refId } : null;
      break;
    case "summon_new":
    case "summon_confirmed":
      input = refId ? { kind: w.kind, summonId: refId } : null;
      break;
    case "ghost_lit":
      input = handle ? { kind: "ghost_lit", handle } : { kind: "ghost_lit" };
      break;
  }
  return input ? deepLink(input) : "/haunt";
}

export function WhisperList({
  items,
  unread,
  nextCursor,
  nowMs,
  offline,
  summons,
  loadingMore,
  onOpen,
  onMarkAll,
  onLoadMore,
}: {
  items: WhisperItem[];
  unread: number;
  nextCursor: string | null;
  nowMs: number;
  offline: boolean;
  summons: Map<string, SummonDto>;
  loadingMore: boolean;
  onOpen: (w: WhisperItem) => void;
  onMarkAll: () => void;
  onLoadMore: () => void;
}) {
  const { t, lang } = useT();
  const ft = useFeatureT(hauntStrings);

  const render = (w: WhisperItem): string => {
    const s = w.ref?.kind === "summon" ? summons.get(w.ref.id) : undefined;
    const confirmed = s?.options.find((o) => o.id === s.confirmedOptionId);
    return whisperText(w.kind, w.payload, lang, {
      handle: w.actor?.displayName ?? "",
      game: w.payload.game_kind ? GAME_NAMES[w.payload.game_kind] : "",
      title: s?.title ?? ft("whisper_plan"),
      date: confirmed ? formatDate(confirmed.startsAt, lang) : "",
    });
  };

  return (
    <section aria-labelledby="whispers-title" id="whispers" className="scroll-mt-20">
      <SectionTitle
        id="whispers-title"
        aside={
          unread > 0 && !offline ? (
            <button
              type="button"
              onClick={onMarkAll}
              className="ink-link px-2 text-sm font-semibold text-bone"
            >
              {ft("whispers_mark_all")}
            </button>
          ) : null
        }
      >
        {t("CP-WHISPER-title")}
        {unread > 0 ? (
          <span className="ml-2 rounded-paper bg-lantern px-1.5 align-middle text-sm font-bold text-ink">
            <span aria-hidden="true">{unread > 9 ? "9+" : unread}</span>
            <span className="sr-only">{ft("whispers_unread_count", { n: unread })}</span>
          </span>
        ) : null}
      </SectionTitle>
      {items.length === 0 ? (
        <p className="flex items-start gap-2 py-2 text-base text-bone-dim">
          <Bell aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("CP-WHISPER-empty")}
        </p>
      ) : (
        <ul className="receipt on-paper flex flex-col divide-y divide-dashed divide-ink/30 px-1">
          {items.map((w) => (
            <li key={w.id}>
              <Link
                href={linkFor(w)}
                onClick={() => onOpen(w)}
                className="flex min-h-14 items-start gap-3 px-3 py-3 text-ink no-underline hover-fine:bg-paper-shade/40"
              >
                {w.actor ? (
                  <CostumeAvatar costumeId={w.actor.costumeId} size={36} alt="" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-flex size-9 shrink-0 items-center justify-center text-ink"
                  >
                    <Icon name="matches" className="size-5" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-base leading-6 ${w.read ? "text-ink-soft" : "font-semibold text-ink"}`}
                  >
                    {render(w)}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-soft">
                    {ago(w.createdAt, nowMs, ft)}
                  </span>
                </span>
                {w.read ? null : (
                  <span className="mt-1.5 inline-flex shrink-0 items-center">
                    <span aria-hidden="true" className="size-2.5 rounded-full bg-ink" />
                    <span className="sr-only">{ft("whispers_unread")}</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {nextCursor && !offline ? (
        <div className="mt-3 flex justify-center">
          <GhostButton onClick={onLoadMore} busy={loadingMore}>
            {ft("whispers_more")}
          </GhostButton>
        </div>
      ) : null}
    </section>
  );
}
