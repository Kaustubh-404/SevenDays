"use client";
// Whose move it is, as handwriting ("your move" / "Meera is thinking…"), never colour alone. Announced politely when
// it changes.
import { useT, useFeatureT } from "@/lib/i18n";
import { cx, theirMove, themName, yourMove, type ArcadeView } from "./core";
import { ARCADE_STRINGS, type FT } from "./strings";

export function turnLabel(v: ArcadeView, t: ReturnType<typeof useT>["t"], ft: FT): string {
  if (v.status === "waiting") return ft("waitingRoom");
  if (v.status !== "active") return ft("gameOver");
  if (v.mode === "realtime") return ft("bothMove");
  const mine = yourMove(v);
  const theirs = theirMove(v);
  if (mine && theirs && v.mode === "sealed_rounds") return ft("bothMove");
  if (mine) return t("CP-GAME-your_move");
  return ft("thinking", { handle: themName(v) });
}

export function TurnIndicator({ view, className }: { view: ArcadeView; className?: string }) {
  const { t, lang } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const mine = yourMove(view);
  const label = turnLabel(view, t, ft);
  return (
    <p
      aria-live="polite"
      data-testid="turn-indicator"
      {...(lang === "hi" ? { lang: "hi" } : {})}
      className={cx(
        "font-hand text-hand leading-tight [text-wrap:balance]",
        mine ? "text-lantern" : "text-bone-dim",
        className,
      )}
    >
      {label}
    </p>
  );
}
