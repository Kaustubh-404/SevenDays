"use client";
// The ⋯ menu on a PolaroidCard (FR-WALL-009/010/011, §15.8, FR-SAFE-004/005):
//   author        → Delete (confirm) → DELETE /api/polaroids/[id]
//   tagged viewer → Remove my tag     → POST /api/polaroids/untag
//   other viewers → Report (reason)   → POST /api/reports   (hidden for the reporter at once, CP-SAFE-04)
//                 → Block author      → POST /api/blocks    (CP-SAFE-03; they aren't told)
import { useId, useState } from "react";
import { Ban, Flag, MoreHorizontal, Tag, Trash2 } from "@/components/shared/icons";
import type { PolaroidDto, ReportReason } from "@sd/contracts";
import { api } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { GhostButton, PrimaryButton, SafetyLink, Sheet, toast } from "@/components/shared";
import { wallStrings } from "@/features/wall/strings";

const REASONS = ["inappropriate_photo", "harassment", "impersonation", "other"] as const satisfies readonly ReportReason[];

type View = "menu" | "delete" | "report" | "block";
export type PolaroidGone = "deleted" | "reported" | "blocked";

export interface PolaroidMenuProps {
  polaroid: PolaroidDto;
  /** The viewer's handle (null while unknown). */
  viewerHandle: string | null;
  onGone: (why: PolaroidGone) => void;
  onUntagged: () => void;
  /** Smaller trigger placement for compact cards. */
  overlay?: boolean;
}

