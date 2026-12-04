// The 12 avatar costume presets (FR-PROF-004). IDs are the DDL contract (§12.3); display names follow §17.10.
// Spec conflict note (docs/spec-decisions.md #1): §17.10 lists "Chai Ghost" and "Werewolf Hoodie", §12.3 lists
// `scarecrow` and `vhs_head`. The DDL IDs win; `diya_spirit` is the Lantern Wisp ("the kindness costume").
export const COSTUME_IDS = [
  "pumpkin",
  "bedsheet_ghost",
  "vampire",
  "witch",
  "skeleton",
  "mummy",
  "zombie",
  "black_cat",
  "bat",
  "scarecrow",
  "diya_spirit",
  "vhs_head",
] as const;
type CostumeKey = (typeof COSTUME_IDS)[number];
export const DEFAULT_COSTUME: CostumeKey = "bedsheet_ghost";

export const COSTUME_NAMES: Record<CostumeKey, string> = {
  pumpkin: "Pumpkin Head",
  bedsheet_ghost: "Bedsheet Ghost",
  vampire: "Vampire Cape",
  witch: "Witch Hat",
  skeleton: "Friendly Skeleton",
  mummy: "Mummy Wraps",
  zombie: "Zombie Office Worker",
  black_cat: "Black Cat",
  bat: "Bat",
  scarecrow: "Scarecrow",
  diya_spirit: "Lantern Wisp",
  vhs_head: "VHS Head",
};
