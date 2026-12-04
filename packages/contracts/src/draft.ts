// AI opener drafting contracts (§14). There is NO field for a name or number.
import { z } from "zod";
import { Uuid } from "./common";
import { Lang } from "./enums";

export const DRAFT_TONES = ["warm", "funny", "nostalgic"] as const;
export const DraftTone = z.enum(DRAFT_TONES);
export type DraftTone = z.infer<typeof DraftTone>;
export const HOW_WE_KNEW = ["school", "college", "work", "neighbour", "family", "hostel", "other"] as const;
export const GAPS = ["<1y", "1-3y", "3-10y", "10y+"] as const;

export const DraftRequest = z.strictObject({
  nodeId: Uuid,
  lang: Lang,
  vibe: DraftTone,
  howWeKnew: z.enum(HOW_WE_KNEW),
  gap: z.enum(GAPS),
  /** Optional, ≤ 160 chars, already redacted on the device: uses {friend} for the name. */
  memory: z.string().max(160).optional(),
  includeCandleLink: z.boolean().default(false),
  /** "Try other words" counter: varies the dedupe key and template choice; never sent to the model. */
  regen: z.number().int().min(0).max(50).optional(),
});
export type DraftRequest = z.infer<typeof DraftRequest>;

export const OpenerSource = z.enum(["ai", "template", "mock", "cached"]);
export type OpenerSource = z.infer<typeof OpenerSource>;
export const Opener = z.object({
  id: z.string(),
  text: z.string().min(1).max(300),
  tone: DraftTone,
  language: Lang,
  source: OpenerSource,
});
export type Opener = z.infer<typeof Opener>;

export const DraftResponse = z.object({
  mode: z.enum(["live", "template", "mock"]),
  openers: z.array(Opener).length(3),
  /** Remaining drafts for this player this hour (CP-AI-03). */
  remainingThisHour: z.number().int().min(0),
});
export type DraftResponse = z.infer<typeof DraftResponse>;

/** The model's structured output (§14.5). Exactly 3 items. */
export const OpenersSchema = z.object({
  openers: z
    .array(
      z.object({
        text: z.string().min(1).max(280),
        tone: DraftTone,
        language: Lang,
      }),
    )
    .length(3),
});
export type OpenersOutput = z.infer<typeof OpenersSchema>;

/** Opener length bounds (FR-AI-004 ∩ §14.6): 40–280 chars; ≤ 230 when a candle link follows. */
export const OPENER_MIN = 40;
export const OPENER_MAX = 280;
export const OPENER_MAX_WITH_LINK = 230;