export function PolaroidMenu({ polaroid, viewerHandle, onGone, onUntagged, overlay = false }: PolaroidMenuProps) {
  const ft = useFeatureT(wallStrings);
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();
  const errId = useId();

  const author = `@${polaroid.author.handle}`;
  const isTagged = Boolean(viewerHandle) && polaroid.tags.some((x) => x.handle === viewerHandle);

  function reset(next: boolean) {
    setOpen(next);
    if (!next) {
      setView("menu");
      setReason(null);
      setNote("");
      setError(null);
      setBusy(false);
    }
  }

  function failMessage(code: string, message: string): string {
    if (code === "rate_limited") return t("CP-ERR-05");
    if (code === "network") return t("CP-ERR-03");
    if (code === "privacy_block") return message;
    return t("CP-ERR-04");
  }

  async function doDelete() {
    setBusy(true);
    const r = await api.del<{ ok: true }>(`/api/polaroids/${polaroid.id}`, undefined);
    setBusy(false);
    if (!r.ok && r.code !== "not_found") return setError(failMessage(r.code, r.message));
    toast(ft("deleted"));
    reset(false);
    onGone("deleted");
  }

  async function doUntag() {
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/polaroids/untag", { polaroidId: polaroid.id });
    setBusy(false);
    if (!r.ok) return setError(failMessage(r.code, r.message));
    toast(ft("tag_removed"));
    reset(false);
    onUntagged();
  }

  async function doReport() {
    if (!reason) return;
    setBusy(true);
    const trimmed = note.trim();
    const r = await api.post<{ ok: true }>("/api/reports", {
      targetType: "polaroid",
      targetId: polaroid.id,
      reason,
      ...(trimmed ? { note: trimmed.slice(0, 280) } : {}),
    });
    setBusy(false);
    if (!r.ok) return setError(failMessage(r.code, r.message));
    toast(t("CP-SAFE-04"));
    reset(false);
    onGone("reported");
  }

  async function doBlock() {
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/blocks", { handle: polaroid.author.handle });
    setBusy(false);
    if (!r.ok) return setError(failMessage(r.code, r.message));
    toast(t("CP-SAFE-blocked_done"));
    reset(false);
    onGone("blocked");
  }

  const title =
    view === "delete" ? ft("delete_title") : view === "report" ? ft("report_title") : view === "block" ? ft("block", { handle: author }) : ft("options");

  const footer =
    view === "delete" ? (
      <>
        <PrimaryButton block busy={busy} onClick={() => void doDelete()} icon={<Trash2 className="size-4" />}>
          {ft("delete")}
        </PrimaryButton>
        <GhostButton block onClick={() => setView("menu")}>{ft("cancel")}</GhostButton>
      </>
    ) : view === "report" ? (
      <>
        <PrimaryButton block busy={busy} disabled={!reason} onClick={() => void doReport()} icon={<Flag className="size-4" />}>
          {ft("report_send")}
        </PrimaryButton>
        <GhostButton block onClick={() => setView("menu")}>{ft("cancel")}</GhostButton>
      </>
    ) : view === "block" ? (
      <>
        <PrimaryButton block busy={busy} onClick={() => void doBlock()} icon={<Ban className="size-4" />}>
          {ft("block_do")}
        </PrimaryButton>
        <GhostButton block onClick={() => setView("menu")}>{ft("cancel")}</GhostButton>
      </>
    ) : undefined;

  const item =
    "flex min-h-12 w-full items-center gap-3 rounded-paper px-3 text-left text-base text-bone hover-fine:bg-surface-2 disabled:opacity-50";

  return (
    <Sheet
      open={open}
      onOpenChange={reset}
      title={title}
      {...(footer ? { footer } : {})}
      trigger={
        <button
          type="button"
          aria-label={polaroid.isMine ? ft("options") : ft("options_for", { handle: author })}
          className={`inline-flex size-11 shrink-0 items-center justify-center rounded-key text-bone-dim hover-fine:bg-surface-2 hover-fine:text-bone ${
            overlay ? "bg-void/80 text-bone" : ""
          }`}
        >
          <MoreHorizontal aria-hidden="true" className="size-5" />
        </button>
      }
    >
      {view === "menu" ? (
        <ul className="flex flex-col gap-1 pb-2">
          {polaroid.isMine ? (
            <li>
              <button type="button" className={item} onClick={() => { setError(null); setView("delete"); }}>
                <Trash2 aria-hidden="true" className="size-5 text-lantern" /> {ft("delete")}
              </button>
            </li>
          ) : null}
          {!polaroid.isMine && isTagged ? (
            <li>
              <button type="button" className={item} disabled={busy} aria-busy={busy || undefined} onClick={() => void doUntag()}>
                <Tag aria-hidden="true" className="size-5 text-bone-dim" /> {ft("remove_tag")}
              </button>
            </li>
          ) : null}
          {!polaroid.isMine ? (
            <>
              <li>
                <button type="button" className={item} onClick={() => { setError(null); setView("report"); }}>
                  <Flag aria-hidden="true" className="size-5 text-lantern" /> {ft("report")}
                </button>
              </li>
              <li>
                <button type="button" className={item} onClick={() => { setError(null); setView("block"); }}>
                  <Ban aria-hidden="true" className="size-5 text-bone-dim" /> {ft("block", { handle: author })}
                </button>
              </li>
            </>
          ) : null}
        </ul>
      ) : null}

      {view === "delete" ? <p className="measure text-base text-bone-dim">{ft("delete_body")}</p> : null}

      {view === "block" ? <p className="measure text-base text-bone-dim">{t("CP-SAFE-03", { handle: author })}</p> : null}

      {view === "report" ? (
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1" aria-describedby={error ? errId : undefined}>
            <legend className="mb-2 text-sm text-bone-dim">{ft("report_why")}</legend>
            {REASONS.map((r) => (
              <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-paper px-2 text-bone hover-fine:bg-surface-2">
                <input type="radio" name={`reason-${polaroid.id}`} value={r} checked={reason === r} onChange={() => setReason(r)} />
                {ft(`reason_${r}`)}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-1">
            <label htmlFor={noteId} className="text-sm text-bone-dim">{ft("report_note")}</label>
            <textarea id={noteId} value={note} maxLength={280} rows={3} onChange={(e) => setNote(e.target.value)} className="w-full px-3 py-2 text-base" />
          </div>
          <SafetyLink />
        </div>
      ) : null}

      <p id={errId} role="alert" className="mt-2 text-sm text-lantern empty:hidden">{error ?? ""}</p>
    </Sheet>
  );
}
