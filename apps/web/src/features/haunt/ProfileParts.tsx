"use client";
// Profile building blocks (§17.2.11; ui-brief §6 /u): the open VHS sleeve. The cover is the costume (or photo), the
// handle is the film title in Yatra One (the one signage element on the screen), "starring {name}" is the credit and
// the epitaph is the tagline. Inside: the Polaroids, then a membership card with the games stamped on it.
import type { ReactNode } from "react";
import {
  GAME_NAMES,
  type CandleState,
  type CostumeId,
  type PolaroidDto,
  type RoomKind,
} from "@sd/contracts";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";
import { ShadowPuppet } from "@/components/objects/ShadowPuppet";
import { Stamp } from "@/components/objects/Stamp";
import { PolaroidCard } from "@/components/wall/PolaroidCard";
import { useFeatureT } from "@/lib/i18n";
import { hauntStrings } from "./strings";

/** The sleeve front: costume cover, the handle as the film title, the credit and the tagline. */
export function SleeveCover({
  handle,
  displayName,
  costumeId,
  photoUrl,
  band,
  flame = 100,
  epitaph,
  aside,
}: {
  handle: string;
  displayName: string;
  costumeId: CostumeId;
  photoUrl: string | null;
  band?: CandleState;
  /** The bond's flame (sets how present the shadow on the wall is). */
  flame?: number;
  epitaph: string | null;
  aside?: ReactNode;
}) {
  const ft = useFeatureT(hauntStrings);
  return (
    <section aria-label={`@${handle}`} className="relative pt-10">
      {/* their paper-cut costume thrown on the wall behind the sleeve */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 right-2 z-0 sm:right-10"
      >
        <ShadowPuppet costumeId={costumeId} flame={flame} {...(band ? { band } : {})} size={56} />
      </span>
      <div className="paper-kraft on-paper relative z-[1] flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
        <div className="shrink-0 self-start">
          <CostumeAvatar
            costumeId={costumeId}
            photoUrl={photoUrl}
            {...(band ? { ghosting: band } : {})}
            handle={handle}
            size={112}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-col gap-1 text-ink">
            <span className="font-sign text-display [overflow-wrap:anywhere] md:text-display-lg">
              {handle}
            </span>
            <span className="font-spine text-sm text-ink">
              {ft("starring", { name: displayName })}
            </span>
          </h1>
          {epitaph ? (
            <p className="mt-3 font-hand text-hand break-words text-ink">
              <span className="sr-only">{ft("sleeve_tagline")}: </span>“{epitaph}”
            </p>
          ) : null}
          {aside ? <div className="mt-3">{aside}</div> : null}
        </div>
      </div>
    </section>
  );
}

/** @deprecated the old name; the profile header is the sleeve cover now. */
export const CassetteLabel = SleeveCover;

/** The author's Polaroids, newest first (FR-PROF-006), through the Wall's PolaroidCard in its compact profile form. */
export function PolaroidGrid({
  items,
  title,
  onChanged,
}: {
  items: PolaroidDto[];
  title: string;
  onChanged?: () => void;
}) {
  const ft = useFeatureT(hauntStrings);
  return (
    <section aria-labelledby="pol-title">
      <h2 id="pol-title" className="mb-3 text-xl text-bone">
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="text-base text-bone-dim">{ft("no_polaroids")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {items.map((p) => (
            <li key={p.id} className="min-w-0">
              <PolaroidCard polaroid={p} compact {...(onChanged ? { onChanged } : {})} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Games together as a membership card: one line per game, the results stamped on it. */
export function GamesTogether({
  record,
}: {
  record: { kind: RoomKind; wins: number; losses: number; draws: number }[];
}) {
  const ft = useFeatureT(hauntStrings);
  return (
    <section aria-labelledby="rec-title">
      <h2 id="rec-title" className="mb-3 text-xl text-bone">
        {ft("record_title")}
      </h2>
      <div className="paper-card on-paper flex flex-col gap-3 p-4 sm:p-5">
        <p className="font-spine text-sm text-ink-soft">{ft("membership_title")}</p>
        {record.length === 0 ? (
          <p className="text-base text-ink">{ft("membership_none")}</p>
        ) : (
          <table className="w-full text-left text-base text-ink">
            <thead className="sr-only">
              <tr>
                <th scope="col">{ft("record_game")}</th>
                <th scope="col">{ft("record_w")}</th>
                <th scope="col">{ft("record_l")}</th>
                <th scope="col">{ft("record_d")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/20">
              {record.map((r) => (
                <tr key={r.kind}>
                  <th scope="row" className="py-2 pr-2 font-semibold">
                    {GAME_NAMES[r.kind]}
                  </th>
                  <td className="py-2 pr-1 text-right">
                    <Stamp ink="red" size="sm" seed={`won:${r.kind}`}>
                      {ft("stamp_won", { n: r.wins })}
                    </Stamp>
                  </td>
                  <td className="py-2 pr-1 text-right">
                    <Stamp ink="blue" size="sm" seed={`lost:${r.kind}`}>
                      {ft("stamp_lost", { n: r.losses })}
                    </Stamp>
                  </td>
                  <td className="py-2 text-right">
                    <Stamp ink="ink" size="sm" seed={`drawn:${r.kind}`}>
                      {ft("stamp_drawn", { n: r.draws })}
                    </Stamp>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
