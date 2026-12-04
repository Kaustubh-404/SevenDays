// The Haunt contracts: claim, profiles, search, bonds, whispers, blocks, reports (§13.3).
import { z } from "zod";
import { AvatarDto, CostumeId, MinimalCardDto, ProfileDto } from "./people";
import { PolaroidDto } from "./wall";
import { Cursor, DisplayName, Epitaph, Handle, IanaTz, IsoDate, LinkToken, Uuid } from "./common";
import {
  AvatarKind,
  BondOrigin,
  BondStatus,
  CandleState,
  BondEventKind,
  ReportReason,
  ReportTarget,
  RoomKind,
  WhisperKind,
} from "./enums";

// POST /api/haunt/claim
export const HauntClaimRequest = z.strictObject({
  handle: Handle,
  displayName: DisplayName,
  epitaph: Epitaph.optional(),
  costumeId: CostumeId,
  tz: IanaTz.optional(),
  ageOk: z.boolean(),
});
export type HauntClaimRequest = z.input<typeof HauntClaimRequest>;
export const HauntClaimResponse = z.object({
  profile: ProfileDto,
  pendingBonds: z.number().int(),
  suggestions: z.number().int(),
});
export type HauntClaimResponse = z.infer<typeof HauntClaimResponse>;

// GET /api/haunt/available?handle=  (live availability check on /haunt/claim; addition, see spec-decisions #6)
export const HandleAvailableResponse = z.object({
  available: z.boolean(),
  reason: z.enum(["taken", "invalid", "reserved"]).nullable(),
});

// PATCH /api/profile
export const ProfilePatchRequest = z.strictObject({
  handle: Handle.optional(),
  displayName: DisplayName.optional(),
  epitaph: Epitaph.nullable().optional(),
  avatarKind: AvatarKind.optional(),
  costumeId: CostumeId.optional(),
  avatarPath: z.string().max(200).nullable().optional(),
  tz: IanaTz.optional(),
  showCity: z.boolean().optional(),
});
export type ProfilePatchRequest = z.input<typeof ProfilePatchRequest>;
export const ProfileResponse = z.object({ profile: ProfileDto });

// DELETE /api/profile
export const ProfileDeleteRequest = z.strictObject({ confirm: z.literal("DELETE") });

export const BondSummaryDto = z.object({
  id: Uuid,
  flame: z.number(),
  candle: CandleState,
  lastEventAt: IsoDate,
  lastEventKind: BondEventKind.nullable(),
  formedAt: IsoDate.nullable(),
});

// GET /api/profile/[handle]
export const ProfileViewResponse = z.union([
  z.object({
    kind: z.literal("bonded"),
    profile: ProfileDto,
    bond: BondSummaryDto,
    mutualBonds: z.array(z.object({ handle: z.string(), costumeId: CostumeId })).max(5),
    polaroids: z.array(PolaroidDto),
    record: z.array(
      z.object({ kind: RoomKind, wins: z.number().int(), losses: z.number().int(), draws: z.number().int() }),
    ),
  }),
  z.object({ kind: z.literal("self"), profile: ProfileDto, polaroids: z.array(PolaroidDto) }),
  z.object({
    kind: z.literal("minimal"),
    profile: MinimalCardDto,
    bond: z.null(),
    canRequest: z.boolean(),
    pending: z.enum(["outgoing", "incoming"]).nullable(),
  }),
  z.object({ kind: z.literal("redirect"), redirect: z.string() }),
]);
export type ProfileViewResponse = z.infer<typeof ProfileViewResponse>;

// GET /api/search?handle=
export const SearchQuery = z.strictObject({ handle: z.string().max(40) });
export const SearchResponse = z.object({
  result: MinimalCardDto.extend({ bondStatus: z.enum(["none", "pending", "active"]) }),
});
export type SearchResponse = z.infer<typeof SearchResponse>;

// POST /api/bonds/request
export const BondRequestRequest = z.strictObject({
  handle: Handle,
  origin: z.enum(["handle_request", "chain_pass"]).default("handle_request"),
});
export type BondRequestRequest = z.input<typeof BondRequestRequest>;
export const BondDto = z.object({ id: Uuid, status: BondStatus, origin: BondOrigin });
export const BondResponse = z.object({ bond: BondDto });

// POST /api/bonds/respond
export const BondRespondRequest = z.strictObject({ bondId: Uuid, accept: z.boolean() });
// POST /api/bonds/end
export const BondEndRequest = z.strictObject({ bondId: Uuid });
// POST /api/bonds/invite
export const BondInviteRequest = z.strictObject({ clientRef: Uuid });
export const BondInviteResponse = z.object({ url: z.url(), expiresAt: IsoDate });
// POST /api/bonds/invite/claim
export const BondInviteClaimRequest = z.strictObject({ token: LinkToken });

