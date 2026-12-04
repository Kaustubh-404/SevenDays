"use client";
// TagPicker (FR-WALL-004): tag up to 5 of your ACTIVE bonds. Toggle chips with aria-pressed; at 5 the rest disable
// and say why.
import { useId } from "react";
import { POLAROID_MAX_TAGS, type BondListItem } from "@sd/contracts";
import { AvatarCostume } from "@/components/costumes";
import { useFeatureT } from "@/lib/i18n";
import { wallStrings } from "@/features/wall/strings";

export interface TagPickerProps {
  /** Active bonds (null while loading). */
  bonds: BondListItem[] | null;
  selected: string[];
  onChange: (handles: string[]) => void;
  max?: number;
}

export function TagPicker({ bonds, selected, onChange, max = POLAROID_MAX_TAGS }: TagPickerProps) {
  const ft = useFeatureT(wallStrings);
  const labelId = useId();
  const noteId = useId();
  const full = selected.length >= max;

  function toggle(handle: string) {
    if (selected.includes(handle)) onChange(selected.filter((h) => h !== handle));
    else if (!full) onChange([...selected, handle]);
  }

  return (
    <div role="group" aria-labelledby={labelId} aria-describedby={noteId} className="flex flex-col gap-2">
      <span id={labelId} className="text-sm font-semibold text-bone">{ft("tag_label")}</span>
      {bonds === null ? (
        <p role="status" className="text-sm text-bone-dim">{ft("tag_loading")}</p>
      ) : bonds.length === 0 ? (
        <p className="text-sm text-bone-dim">{ft("tag_none")}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {bonds.map((b) => {
            const on = selected.includes(b.other.handle);
            return (
              <li key={b.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => toggle(b.other.handle)}
                  className={`key ${on ? "key-lantern" : "key-ghost"} min-h-12 gap-2 py-1 pl-1.5 pr-4 text-sm normal-case tracking-normal`}
                >
                  <AvatarCostume
                    costumeId={b.other.avatar.costumeId}
                    photoUrl={b.other.avatar.kind === "photo" ? b.other.avatar.url : null}
                    alt=""
                    size={32}
                  />
                  <span>@{b.other.handle}</span>
                  {on ? (
                    <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3">
                      <path d="M2 6.5 L5 9 L10 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p id={noteId} aria-live="polite" className="text-xs text-bone-dim">
        {full ? ft("tag_max") : ""}
      </p>
    </div>
  );
}
