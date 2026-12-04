// Arcade room contracts (§9.1, §13.4).
import { z } from "zod";
import { IsoDate, LinkToken, Uuid } from "./common";
import { RoomKind, RoomMode, RoomStatus } from "./enums";
import { CostumeId } from "./people";

/** AES-GCM ciphertext envelope for catch-up games (§9.1). ct ≤ 4 KB base64url. */
export const CipherEnvelope = z.strictObject({
  v: z.literal(1),
  iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
  ct: z.string().regex(/^[A-Za-z0-9_-]+$/).max(4096),
});
export type CipherEnvelope = z.infer<typeof CipherEnvelope>;

export const RoomCreateRequest = z.strictObject({
  kind: RoomKind,
  bondId: Uuid.nullable().default(null),
  deck: z.enum(["india", "us", "mixed"]).default("mixed"),
  rematchOf: Uuid.optional(),
  clientRef: Uuid,
});
export type RoomCreateRequest = z.input<typeof RoomCreateRequest>;
export const RoomCreateResponse = z.object({
  roomId: Uuid,
  token: LinkToken,
  url: z.url(),
  status: RoomStatus,
});
export type RoomCreateResponse = z.infer<typeof RoomCreateResponse>;

export const RoomJoinRequest = z.union([
  z.strictObject({ token: LinkToken }),
  z.strictObject({ roomId: Uuid }),
]);
export const RoomJoinResponse = z.object({
  roomId: Uuid,
  seat: z.union([z.literal(0), z.literal(1)]),
  status: RoomStatus,
  version: z.number().int(),
});
export type RoomJoinResponse = z.infer<typeof RoomJoinResponse>;

/** Moves. E2E games send sealed envelopes; quick games send plaintext moves. ≤ 8 KB per move. */
export const SealMove = z.strictObject({
  type: z.literal("seal"),
  /** Sub-phase being sealed: write/guess (SWLS), answer/mark/deeper (RW). */
  phase: z.enum(["write", "guess", "answer", "mark", "deeper"]),
  round: z.number().int().min(1).max(50),
  env: CipherEnvelope,
});
export const NextRoundMove = z.strictObject({ type: z.literal("next_round") });
export const FinishMove = z.strictObject({ type: z.literal("finish") });
export const ResultMove = z.strictObject({
  type: z.literal("result"),
  /** Scores only, never statements (§10.5.5 step 7). */
  summary: z.strictObject({ scores: z.tuple([z.number().int().min(0).max(999), z.number().int().min(0).max(999)]) }),
});
export const DropMove = z.strictObject({ type: z.literal("drop"), column: z.number().int().min(0).max(6) });
export const ChooseMove = z.strictObject({
  type: z.literal("choose"),
  round: z.number().int().min(1).max(5),
  choice: z.enum(["treat", "trick"]),
});
export const ForfeitClaimMove = z.strictObject({ type: z.literal("claim_forfeit") });
export const Move = z.discriminatedUnion("type", [
  SealMove,
  NextRoundMove,
  FinishMove,
  ResultMove,
  DropMove,
  ChooseMove,
  ForfeitClaimMove,
]);
export type Move = z.infer<typeof Move>;
export const RoomMoveRequest = z.strictObject({ version: z.number().int().min(0), move: Move });
export type RoomMoveRequest = z.infer<typeof RoomMoveRequest>;

export const SeatDto = z.object({
  seat: z.union([z.literal(0), z.literal(1)]),
  handle: z.string().nullable(),
  displayName: z.string().nullable(),
  costumeId: CostumeId.nullable(),
  isYou: z.boolean(),
  joined: z.boolean(),
});
/** The viewer projection (FR-ENGINE-006). `theirs` is null until the current round is revealed. */
export const RoomProjection = z.object({
  roomId: Uuid,
  kind: RoomKind,
  mode: RoomMode,
  status: RoomStatus,
  version: z.number().int(),
  e2e: z.boolean(),
  seats: z.array(SeatDto),
  yourSeat: z.union([z.literal(0), z.literal(1)]),
  phase: z.string(),
  round: z.number().int(),
  turnSeat: z.union([z.literal(0), z.literal(1)]).nullable(),
  public: z.record(z.string(), z.unknown()),
  yours: z.record(z.string(), z.unknown()),
  theirs: z.record(z.string(), z.unknown()).nullable(),
  bondId: Uuid.nullable(),
  bonded: z.boolean(),
  expiresAt: IsoDate,
  updatedAt: IsoDate,
  lastMoveAt: IsoDate.nullable(),
  canClaimForfeit: z.boolean(),
  canNudge: z.boolean(),
  winnerSeat: z.union([z.literal(0), z.literal(1)]).nullable(),
});
export type RoomProjection = z.infer<typeof RoomProjection>;

export const RoomListItem = z.object({
  roomId: Uuid,
  kind: RoomKind,
  status: RoomStatus,
  opponent: z.object({ handle: z.string(), costumeId: CostumeId }).nullable(),
  yourMove: z.boolean(),
  expiresAt: IsoDate,
  updatedAt: IsoDate,
  e2e: z.boolean(),
});
export type RoomListItem = z.infer<typeof RoomListItem>;
export const RoomListResponse = z.object({ items: z.array(RoomListItem) });
export type RoomListResponse = z.infer<typeof RoomListResponse>;

/** Limits (FR-ENGINE-007, §13.4). */
export const MOVE_MAX_BYTES = 8 * 1024;
export const ROOM_TTL_MS = 7 * 24 * 3600 * 1000;
export const FORFEIT_AFTER_MS = 72 * 3600 * 1000;
export const NUDGE_EVERY_MS = 24 * 3600 * 1000;
