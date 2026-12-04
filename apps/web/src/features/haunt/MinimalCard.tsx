// MinimalCard (§8.3, FR-PROF-007): what a non-bond sees — costume avatar (never a photo), display name, @handle. On
// the shelf's index-card paper (ui-brief §3: an object, not a bordered card); children sit on the same paper, so they
// use ink colours (`text-ink`, `text-ink-soft`).
import type { ReactNode } from "react";
import type { CostumeId } from "@sd/contracts";
import { CostumeAvatar } from "@/components/objects/CostumeAvatar";

export function MinimalCard({
  handle,
  displayName,
  costumeId,
  headingLevel = 2,
  children,
  note,
}: {
  handle: string;
  displayName: string;
  costumeId: CostumeId;
  headingLevel?: 1 | 2 | 3;
  children?: ReactNode;
  note?: ReactNode;
}) {
  const H = `h${headingLevel}` as const;
  return (
    <article className="paper-card on-paper flex flex-col gap-4 p-4 text-ink md:p-6">
      <div className="flex items-center gap-4">
        <CostumeAvatar costumeId={costumeId} handle={handle} size={72} />
        <div className="min-w-0">
          <H className="truncate font-hand text-[28px] leading-[34px] text-ink">{displayName}</H>
          <p className="truncate font-spine text-sm text-ink-soft">@{handle}</p>
        </div>
      </div>
      {children}
      {note ? <p className="text-sm text-ink-soft">{note}</p> : null}
    </article>
  );
}
