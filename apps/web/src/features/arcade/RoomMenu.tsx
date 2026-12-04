"use client";
// RoomMenu (§17.2.15): rules, End this game (abandon), Claim the win (72 h forfeit), Nudge (WhatsApp, once a day),
// Report room, Block opponent. Bot games only get the rules and a way back.
import Link from "next/link";
import { useState } from "react";
import {
  Flag,
  MoreVertical,
  ShieldOff,
  Trophy,
  BellRing,
  DoorOpen,
} from "@/components/shared/icons";
import { ARCADE_TILES } from "@sd/games";
import type { ReportReason } from "@sd/contracts";
import { GhostButton, PrimaryButton, SafetyLink, Sheet, toast } from "@/components/shared";
import { api } from "@/lib/api";
import { useFeatureT, useT } from "@/lib/i18n";
import { whatsappUrl } from "@/lib/share";
import { opponentOf, themName, type ArcadeView, type GameAdapter } from "./core";
import { ARCADE_STRINGS } from "./strings";

export interface RoomMenuProps {
  adapter: GameAdapter;
  /** Refetch after a server-side change (abandon). */
  onChanged?: () => void;
}

/** The registry's keyboard map uses arrow and hand glyphs as icons; spell them out (brief §8.9). Pure. */
export function plainKeys(keyboard: string): string {
  return keyboard
    .replace(/\u2B05\uFE0F?/g, "left")
    .replace(/\u270B\uFE0F?/g, "hold")
    .replace(/\u27A1\uFE0F?/g, "right");
}

/** The rules of the room's game, with the keyboard map for fine pointers. `onPaper` = ink on card stock. */
export function RulesText({ view, onPaper = false }: { view: ArcadeView; onPaper?: boolean }) {
  const ft = useFeatureT(ARCADE_STRINGS);
  const tile = ARCADE_TILES.find((x) => x.kind === view.kind);
  return (
    <div className="flex flex-col gap-2">
      <p className={`measure text-base ${onPaper ? "text-ink" : "text-bone"}`}>
        {ft(`rules_${view.kind}`)}
      </p>
      {tile ? (
        <p
          className={`hidden text-sm pointer-fine:block ${onPaper ? "text-ink-soft" : "text-bone-dim"}`}
        >
          <span className={`font-semibold ${onPaper ? "text-ink" : "text-bone"}`}>
            {ft("keyboardHelp")}:{" "}
          </span>
          {plainKeys(tile.keyboard)}
        </p>
      ) : null}
    </div>
  );
}

export function nudgeText(t: ReturnType<typeof useT>["t"], link: string): string {
  return t("CP-WA-04", { link }).replace(link, "").trim();
}

