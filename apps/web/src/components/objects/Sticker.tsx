// Sticker (docs/design/ui-brief.md §3): a rental sticker as a state label (NEW RELEASE, REWOUND, SCREENER COPY, needs
// you…), replacing chips. Real words on label paper with a slight seeded tilt; ink colours only (stamp red ≈ 7.9:1,
// stamp blue ≈ 6.7:1 and ink ≈ 15:1 on --paper), so the words carry the state, never the colour. Not a pill, not a
// bordered chip. Copy comes in as children; the English defaults are for places that haven't wired copy yet.
import type { ReactNode } from "react";
import { seedRotation } from "@/lib/fx/seed";
import type { Ink } from "./Stamp";

export type StickerKind = "new" | "rewound" | "screener" | "needs" | "liveish" | "offline" | "sealed" | "custom";

export const STICKER_TEXT: Record<Exclude<StickerKind, "custom">, string> = {
  new: "NEW RELEASE",
  rewound: "REWOUND",
  screener: "SCREENER COPY",
  needs: "needs you",
  liveish: "LIVE-ISH",
  offline: "OFFLINE DRAFTS",
  sealed: "END-TO-END SEALED",
};

export const STICKER_INK: Record<StickerKind, Ink> = {
  new: "red",
  rewound: "red",
  screener: "red",
  needs: "ink",
  liveish: "blue",
  offline: "ink",
  sealed: "blue",
  custom: "ink",
};

const INK_CLASS: Record<Ink, string> = { red: "text-stamp-red", blue: "text-stamp-blue", ink: "text-ink" };

export interface StickerProps {
  kind: StickerKind;
  /** The words (translated). Defaults per kind; required in practice for "custom". */
  children?: ReactNode;
  /** Override the kind's ink. */
  ink?: Ink | undefined;
  /** Seed for the tilt (stable per object). Default: the kind. */
  seed?: string | undefined;
  size?: "sm" | "md" | undefined;
  className?: string | undefined;
}

export function Sticker({ kind, children, ink, seed, size = "sm", className }: StickerProps) {
  const words = children ?? (kind === "custom" ? null : STICKER_TEXT[kind]);
  return (
    <span
      data-sticker={kind}
      className={`paper inline-block whitespace-nowrap font-spine leading-none shadow-[0_1px_0_rgb(0_0_0/0.45),0_4px_8px_-4px_rgb(0_0_0/0.6)] ${size === "sm" ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-sm"} ${INK_CLASS[ink ?? STICKER_INK[kind]]} ${className ?? ""}`}
      style={{ transform: `rotate(${seedRotation(seed ?? `sticker:${kind}`, 2)}deg)` }}
    >
      {words}
    </span>
  );
}
