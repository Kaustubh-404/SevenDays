// Bonds: the pure bond reducer (§8.4, FR-BOND-001…014, P-BOND-a…d).
//
// One row per unordered pair, keyed `player_lo < player_hi` (P-BOND-a). The reducer takes the
// existing row (or null) and returns the next row plus effect descriptions; the route performs
// the effects after the write (§10.4). No clock reads, no randomness.
import {
  BOND_REQUEST_TTL_MS,
  MAX_ACTIVE_BONDS,
  MAX_OUTGOING_PENDING,
  REREQUEST_AFTER_DECLINE_MS,
  err,
  ok,
} from "@sd/contracts";
import type {
  BondOrigin,
  BondStatus,
  CandleState,
  Effect,
  ErrorCode,
  ReducerResult,
} from "@sd/contracts";
import { FLAME_MAX, flameNow } from "./candle";

export type EndedReason = "ended" | "blocked" | "declined" | "expired";

/** The `bonds` row (§12.3), with Dates instead of timestamptz. */
export interface Bond {
  id: string;
  playerLo: string;
  playerHi: string;
  requestedBy: string;
  status: BondStatus;
  origin: BondOrigin;
  autoAccept: boolean;
  storedFlame: number;
  lastEventAt: Date;
  lastBandNotified: CandleState | null;
  formedAt: Date | null;
  endedAt: Date | null;
  endedBy: string | null;
  endedReason: EndedReason | null;
  createdAt: Date;
}

export type BondEvent =
  | { type: "request"; from: string; to: string; origin: Extract<BondOrigin, "handle_request" | "chain_pass"> }
  | { type: "respond"; by: string; accept: boolean }
  | { type: "end"; by: string }
  | { type: "block"; by: string; other: string }
  | { type: "activate_auto_accept"; claimant: string }
  | { type: "ghost_link_join"; sender: string; ghost: string; senderHasHaunt: boolean }
  | { type: "invite_claim"; creator: string; claimer: string }
  | { type: "expire" };

export interface BondCtx {
  now: Date;
  /** The id to give a row this event creates (injected: reducers never generate ids). */
  bondId: string;
  /** True when either player blocks the other (§8.4: no bond while a block stands). */
  blockedEitherWay?: boolean;
}

export type BondResult = ReducerResult<Bond | null, Effect>;

/**
 * Lowercase canonical UUID text order equals the byte order of the 16-byte value, so the
 * TypeScript `lo < hi` and the Postgres `player_lo < player_hi` check agree.
 *
 * Why: a canonical UUID is 36 characters, `8-4-4-4-12` hex with hyphens at the same four
 * positions in every uuid. Comparison is therefore positional: at the first differing index
 * both strings hold a hex digit (hyphens can never line up against a digit), and ASCII order
 * over `0`–`9` then `a`–`f` is the same as numeric nibble order. Postgres compares `uuid` by
 * its bytes, i.e. nibble by nibble, so the two orders coincide. (Uppercase input would break
 * this — `'A' < 'a'` — which is why handles and ids are stored lowercase.)
 */
export function pairKey(a: string, b: string): { lo: string; hi: string } {
  return a < b ? { lo: a, hi: b } : { lo: b, hi: a };
}

export function bondMembers(bond: Bond): readonly [string, string] {
  return [bond.playerLo, bond.playerHi];
}

export function isMember(bond: Bond, player: string): boolean {
  return bond.playerLo === player || bond.playerHi === player;
}

export function otherMember(bond: Bond, player: string): string {
  return bond.playerLo === player ? bond.playerHi : bond.playerLo;
}

/** Origins whose consent model already counts as both sides (§8.4 origins table, P-BOND-b). */
export const BOTH_SIDES_CONSENT_ORIGINS: readonly BondOrigin[] = ["ghost_link", "haunt_invite"];

/** FR-BOND-009: 150 active bonds, 50 outstanding outgoing requests. */
export interface BondCounts {
  activeBonds: number;
  outgoingPending: number;
}

