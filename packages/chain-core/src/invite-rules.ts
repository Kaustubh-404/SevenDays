// Invite rules (§6.3 T1/T2, §6.6, §10.5.1, §10.5.3–4): claim checks, the root limit, the pass window
// and remembered-link limits. Pure functions returning an ErrorCode, or null when allowed.
import type { Effect, ErrorCode, InviteKind, InviteStatus, ReducerResult } from "@sd/contracts";
import {
  DAY_MS,
  MAX_GHOST_LINKS,
  MAX_PASSES,
  UNWANTED_REPORTS_DISABLE,
  err,
  ok,
} from "@sd/contracts";
import type { NodeRecord, PassCount } from "./node";

export type ClaimableInvite = {
  kind: InviteKind;
  status: InviteStatus;
  claims: number;
  maxClaims: number;
  expiresAt: Date;
  /** The player who owns the inviting node; null for team-minted seeds. */
  creatorPlayerId: string | null;
};

export type ClaimCheckInput = {
  invite: ClaimableInvite;
  claimerId: string;
  claimerHasActive: boolean;
  /** Player ids of every node on the inviting node's path (root..parent, inclusive). */
  ancestorPlayerIds: readonly string[];
  now: Date;
};

/**
 * Guards for T1 (claim a tape), in this order:
 * 1. `already_claimed` (409): status `claimed`, or `claims ≥ max_claims`;
 * 2. `invite_expired` (410): status `expired`, or `now ≥ expires_at`;
 * 3. `invite_expired` (410): status `revoked` (a broken parent's link is shown as worn out);
 * 4. `self_claim` (422): the claimer created the invite;
 * 5. `already_cursed` (409): the claimer has an active node (the invite stays open);
 * 6. `illegal_transition` (422): the claimer is in the inviting node's ancestor path. This is the
 *    marker for "refuse the pass edge and offer a fresh root instead" (FR-CURSE-007).
 */
export function checkClaim(input: ClaimCheckInput): ErrorCode | null {
  const { invite, claimerId, now } = input;
  if (invite.status === "claimed" || invite.claims >= invite.maxClaims) return "already_claimed";
  if (invite.status === "expired" || now.getTime() >= invite.expiresAt.getTime()) {
    return "invite_expired";
  }
  if (invite.status === "revoked") return "invite_expired";
  if (invite.creatorPlayerId !== null && invite.creatorPlayerId === claimerId) return "self_claim";
  if (input.claimerHasActive) return "already_cursed";
  if (input.ancestorPlayerIds.includes(claimerId)) return "illegal_transition";
  return null;
}

/** 1 root per player per 24 h (FR-CURSE-008). */
export const ROOT_COOLDOWN_MS = DAY_MS;

/** Guards for T2 (start your own tape): `already_cursed`, then `rate_limited` within 24 h. */
export function checkRoot(input: {
  hasActive: boolean;
  lastRootAt: Date | null;
  now: Date;
}): ErrorCode | null {
  if (input.hasActive) return "already_cursed";
  if (
    input.lastRootAt !== null &&
    input.now.getTime() - input.lastRootAt.getTime() < ROOT_COOLDOWN_MS
  ) {
    return "rate_limited";
  }
  return null;
}

/** When the player may start another root (for `MeResponse.rootAvailableAt`). */
export function rootAvailableAt(lastRootAt: Date | null): Date | null {
  return lastRootAt === null ? null : new Date(lastRootAt.getTime() + ROOT_COOLDOWN_MS);
}

/**
 * The pass window (§6.3, FR-CURSE-010):
 * - pass 1 only in `received`, or in `rewound` with `passes_used = 0`;
 * - passes 2–3 only in `lifted`;
 * - never more than 3 → `pass_limit` (409). Anything else → `illegal_transition` (422).
 */
export function passWindow(node: Pick<NodeRecord, "state" | "passesUsed">): ErrorCode | null {
  if (node.passesUsed >= MAX_PASSES) return "pass_limit";
  if (node.passesUsed === 0) {
    return node.state === "received" || node.state === "rewound" ? null : "illegal_transition";
  }
  return node.state === "lifted" ? null : "illegal_transition";
}

/**
 * Records one pass on the node (`POST /api/curse/pass`): checks the window and increments
 * `passes_used`. Not a state transition; the route also inserts the invite row.
 */
export function recordPass(node: NodeRecord): ReducerResult<NodeRecord, Effect> {
  const code = passWindow(node);
  if (code !== null) return err(code);
  const passesUsed = (node.passesUsed + 1) as PassCount;
  const step = passesUsed === 1 ? "pass_1" : passesUsed === 2 ? "pass_2" : "pass_3";
  return ok({ ...node, passesUsed }, [{ kind: "analytics", type: "pass_created", meta: { step } }]);
}

/**
 * Remembered (ghost) links (FR-GHOST-001, FR-GHOST-008, §13.2 `POST /api/ghost-link`):
 * - only once a ghost is named: `summoned`, `lifted`, or `rewound` with `summoned_at` set
 *   (a rewound tape back at the send step); otherwise `illegal_transition`;
 * - 2 `unwanted_contact` reports disable creation → `ghost_links_disabled` (403);
 * - at most 3 per node → `pass_limit` (409, "3 candle links per tape").
 */
export function canCreateGhostLink(
  node: Pick<NodeRecord, "state" | "summonedAt">,
  linksUsed: number,
  unwantedReports: number,
): ErrorCode | null {
  const named =
    node.state === "summoned" ||
    node.state === "lifted" ||
    (node.state === "rewound" && node.summonedAt !== null);
  if (!named) return "illegal_transition";
  if (unwantedReports >= UNWANTED_REPORTS_DISABLE) return "ghost_links_disabled";
  if (linksUsed >= MAX_GHOST_LINKS) return "pass_limit";
  return null;
}

/**
 * Guards for a ghost tapping Join with `startCurse` (FR-GHOST-005, §13.2 ghost-link/verify):
 * `link_expired` (410), `self_claim` (the sender opened their own link), `already_cursed`, and
 * `illegal_transition` if the joiner is on the sender's path (keeps the forest acyclic).
 */
export function checkGhostJoin(input: {
  linkExpiresAt: Date;
  senderPlayerId: string;
  joinerId: string;
  joinerHasActive: boolean;
  ancestorPlayerIds: readonly string[];
  now: Date;
}): ErrorCode | null {
  if (input.now.getTime() >= input.linkExpiresAt.getTime()) return "link_expired";
  if (input.joinerId === input.senderPlayerId) return "self_claim";
  if (input.joinerHasActive) return "already_cursed";
  if (input.ancestorPlayerIds.includes(input.joinerId)) return "illegal_transition";
  return null;
}
