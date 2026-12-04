// Arcade metadata (§9.8 tiles). Boards live in apps/web (decision #13); this is data only.
import { GAME_NAMES, ROOM_MODE_OF, isE2EKind } from "@sd/contracts";
import type { RoomKind, RoomMode } from "@sd/contracts";
import { maxMoves } from "./engine";

export type ArcadeTag = "catch-up" | "quick" | "live";
export type ArcadeTile = {
  kind: RoomKind;
  name: string;
  tag: ArcadeTag;
  /** Shown on the tile, e.g. "2–4 min". */
  length: string;
  players: 2;
  mode: RoomMode;
  /** Catch-up games are end-to-end encrypted and started by sharing the /g/ link (FR-ENGINE-008). */
  e2e: boolean;
  /** Keyboard map shown in the help sheet (FR-G-COFFIN-004, FR-G-TRACK-002). */
  keyboard: string;
  /** False → tile shows "Coming soon" (never a broken game). */
  shipped: boolean;
  /** Feature flag the tile needs, if any. */
  flag: string | null;
  release: "P1" | "P2" | "S";
  /** Every tile offers "Practise with Kavya (bot)". */
  botPractice: true;
  maxMoves: number;
};

const tile = (
  kind: RoomKind,
  tag: ArcadeTag,
  length: string,
  keyboard: string,
  release: ArcadeTile["release"],
  shipped: boolean,
  flag: string | null = null,
): ArcadeTile => ({
  kind,
  name: GAME_NAMES[kind],
  tag,
  length,
  players: 2,
  mode: ROOM_MODE_OF[kind],
  e2e: isE2EKind(kind),
  keyboard,
  shipped,
  flag,
  release,
  botPractice: true,
  maxMoves: maxMoves(kind),
});

/** Tiles in §9.8 order. */
export const ARCADE_TILES: readonly ArcadeTile[] = [
  tile(
    "since_we_last_spoke",
    "catch-up",
    "2–4 min",
    "Tab moves between statements · 1–3 marks your fib · Enter seals",
    "P1",
    true,
  ),
  tile(
    "remember_when",
    "catch-up",
    "2–4 min",
    "Tab moves between answers · S Same, C Close, N Never happened · Enter seals",
    "P2",
    true,
  ),
  tile("coffin_drop", "quick", "3–6 min", "1–7 pick a column · Enter drops", "P1", true),
  tile("trick_or_treat", "quick", "2 min", "1 Treat · 2 Trick · Enter seals", "P2", true),
  tile(
    "tracking",
    "live",
    "3–5 min",
    "←/→ turn your dial · Q ⬅ W ✋ E ➡ quick-chat · two-hands mode: A/D horizontal, ←/→ vertical",
    "S",
    false,
    "tracking",
  ),
];

export const tileFor = (kind: RoomKind): ArcadeTile => {
  const t = ARCADE_TILES.find((x) => x.kind === kind);
  if (!t) throw new Error(`No tile for ${kind}`);
  return t;
};

/** Coffin Drop keyboard: keys 1–7 select a column (FR-G-COFFIN-004). Returns the column or null. */
export function coffinKeyToColumn(key: string): number | null {
  if (key.length !== 1) return null;
  const n = key.charCodeAt(0) - 49; // '1' → 0
  return n >= 0 && n <= 6 ? n : null;
}