/** Returns `'bond_limit'` when a new request/bond would exceed a limit (FR-BOND-009, P-BOND-d). */
export function checkLimits(counts: BondCounts): Extract<ErrorCode, "bond_limit"> | null {
  if (counts.activeBonds >= MAX_ACTIVE_BONDS) return "bond_limit";
  if (counts.outgoingPending >= MAX_OUTGOING_PENDING) return "bond_limit";
  return null;
}

function freshRow(
  ctx: BondCtx,
  lo: string,
  hi: string,
  requestedBy: string,
  origin: BondOrigin,
): Bond {
  return {
    id: ctx.bondId,
    playerLo: lo,
    playerHi: hi,
    requestedBy,
    status: "pending",
    origin,
    autoAccept: false,
    storedFlame: FLAME_MAX,
    lastEventAt: ctx.now,
    lastBandNotified: null,
    formedAt: null,
    endedAt: null,
    endedBy: null,
    endedReason: null,
    createdAt: ctx.now,
  };
}

/** Formation (§8.6): flame 100, `lastEventAt = formedAt`, plus the `formed` bond event. */
function activate(bond: Bond, now: Date): { bond: Bond; effects: Effect[] } {
  const next: Bond = {
    ...bond,
    status: "active",
    autoAccept: false,
    storedFlame: FLAME_MAX,
    lastEventAt: now,
    lastBandNotified: "lit",
    formedAt: now,
    endedAt: null,
    endedBy: null,
    endedReason: null,
  };
  const effects: Effect[] = [
    { kind: "whisper", to: next.playerLo, whisperKind: "bond_formed", refId: next.id },
    { kind: "whisper", to: next.playerHi, whisperKind: "bond_formed", refId: next.id },
    {
      kind: "bond_event",
      bondId: next.id,
      eventKind: "formed",
      sourceId: next.id,
      actorId: next.requestedBy,
    },
  ];
  return { bond: next, effects };
}

function endRow(bond: Bond, by: string | null, reason: EndedReason, now: Date): Bond {
  return { ...bond, status: "ended", endedAt: now, endedBy: by, endedReason: reason };
}

/**
 * True while a declined request may not be re-made: re-requesting after a decline is allowed
 * after 7 days, and is silently rate-limited before then (§8.4).
 */
export function inDeclineCooldown(bond: Bond, now: Date): boolean {
  if (bond.status !== "ended" || bond.endedReason !== "declined" || bond.endedAt === null) {
    return false;
  }
  return now.getTime() - bond.endedAt.getTime() < REREQUEST_AFTER_DECLINE_MS;
}

/** True when a pending request has aged out (30 days, FR-BOND-002/§8.4). */
export function isRequestExpired(bond: Bond, now: Date): boolean {
  return bond.status === "pending" && now.getTime() - bond.createdAt.getTime() >= BOND_REQUEST_TTL_MS;
}

/**
 * The bond reducer.
 *
 * Invariants it keeps:
 *  - no bond with yourself (`self_claim`);
 *  - no `active` or `pending` bond while either side blocks the other (P-BOND-c);
 *  - exactly one row per unordered pair — every event either updates the given row or creates
 *    the single row for the pair (P-BOND-a);
 *  - `active` only after both sides consented: an explicit accept, an `auto_accept` activation,
 *    or an origin in `BOTH_SIDES_CONSENT_ORIGINS` (P-BOND-b);
 *  - declines end the row silently with `endedReason = 'declined'`; a re-request inside 7 days
 *    is a silent no-op (ok, state unchanged, no effects) so the requester learns nothing.
 */
