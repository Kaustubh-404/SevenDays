// The team's captures (SHOOT_LIST), as processed by scripts/assets/captures.py into apps/web/public/capture/.
// Objects read this registry: a capture that exists replaces its grey Placeholder everywhere; a missing one keeps the
// placeholder (docs/design/ui-brief.md §0.1). Pure data, safe on the server and the client.
import type { CostumeId } from "@sd/contracts";
import raw from "./captures.json";

/** A sprite strip: `frames` frames side by side, each `w`×`h`. */
export interface Sprite {
  src: string;
  frames: number;
  w: number;
  h: number;
}
/** A still at two widths (phone, laptop), AVIF with a WebP fallback. */
export interface Still {
  avif: string;
  webp: string;
  small?: { avif: string; webp: string };
  w: number;
  h: number;
}

interface Registry {
  C1: Sprite | null;
  "C1-hero": string | null;
  C2: Sprite | null;
  C3: Sprite | null;
  C4: Sprite | null;
  "C5-tall": Still | null;
  "C5-lean": Still | null;
  "C5-glow": Still | null;
  "C5-cold": Still | null;
  R1: Still | null;
  R2: Still | null;
  V1: Still | null;
  S4: Partial<Record<CostumeId, string>>;
}

export const CAPTURES = raw as unknown as Registry;
