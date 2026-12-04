"use client";
// Small shared pieces of the /demo screener (ui-brief §6 /demo, §0.7, spec decision #63).
// - `BotLabel`: "DEMO GHOST · bot" word for word (CP-DEMO-01). Printed in the body face without text-transform, so the
//   "bot" stays lower-case, and with no hidden punctuation, so it reads (and copies) exactly as written.
// - `Screener`: the one SCREENER COPY sticker per demo object (the demo tape, the demo Haunt, its wall, its summon).
// - `useLaptop`: ≥ 1024 px (the two-column screener).
import { useSyncExternalStore } from "react";
import { Sticker } from "@/components/objects";
import { useT, useFeatureT } from "@/lib/i18n";
import { demoStrings } from "./strings";

export function BotLabel({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <span
      data-bot-label
      className={`inline-block whitespace-nowrap font-body text-xs font-semibold normal-case tracking-normal ${className ?? "text-ink-soft"}`}
    >
      {t("CP-DEMO-01")}
    </span>
  );
}

/** A rental sticker on the label paper; `seed` keeps each object's tilt stable. */
export function Screener({ seed, className }: { seed: string; className?: string }) {
  const ft = useFeatureT(demoStrings);
  return (
    <Sticker kind="screener" seed={`screener:${seed}`} className={className}>
      <span data-testid="screener-copy">{ft("screener")}</span>
    </Sticker>
  );
}

const LAPTOP = "(min-width: 1024px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(LAPTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** True at ≥ 1024 px. False during SSR and hydration (the phone layout is the default). */
export function useLaptop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(LAPTOP).matches,
    () => false,
  );
}
