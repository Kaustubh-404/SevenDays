// Curse, invite, ghost-link, stats and chain contracts (§13.2).
import { z } from "zod";
import { ClientEventId, IsoDate, LinkToken, Uuid } from "./common";
import { GhostReply, GhostResponse, InviteStatus, NodeEdge, NodeState } from "./enums";

export const NodeDto = z.object({
  id: Uuid,
  parentId: Uuid.nullable(),
  state: NodeState,
  edge: NodeEdge,
  depth: z.number().int().min(0),
  cursedAt: IsoDate,
  deadlineAt: IsoDate,
  warmedAt: IsoDate.nullable(),
  summonedAt: IsoDate.nullable(),
  reachedOutAt: IsoDate.nullable(),
  liftedAt: IsoDate.nullable(),
  lapsedAt: IsoDate.nullable(),
  brokenAt: IsoDate.nullable(),
  passesUsed: z.number().int().min(0).max(3),
  rewindsUsed: z.number().int().min(0).max(1),
  ghostReplied: GhostReply,
  /** 0 none, 1 self-reported, 2 verified (§7.1). */
  replyLevel: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  /** L1: any ghost link verified. */
  ghostVerified: z.boolean(),
  ghostLinksUsed: z.number().int().min(0).max(3),
  isDemo: z.boolean(),
});
export type NodeDto = z.infer<typeof NodeDto>;

export const PassDto = z.object({
  inviteId: Uuid,
  passNumber: z.number().int().min(1).max(3),
  status: InviteStatus,
  createdAt: IsoDate,
  expiresAt: IsoDate,
});
export type PassDto = z.infer<typeof PassDto>;

export const GhostLinkDto = z.object({
  id: Uuid,
  response: GhostResponse,
  verified: z.boolean(),
  createdAt: IsoDate,
  expiresAt: IsoDate,
});
export type GhostLinkDto = z.infer<typeof GhostLinkDto>;

/** Common request body fields. */
const AgeOk = z.literal(true, { error: "age_required" });

// POST /api/curse/claim
export const CurseClaimRequest = z.strictObject({
  token: LinkToken,
  ageOk: z.boolean(),
  cityOptIn: z.boolean().default(false),
  clientEventId: ClientEventId,
});
export type CurseClaimRequest = z.infer<typeof CurseClaimRequest>;
export const CurseClaimResponse = z.object({
  node: NodeDto,
  parent: z.object({ depth: z.number().int(), city: z.string().nullable() }),
});
export type CurseClaimResponse = z.infer<typeof CurseClaimResponse>;

// POST /api/curse/root
export const CurseRootRequest = z.strictObject({
  ageOk: z.boolean(),
  cityOptIn: z.boolean().default(false),
  fromUsedInvite: z.boolean().default(false),
  clientEventId: ClientEventId,
});
export type CurseRootRequest = z.infer<typeof CurseRootRequest>;
export const NodeResponse = z.object({ node: NodeDto });
export type NodeResponse = z.infer<typeof NodeResponse>;

// POST /api/curse/demo
export const CurseDemoRequest = z.strictObject({ ageOk: z.boolean(), clientEventId: ClientEventId });
export type CurseDemoRequest = z.infer<typeof CurseDemoRequest>;

// POST /api/curse/pass
export const CursePassRequest = z.strictObject({ nodeId: Uuid, clientEventId: ClientEventId });
export type CursePassRequest = z.infer<typeof CursePassRequest>;
export const CursePassResponse = z.object({
  inviteId: Uuid,
  url: z.url(),
  passNumber: z.number().int().min(1).max(3),
  passesLeft: z.number().int().min(0).max(2),
  expiresAt: IsoDate,
});
export type CursePassResponse = z.infer<typeof CursePassResponse>;

// POST /api/curse/advance
export const ADVANCE_EVENTS = ["warm", "summon", "reached_out", "ghost_replied", "break"] as const;
export const CurseAdvanceRequest = z
  .strictObject({
    nodeId: Uuid,
    event: z.enum(ADVANCE_EVENTS),
    value: z.enum(["yes", "not_yet", "no"]).optional(),
    clientEventId: ClientEventId,
  })
  .refine((b) => (b.event === "ghost_replied") === (b.value !== undefined), {
    message: "value is required only for ghost_replied",
    path: ["value"],
  });
export type CurseAdvanceRequest = z.infer<typeof CurseAdvanceRequest>;

// POST /api/curse/rewind
export const CurseRewindRequest = z.strictObject({ nodeId: Uuid, clientEventId: ClientEventId });
export type CurseRewindRequest = z.infer<typeof CurseRewindRequest>;

// POST /api/ghost-link
export const GhostLinkCreateRequest = z.strictObject({ nodeId: Uuid, clientEventId: ClientEventId });
export type GhostLinkCreateRequest = z.infer<typeof GhostLinkCreateRequest>;
export const GhostLinkCreateResponse = z.object({ url: z.url(), expiresAt: IsoDate, linkId: Uuid });
export type GhostLinkCreateResponse = z.infer<typeof GhostLinkCreateResponse>;

