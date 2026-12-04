// Summons contracts (§13.4).
import { z } from "zod";
import { IanaTz, IsoDate, LinkToken, Uuid } from "./common";
import { SummonKind, SummonStatus, SummonVoteValue } from "./enums";
import { CostumeId } from "./people";

export const SUMMON_DEFAULT_DURATION: Record<z.infer<typeof SummonKind>, number> = {
  call: 30,
  meet: 120,
  game_night: 60,
  watch: 150,
};
export const SUMMON_LABEL: Record<z.infer<typeof SummonKind>, string> = {
  call: "Séance call",
  meet: "In-person haunting",
  game_night: "Arcade night",
  watch: "Watch party",
};
/** Options must be ≥ 30 minutes in the future at creation. */
export const SUMMON_MIN_LEAD_MS = 30 * 60 * 1000;

export const SummonOptionInput = z.strictObject({
  startsAt: IsoDate,
  durationMin: z.number().int().min(15).max(600).optional(),
});
export const SummonCreateRequest = z.strictObject({
  kind: SummonKind,
  title: z.string().trim().min(1).max(60),
  inviteeHandles: z.array(z.string().max(40)).min(1).max(5),
  options: z.array(SummonOptionInput).min(2).max(4),
  tz: IanaTz,
  clientRef: Uuid,
});
export type SummonCreateRequest = z.input<typeof SummonCreateRequest>;

export const SummonMemberDto = z.object({
  handle: z.string(),
  displayName: z.string(),
  costumeId: CostumeId,
  isCreator: z.boolean(),
  isYou: z.boolean(),
});
export const SummonOptionDto = z.object({
  id: Uuid,
  startsAt: IsoDate,
  durationMin: z.number().int(),
  votes: z.array(z.object({ handle: z.string(), value: SummonVoteValue })),
  allYes: z.boolean(),
  past: z.boolean(),
});
export const SummonDto = z.object({
  id: Uuid,
  kind: SummonKind,
  title: z.string(),
  status: SummonStatus,
  creatorTz: z.string(),
  isCreator: z.boolean(),
  members: z.array(SummonMemberDto),
  options: z.array(SummonOptionDto),
  riseCount: z.number().int(),
  nextRiseAt: IsoDate,
  confirmedOptionId: Uuid.nullable(),
  createdAt: IsoDate,
  url: z.string().nullable(),
  allOptionsPast: z.boolean(),
});
export type SummonDto = z.infer<typeof SummonDto>;
export const SummonResponse = z.object({ summon: SummonDto });
export const SummonListQuery = z.strictObject({ status: z.enum(["open", "confirmed", "past", "all"]).default("all") });
export const SummonListResponse = z.object({ items: z.array(SummonDto) });
export type SummonListResponse = z.infer<typeof SummonListResponse>;

export const SummonVoteRequest = z.strictObject({
  votes: z.array(z.strictObject({ optionId: Uuid, value: SummonVoteValue })).min(1).max(4),
});
export const SummonConfirmRequest = z.strictObject({ optionId: Uuid });
export const SummonAddOptionsRequest = z.strictObject({ options: z.array(SummonOptionInput).min(1).max(4) });
export const SummonResolveQuery = z.strictObject({ token: LinkToken });
export const SummonResolveResponse = z.object({ summonId: Uuid });
