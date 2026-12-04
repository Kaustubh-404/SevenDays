// Shared person-shaped DTOs (avatars, profiles, minimal cards).
import { z } from "zod";
import { COSTUME_IDS } from "./costumes";
import { AvatarKind } from "./enums";

export const CostumeId = z.enum(COSTUME_IDS);
export type CostumeId = z.infer<typeof CostumeId>;

export const AvatarDto = z.object({
  kind: AvatarKind,
  costumeId: CostumeId,
  /** Signed URL (1 h) for photo avatars, only for self and bonds. */
  url: z.string().nullable(),
});
export type AvatarDto = z.infer<typeof AvatarDto>;

export const ProfileDto = z.object({
  handle: z.string(),
  displayName: z.string(),
  epitaph: z.string().nullable(),
  avatar: AvatarDto,
});
export type ProfileDto = z.infer<typeof ProfileDto>;

export const MinimalCardDto = z.object({
  handle: z.string(),
  displayName: z.string(),
  avatar: z.object({ kind: z.literal("costume"), costumeId: CostumeId }),
});
export type MinimalCardDto = z.infer<typeof MinimalCardDto>;

