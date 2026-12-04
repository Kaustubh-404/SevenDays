// Memory Wall contracts (§13.4).
import { z } from "zod";
import { Cursor, IsoDate, Uuid } from "./common";
import { ReactionKind } from "./enums";
import { AvatarDto } from "./people";

export const POLAROID_MAX_BYTES = 2_097_152;
export const POLAROID_MAX_EDGE = 1600;
export const AVATAR_EDGE = 512;
export const POLAROID_DAILY_LIMIT = 10;
export const POLAROID_MAX_TAGS = 5;
export const CAPTION_MAX = 280;

export const UploadUrlRequest = z.strictObject({
  ext: z.enum(["webp", "jpg"]),
  bytes: z.number().int().min(1),
  width: z.number().int().min(1).max(POLAROID_MAX_EDGE),
  height: z.number().int().min(1).max(POLAROID_MAX_EDGE),
  purpose: z.enum(["polaroid", "avatar"]).default("polaroid"),
});
export type UploadUrlRequest = z.input<typeof UploadUrlRequest>;
export const UploadUrlResponse = z.object({
  path: z.string(),
  signedUploadUrl: z.string(),
  token: z.string(),
});
export type UploadUrlResponse = z.infer<typeof UploadUrlResponse>;

export const PolaroidCreateRequest = z.strictObject({
  path: z.string().max(200),
  caption: z.string().max(CAPTION_MAX).default(""),
  /** Alt text is required (§17.2.17, FR-A11Y); stored with the post (polaroids.alt, spec-decisions #8). */
  alt: z.string().min(1).max(200),
  tagHandles: z.array(z.string().max(40)).max(POLAROID_MAX_TAGS).default([]),
  width: z.number().int().min(1).max(POLAROID_MAX_EDGE),
  height: z.number().int().min(1).max(POLAROID_MAX_EDGE),
  clientRef: Uuid,
});
export type PolaroidCreateRequest = z.input<typeof PolaroidCreateRequest>;

export const ReactionsDto = z.object({
  mine: z.array(ReactionKind),
  /** Only returned to the author: who reacted, per kind. Never totals. */
  list: z.array(z.object({ kind: ReactionKind, handles: z.array(z.string()) })).nullable(),
});
export type ReactionsDto = z.infer<typeof ReactionsDto>;

export const PolaroidDto = z.object({
  id: Uuid,
  author: z.object({ handle: z.string(), displayName: z.string(), avatar: AvatarDto }),
  isMine: z.boolean(),
  imageUrl: z.string().nullable(),
  width: z.number().int(),
  height: z.number().int(),
  caption: z.string(),
  alt: z.string(),
  tags: z.array(z.object({ handle: z.string() })),
  reactions: ReactionsDto,
  hidden: z.boolean(),
  createdAt: IsoDate,
});
export type PolaroidDto = z.infer<typeof PolaroidDto>;
export const PolaroidResponse = z.object({ polaroid: PolaroidDto });

export const WallQuery = z.strictObject({ cursor: Cursor.optional(), author: z.string().max(40).optional() });
export const WallResponse = z.object({ items: z.array(PolaroidDto), nextCursor: z.string().nullable() });
export type WallResponse = z.infer<typeof WallResponse>;

export const ReactionRequest = z.strictObject({ polaroidId: Uuid, kind: ReactionKind, on: z.boolean() });
export const ReactionResponse = z.object({ reactions: ReactionsDto });

export const UntagRequest = z.strictObject({ polaroidId: Uuid });