// GET /api/bonds
export const BondListItem = z.object({
  id: Uuid,
  status: BondStatus,
  origin: BondOrigin,
  other: z.object({ handle: z.string(), displayName: z.string(), avatar: AvatarDto }),
  flame: z.number(),
  candle: CandleState,
  lastEventAt: IsoDate,
  lastEventKind: BondEventKind.nullable(),
  requestedByMe: z.boolean(),
  formedAt: IsoDate.nullable(),
});
export type BondListItem = z.infer<typeof BondListItem>;
export const BondSuggestion = z.object({
  handle: z.string(),
  displayName: z.string(),
  costumeId: CostumeId,
  origin: z.literal("chain_pass"),
  passedAt: IsoDate,
  direction: z.enum(["they_passed_to_you", "you_passed_to_them"]),
});
export type BondSuggestion = z.infer<typeof BondSuggestion>;
export const BondListResponse = z.object({
  bonds: z.array(BondListItem),
  suggestions: z.array(BondSuggestion),
  serverTime: IsoDate,
});
export type BondListResponse = z.infer<typeof BondListResponse>;

// POST /api/bonds/[id]/relight
export const RelightResponse = z.object({
  flame: z.number(),
  candle: CandleState,
  capped: z.boolean(),
  delta: z.number().int(),
  shareText: z.string(),
});
export type RelightResponse = z.infer<typeof RelightResponse>;

// Whispers
export const WhisperRefKind = z.enum(["room", "bond", "polaroid", "summon", "node"]);
/** Whitelisted whisper payload keys (§12.3 + docs/spec-decisions.md #7). Never free text. */
export const WhisperPayload = z.strictObject({
  game_kind: RoomKind.optional(),
  rise: z.number().int().min(1).max(3).optional(),
  flame: z.number().int().min(0).max(100).optional(),
  round: z.number().int().optional(),
  cancelled: z.boolean().optional(),
  lapsed: z.boolean().optional(),
  day: z.union([z.literal(1), z.literal(3), z.literal(6)]).optional(),
  count: z.number().int().min(1).optional(),
  response: z.enum(["heart", "joined"]).optional(),
});
export type WhisperPayload = z.infer<typeof WhisperPayload>;
export const WhisperItem = z.object({
  id: Uuid,
  kind: WhisperKind,
  actor: z.object({ handle: z.string(), displayName: z.string(), costumeId: CostumeId }).nullable(),
  ref: z.object({ kind: WhisperRefKind, id: Uuid }).nullable(),
  payload: WhisperPayload,
  createdAt: IsoDate,
  read: z.boolean(),
});
export type WhisperItem = z.infer<typeof WhisperItem>;
export const WhisperListQuery = z.strictObject({ cursor: Cursor.optional() });
export const WhisperListResponse = z.object({
  items: z.array(WhisperItem),
  unread: z.number().int(),
  nextCursor: z.string().nullable(),
});
export type WhisperListResponse = z.infer<typeof WhisperListResponse>;
export const WhisperReadRequest = z.union([
  z.strictObject({ ids: z.array(Uuid).min(1).max(100) }),
  z.strictObject({ all: z.literal(true) }),
]);
export const WhisperReadResponse = z.object({ unread: z.number().int() });

// POST /api/blocks
export const BlockRequest = z.strictObject({
  handle: Handle,
  action: z.enum(["block", "unblock"]).default("block"),
});
export type BlockRequest = z.input<typeof BlockRequest>;
// GET /api/blocks (Settings → Blocked)
export const BlockListResponse = z.object({ items: z.array(z.object({ handle: z.string(), blockedAt: IsoDate })) });

// POST /api/reports
export const ReportRequest = z
  .strictObject({
    targetType: ReportTarget,
    /** Polaroid, room, summon or (own-context) node id. */
    targetId: Uuid.optional(),
    /** Profiles are reported by handle: player ids never leave the server. */
    handle: z.string().max(40).optional(),
    reason: ReportReason,
    note: z.string().max(280).optional(),
  })
  .refine((r) => (r.targetType === "profile" ? Boolean(r.handle) : Boolean(r.targetId)), {
    message: "profile reports need a handle; other reports need a targetId",
  });
export type ReportRequest = z.input<typeof ReportRequest>;

export const OkResponse = z.object({ ok: z.literal(true) });
