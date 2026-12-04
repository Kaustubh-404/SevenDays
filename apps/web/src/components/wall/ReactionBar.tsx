"use client";
// ReactionBar (§17.2.16, FR-WALL-008; ui-brief §2.3 "no emoji as icons"): candle / laugh / boo toggles, each a sprite
// icon over its word. Every viewer sees only their own state (aria-pressed + a filled key, never colour alone); the
// author also sees who reacted ("Candle: meera, arjun · Laugh: riya"). Never totals, never counts.
import { useState } from "react";
import type { ReactionKind, ReactionsDto } from "@sd/contracts";
import { Icon, type IconName } from "@/components/shared/Icon";
import { api } from "@/lib/api";
import { useT, useFeatureT } from "@/lib/i18n";
import { toast } from "@/components/shared";
import { wallStrings } from "@/features/wall/strings";

const KINDS: readonly ReactionKind[] = ["candle", "laugh", "boo"];
const ICON: Record<ReactionKind, IconName> = { candle: "matches", laugh: "smiley", boo: "ghost" };

export interface ReactionBarProps {
  polaroidId: string;
  reactions: ReactionsDto;
  /** The author sees who reacted (the API returns `list` only to them). */
  isMine: boolean;
  compact?: boolean;
}

export function ReactionBar({ polaroidId, reactions, isMine, compact = false }: ReactionBarProps) {
  const ft = useFeatureT(wallStrings);
  const { t } = useT();
  const [mine, setMine] = useState<ReactionKind[]>(reactions.mine);
  const [list, setList] = useState(reactions.list);
  const [busy, setBusy] = useState<ReactionKind | null>(null);

  async function toggle(kind: ReactionKind) {
    if (busy) return;
    const on = !mine.includes(kind);
    const before = mine;
    setMine(on ? [...mine, kind] : mine.filter((k) => k !== kind)); // optimistic
    setBusy(kind);
    const r = await api.post<{ reactions: ReactionsDto }>("/api/reactions", { polaroidId, kind, on });
    setBusy(null);
    if (r.ok) {
      setMine(r.data.reactions.mine);
      if (r.data.reactions.list) setList(r.data.reactions.list);
      return;
    }
    setMine(before);
    toast.error(r.code === "rate_limited" ? t("CP-ERR-05") : r.code === "privacy_block" ? r.message : t("CP-ERR-04"));
  }

  const who = (list ?? []).filter((x) => x.handles.length > 0);

  return (
    <div className={compact ? "mt-2" : "mt-3"}>
      <div role="group" aria-label={ft("reaction_group")} className="flex flex-wrap items-stretch gap-1.5">
        {KINDS.map((kind) => {
          const pressed = mine.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={pressed}
              aria-busy={busy === kind || undefined}
              onClick={() => void toggle(kind)}
              className={`key ${pressed ? "key-lantern" : "key-ghost"} min-h-12 min-w-12 flex-col gap-0.5 px-1.5 py-1 text-xs normal-case tracking-normal`}
            >
              <Icon name={ICON[kind]} size={20} />
              <span className={pressed ? "font-bold" : "font-semibold"}>{ft(`reaction_${kind}`)}</span>
            </button>
          );
        })}
      </div>
      {isMine && who.length > 0 ? (
        <p className="mt-2 text-sm text-bone-dim">
          <span className="sr-only">{ft("reacted")}: </span>
          {who.map((x, i) => (
            <span key={x.kind}>
              {i > 0 ? <span aria-hidden="true"> · </span> : null}
              <Icon name={ICON[x.kind]} size={16} className="mr-1 align-[-3px] text-bone-dim" />
              <span>{ft(`reaction_${x.kind}`)}: </span>
              <span className="text-bone">{x.handles.join(", ")}</span>
              {i < who.length - 1 ? <span className="sr-only">.</span> : null}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