export function bondReducer(bond: Bond | null, event: BondEvent, ctx: BondCtx): BondResult {
  switch (event.type) {
    case "request": {
      if (event.from === event.to) return err("self_claim");
      if (ctx.blockedEitherWay === true) return err("blocked");
      const { lo, hi } = pairKey(event.from, event.to);
      if (bond !== null) {
        if (bond.status === "pending") {
          return isRequestExpired(bond, ctx.now)
            ? requestFrom(endRow(bond, null, "expired", ctx.now), event, ctx, lo, hi)
            : err("bond_exists");
        }
        if (bond.status === "active") return err("bond_exists");
        // ended: a decline inside the 7-day window is refused silently.
        if (inDeclineCooldown(bond, ctx.now)) return ok(bond, []);
        return requestFrom(bond, event, ctx, lo, hi);
      }
      return requestFrom(null, event, ctx, lo, hi);
    }

    case "respond": {
      if (bond === null) return err("not_found");
      if (!isMember(bond, event.by)) return err("forbidden");
      if (bond.status === "active") return err("bond_exists");
      if (bond.status !== "pending") return err("illegal_transition");
      if (isRequestExpired(bond, ctx.now)) return err("illegal_transition");
      // Only the addressee may answer; the requester can only `end` (cancel) their request.
      if (bond.requestedBy === event.by) return err("forbidden");
      if (ctx.blockedEitherWay === true) return err("blocked");
      if (!event.accept) {
        // FR-BOND-004: deleted silently, nobody is notified.
        return ok(endRow(bond, event.by, "declined", ctx.now), []);
      }
      const { bond: next, effects } = activate(bond, ctx.now);
      return ok(next, effects);
    }

    case "end": {
      if (bond === null) return err("not_found");
      if (!isMember(bond, event.by)) return err("forbidden");
      if (bond.status === "ended") return err("illegal_transition");
      // FR-BOND-010: visibility ends immediately and nobody is notified.
      return ok(endRow(bond, event.by, "ended", ctx.now), []);
    }

    case "block": {
      if (event.by === event.other) return err("self_claim");
      // §8.10 / P-BOND-c: ends any bond and deletes pending requests both ways. With no row
      // there is nothing to change; the block itself lives in `blocks`.
      if (bond === null) return ok(null, []);
      if (!isMember(bond, event.by) || !isMember(bond, event.other)) return err("forbidden");
      if (bond.status === "ended") {
        return ok({ ...bond, endedReason: "blocked", endedBy: event.by }, []);
      }
      return ok(endRow(bond, event.by, "blocked", ctx.now), []);
    }

    case "activate_auto_accept": {
      // FR-BOND-007 / `trg_bonds_activate_auto_accept`: the sender claimed a Haunt.
      if (bond === null) return err("not_found");
      if (bond.status === "active") return ok(bond, []);
      if (bond.status !== "pending" || !bond.autoAccept) return err("illegal_transition");
      if (!isMember(bond, event.claimant)) return err("forbidden");
      if (bond.requestedBy === event.claimant) return err("forbidden");
      if (ctx.blockedEitherWay === true) return err("blocked");
      const { bond: next, effects } = activate(bond, ctx.now);
      return ok(next, effects);
    }

    case "ghost_link_join": {
      // FR-BOND-006/007: the sender consented by creating the remembered link.
      if (event.sender === event.ghost) return err("self_claim");
      if (ctx.blockedEitherWay === true) return err("blocked");
      const { lo, hi } = pairKey(event.sender, event.ghost);
      if (bond !== null) {
        if (bond.status === "active") return ok(bond, []);
        if (bond.status === "ended" && inDeclineCooldown(bond, ctx.now)) return ok(bond, []);
        // The ghost is the acting side, so the row is re-keyed to them: `auto_accept` then
        // belongs to the sender, who is the one that still has to claim a Haunt. Leaving an
        // older `requested_by` in place would let the ghost activate the bond alone (P-BOND-b).
        const base: Bond = {
          ...bond,
          requestedBy: event.ghost,
          origin: "ghost_link",
          status: "pending",
          autoAccept: false,
          createdAt: ctx.now,
          endedAt: null,
          endedBy: null,
          endedReason: null,
        };
        if (!event.senderHasHaunt) return ok({ ...base, autoAccept: true }, []);
        const { bond: next, effects } = activate(base, ctx.now);
        return ok(next, effects);
      }
      const row = freshRow(ctx, lo, hi, event.ghost, "ghost_link");
      if (!event.senderHasHaunt) {
        // No profile to whisper to yet; it activates when the sender claims a Haunt.
        return ok({ ...row, autoAccept: true }, []);
      }
      const { bond: next, effects } = activate(row, ctx.now);
      return ok(next, effects);
    }

    case "invite_claim": {
      // FR-BOND-008: the creator consented by making the single-use link.
      if (event.creator === event.claimer) return err("self_claim");
      if (ctx.blockedEitherWay === true) return err("blocked");
      const { lo, hi } = pairKey(event.creator, event.claimer);
      if (bond !== null) {
        if (bond.status === "active") return ok(bond, []);
        if (bond.status === "ended" && inDeclineCooldown(bond, ctx.now)) return ok(bond, []);
        const base: Bond = {
          ...bond,
          requestedBy: event.creator,
          origin: "haunt_invite",
          status: "pending",
          autoAccept: false,
          createdAt: ctx.now,
          endedAt: null,
          endedBy: null,
          endedReason: null,
        };
        const { bond: next, effects } = activate(base, ctx.now);
        return ok(next, effects);
      }
      const row = freshRow(ctx, lo, hi, event.creator, "haunt_invite");
      const { bond: next, effects } = activate(row, ctx.now);
      return ok(next, effects);
    }

    case "expire": {
      if (bond === null) return err("not_found");
      if (bond.status !== "pending") return err("illegal_transition");
      if (!isRequestExpired(bond, ctx.now)) return err("illegal_transition");
      return ok(endRow(bond, null, "expired", ctx.now), []);
    }
  }
}