// POST /api/ghost-link/verify
export const GhostLinkVerifyRequest = z.strictObject({
  token: LinkToken,
  response: GhostResponse,
  ageOk: z.boolean().default(false),
  startCurse: z.boolean().default(false),
  clientEventId: ClientEventId,
});
export type GhostLinkVerifyRequest = z.infer<typeof GhostLinkVerifyRequest>;
export const GhostLinkVerifyResponse = z.object({
  ok: z.literal(true),
  response: GhostResponse,
  bondId: Uuid.nullable(),
  bondStatus: z.enum(["active", "pending"]).nullable(),
  node: NodeDto.nullable(),
});
export type GhostLinkVerifyResponse = z.infer<typeof GhostLinkVerifyResponse>;

// POST /api/ghost-link/report — "This was unwanted" (FR-GHOST-007). Public token + silent anonymous auth.
export const GhostLinkReportRequest = z.strictObject({ token: LinkToken });
export type GhostLinkReportRequest = z.infer<typeof GhostLinkReportRequest>;

// GET /api/stats
export const StatsDto = z.object({
  cursed: z.number().int(),
  passed: z.number().int(),
  reachedOut: z.number().int(),
  verified: z.number().int(),
  repliesSelf: z.number().int(),
  repliesVerified: z.number().int(),
  replies: z.number().int(),
  ghostsJoined: z.number().int(),
  lifted: z.number().int(),
  maxDepth: z.number().int(),
  bonds: z.number().int(),
  gamesFinished: z.number().int(),
  cities: z.number().int(),
  updatedAt: IsoDate,
});
export type StatsDto = z.infer<typeof StatsDto>;

/** Compact Spread projection (§7.1). Columnar arrays keep 5,000 nodes under ~150 KB gzip. */
export const SPREAD_STATE_CODES = { received: "r", warmed: "w", summoned: "m", lifted: "l", lapsed: "x", rewound: "rw", broken: "b" } as const;
export const SPREAD_EDGE_CODES = { root: "o", pass: "p", ghost: "g", demo: "d" } as const;
export type SpreadStateCode = (typeof SPREAD_STATE_CODES)[keyof typeof SPREAD_STATE_CODES];
export type SpreadEdgeCode = (typeof SPREAD_EDGE_CODES)[keyof typeof SPREAD_EDGE_CODES];

export const SpreadNode = z.object({
  id: z.string().length(10),
  p: z.string().length(10).nullable(),
  d: z.number().int(),
  s: z.enum(["r", "w", "m", "l", "x", "rw", "b"]),
  e: z.enum(["o", "p", "g", "d"]),
  t: z.number().int(),
  lt: z.number().int().nullable(),
  rp: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  v: z.union([z.literal(0), z.literal(1)]),
  demo: z.union([z.literal(0), z.literal(1)]),
});
export type SpreadNode = z.infer<typeof SpreadNode>;
export const ChainQuery = z.strictObject({
  since: IsoDate.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(5000).default(5000),
});
/** Columnar payload: each key holds one array, index-aligned. */
export const ChainResponse = z.object({
  cols: z.object({
    id: z.array(z.string()),
    p: z.array(z.string().nullable()),
    d: z.array(z.number()),
    s: z.array(z.string()),
    e: z.array(z.string()),
    t: z.array(z.number()),
    lt: z.array(z.number().nullable()),
    rp: z.array(z.number()),
    v: z.array(z.number()),
    demo: z.array(z.number()),
  }),
  nextSince: IsoDate,
  nextCursor: z.string().nullable(),
  serverTime: IsoDate,
});
export type ChainResponse = z.infer<typeof ChainResponse>;

/**
 * GET /api/cities — city bubbles on The Spread (FR-SPREAD-010, stretch, `citymap` flag; spec-decisions #56).
 * An aggregate over players who opted in to a city, kept apart from the tree on purpose: no node ids, no times and no
 * exact counts (a lower-bound band), only cities with at least 3 real players. Empty when the flag is off.
 */
export const CITY_BANDS = [3, 10, 25, 100] as const;
export const CityBand = z.union([z.literal(3), z.literal(10), z.literal(25), z.literal(100)]);
export type CityBand = z.infer<typeof CityBand>;
export const CityBubble = z.object({ city: z.string().min(1).max(60), band: CityBand });
export type CityBubble = z.infer<typeof CityBubble>;
export const CitiesResponse = z.object({ cities: z.array(CityBubble).max(500), asOf: IsoDate });
export type CitiesResponse = z.infer<typeof CitiesResponse>;

/** GET /api/me — resume state (FR-CURSE-022). Addition: docs/spec-decisions.md #5. */
export const MeResponse = z.object({
  player: z.object({ ageOk: z.boolean(), cityOptIn: z.boolean() }).nullable(),
  activeNode: NodeDto.nullable(),
  latestNode: NodeDto.nullable(),
  passes: z.array(PassDto),
  ghostLinks: z.array(GhostLinkDto),
  profile: z
    .object({
      handle: z.string(),
      displayName: z.string(),
      costumeId: z.string(),
      avatarKind: z.enum(["costume", "photo"]),
      avatarUrl: z.string().nullable(),
      epitaph: z.string().nullable(),
      tz: z.string().nullable(),
      saved: z.boolean(),
      handleChangedAt: IsoDate.nullable(),
    })
    .nullable(),
  unread: z.number().int(),
  rootAvailableAt: IsoDate.nullable(),
  ghostLinksDisabled: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponse>;

export const AgeOkLiteral = AgeOk;