export function RoomMenu({ adapter, onChanged }: RoomMenuProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"menu" | "end" | "report" | "block">("menu");
  const [busy, setBusy] = useState(false);
  const view = adapter.view;
  const opp = opponentOf(view);
  const server = adapter.source === "server";
  const live = view.status === "active" || view.status === "waiting";

  const close = () => {
    setOpen(false);
    setMode("menu");
  };

  const endGame = async () => {
    setBusy(true);
    const r = await api.post<{ ok: true }>(`/api/rooms/${view.roomId}/abandon`, {});
    setBusy(false);
    if (r.ok) {
      toast(ft("ended"));
      close();
      onChanged?.();
    } else toast.error(r.code === "rate_limited" ? t("CP-ERR-05") : r.message);
  };

  const claim = async () => {
    setBusy(true);
    const r = await adapter.send({ type: "claim_forfeit" });
    setBusy(false);
    if (r.ok) close();
    else if (!r.silent) toast.error(r.message || ft("errorGeneric"));
  };

  const nudge = () => {
    const link = adapter.link;
    if (!link) return;
    // open WhatsApp inside the tap (popup blockers), then mark the nudge on the server
    const { url } = whatsappUrl(nudgeText(t, link), link);
    window.open(url, "_blank", "noopener");
    void api.post<{ ok: true }>(`/api/rooms/${view.roomId}/nudge`, {}).then((r) => {
      if (!r.ok && r.code === "rate_limited") toast(ft("nudgeOnce"));
      onChanged?.();
    });
    close();
  };

  const report = async (reason: ReportReason) => {
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/reports", {
      targetType: "room",
      targetId: view.roomId,
      reason,
    });
    setBusy(false);
    if (r.ok) {
      toast(t("CP-SAFE-04"));
      close();
    } else toast.error(r.code === "rate_limited" ? t("CP-ERR-05") : r.message);
  };

  const block = async () => {
    if (!opp.handle) return;
    setBusy(true);
    const r = await api.post<{ ok: true }>("/api/blocks", { handle: opp.handle, action: "block" });
    if (r.ok && live) await api.post(`/api/rooms/${view.roomId}/abandon`, {}); // a block ends the room (§9.1)
    setBusy(false);
    if (r.ok) {
      toast(ft("blocked"));
      close();
      onChanged?.();
    } else toast.error(r.message);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => (o ? setOpen(true) : close())}
      title={
        mode === "report"
          ? ft("reportWhy")
          : mode === "block"
            ? ft("block", { handle: themName(view) })
            : ft("menu")
      }
      trigger={
        <button
          type="button"
          aria-label={ft("menu")}
          className="tap -mr-1 inline-flex items-center justify-center rounded-[6px] text-bone-dim hover-fine:text-bone"
        >
          <MoreVertical aria-hidden="true" className="size-5" />
        </button>
      }
    >
      {mode === "menu" ? (
        <div className="flex flex-col gap-4">
          <section aria-labelledby="room-rules">
            <h3 id="room-rules" className="mb-1 text-lg text-bone">
              {ft("rules")}
            </h3>
            <RulesText view={view} />
          </section>
          <div className="flex flex-col gap-2">
            {server && view.canNudge && adapter.link ? (
              <GhostButton block icon={<BellRing className="size-4" />} onClick={nudge}>
                {ft("nudge")}
              </GhostButton>
            ) : null}
            {server && view.canClaimForfeit ? (
              <div className="flex flex-col gap-1">
                <PrimaryButton
                  block
                  busy={busy}
                  icon={<Trophy className="size-4" />}
                  onClick={() => void claim()}
                >
                  {ft("claimWin")}
                </PrimaryButton>
                <p className="text-sm text-bone-dim">{ft("claimWinHelp")}</p>
              </div>
            ) : null}
            {server && live ? (
              <GhostButton
                block
                icon={<DoorOpen className="size-4" />}
                onClick={() => setMode("end")}
              >
                {ft("endGame")}
              </GhostButton>
            ) : null}
            {server ? (
              <GhostButton
                block
                icon={<Flag className="size-4" />}
                onClick={() => setMode("report")}
              >
                {ft("report")}
              </GhostButton>
            ) : null}
            {server && opp.handle && !opp.isYou ? (
              <GhostButton
                block
                icon={<ShieldOff className="size-4" />}
                onClick={() => setMode("block")}
              >
                {ft("block", { handle: themName(view) })}
              </GhostButton>
            ) : null}
            {!server ? (
              <Link
                href="/arcade"
                className="key key-ghost min-h-11 normal-case tracking-normal no-underline"
              >
                {ft("back")}
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {mode === "end" ? (
        <div className="flex flex-col gap-3">
          <p className="measure text-base text-bone">{ft("endConfirm")}</p>
          <div className="flex flex-col gap-2 md:flex-row-reverse">
            <PrimaryButton busy={busy} onClick={() => void endGame()}>
              {ft("endConfirmYes")}
            </PrimaryButton>
            <GhostButton onClick={() => setMode("menu")}>{ft("cancel")}</GhostButton>
          </div>
        </div>
      ) : null}

      {mode === "report" ? (
        <div className="flex flex-col gap-2">
          {(["harassment", "unwanted_contact", "other"] as const).map((r) => (
            <GhostButton key={r} block disabled={busy} onClick={() => void report(r)}>
              {ft(`reason_${r}`)}
            </GhostButton>
          ))}
          <GhostButton block onClick={() => setMode("menu")}>
            {ft("cancel")}
          </GhostButton>
          <SafetyLink className="mt-1" />
        </div>
      ) : null}

      {mode === "block" ? (
        <div className="flex flex-col gap-3">
          <p className="measure text-base text-bone">
            {t("CP-SAFE-03", { handle: themName(view) })}
          </p>
          <div className="flex flex-col gap-2 md:flex-row-reverse">
            <PrimaryButton busy={busy} onClick={() => void block()}>
              {ft("blockConfirmYes")}
            </PrimaryButton>
            <GhostButton onClick={() => setMode("menu")}>{ft("cancel")}</GhostButton>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