function requestFrom(
  previous: Bond | null,
  event: Extract<BondEvent, { type: "request" }>,
  ctx: BondCtx,
  lo: string,
  hi: string,
): BondResult {
  const base = previous === null ? freshRow(ctx, lo, hi, event.from, event.origin) : previous;
  const row: Bond = {
    ...base,
    playerLo: lo,
    playerHi: hi,
    requestedBy: event.from,
    origin: event.origin,
    status: "pending",
    autoAccept: false,
    storedFlame: FLAME_MAX,
    lastEventAt: ctx.now,
    lastBandNotified: null,
    formedAt: null,
    endedAt: null,
    endedBy: null,
    endedReason: null,
    createdAt: ctx.now,
  };
  // FR-BOND-002: a bond_request whisper for the addressee only.
  const effects: Effect[] = [
    { kind: "whisper", to: event.to, whisperKind: "bond_request", refId: row.id },
  ];
  return ok(row, effects);
}

/** One row of `GET /api/bonds` as far as sorting cares (FR-BOND-014). */
export interface SortableBond {
  id: string;
  status: BondStatus;
  /** A pending request addressed to the viewer (not one the viewer sent). */
  pendingToMe: boolean;
  storedFlame: number;
  lastEventAt: Date;
}

/**
 * List order: pending requests addressed to me first (newest first), then bonds by flame
 * ascending — the candles that need attention first (FR-BOND-014) — then by last activity
 * (newest first), then by id so the order is total and stable.
 */
export function sortBondsForList<T extends SortableBond>(items: readonly T[], now: Date): T[] {
  const flame = (b: SortableBond): number => flameNow(b.storedFlame, b.lastEventAt, now);
  return [...items].sort((a, b) => {
    if (a.pendingToMe !== b.pendingToMe) return a.pendingToMe ? -1 : 1;
    if (!a.pendingToMe) {
      const fa = flame(a);
      const fb = flame(b);
      if (fa !== fb) return fa - fb;
    }
    const ta = a.lastEventAt.getTime();
    const tb = b.lastEventAt.getTime();
    if (ta !== tb) return tb - ta;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
