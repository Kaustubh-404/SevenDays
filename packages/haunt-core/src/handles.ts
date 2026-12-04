// Handles: claim validation, the change window and the hold window
// (§8.2, FR-PROF-002, FR-PROF-003, FR-PROF-009).
import {
  HANDLE_CHANGE_EVERY_MS,
  HANDLE_HOLD_MS,
  isHandleShapeValid,
  isReservedHandle,
  normaliseHandleInput,
} from "@sd/contracts";
import type { ErrorCode } from "@sd/contracts";
import { checkTextAllowed } from "./profanity";

export type HandleRejection = "invalid" | "reserved" | "profane";

export type HandleCheck = { ok: true; handle: string } | { ok: false; reason: HandleRejection };

/**
 * Validates a handle for `POST /api/haunt/claim` and for a change.
 * Input is normalised first (trim, strip a leading `@`, lowercase), then checked against the
 * §8.2 pattern, the reserved list and the profanity filter. Uniqueness is the database's job.
 */
export function validateHandleForClaim(input: string): HandleCheck {
  const handle = normaliseHandleInput(input);
  if (!isHandleShapeValid(handle)) return { ok: false, reason: "invalid" };
  if (isReservedHandle(handle)) return { ok: false, reason: "reserved" };
  if (!checkTextAllowed(handle)) return { ok: false, reason: "profane" };
  return { ok: true, handle };
}

/**
 * Every rejection answers with the same code, so a refusal never says which list was hit
 * (§0.2 rule 1: the more conservative behaviour).
 */
export const HANDLE_REJECTION_CODE: Readonly<Record<HandleRejection, ErrorCode>> = {
  invalid: "handle_invalid",
  reserved: "handle_invalid",
  profane: "handle_invalid",
};

/** What `GET /api/haunt/available` may reveal (contracts `HandleAvailableResponse.reason`). */
export function availabilityReason(reason: HandleRejection): "invalid" | "reserved" {
  return reason === "reserved" ? "reserved" : "invalid";
}

/**
 * At most one handle change per 30 days (FR-PROF-003).
 * `changedAt` is null for a handle that has never been changed.
 */
export function canChangeHandle(changedAt: Date | null, now: Date): boolean {
  if (changedAt === null) return true;
  return now.getTime() - changedAt.getTime() >= HANDLE_CHANGE_EVERY_MS;
}

/**
 * True while a player's previous handle is still held for them: nobody else may claim it and
 * `/u/old` redirects for 30 days, then 404s (§8.2, FR-PROF-003).
 */
export function isHandleHeld(
  previousHandle: string | null,
  changedAt: Date | null,
  now: Date,
): boolean {
  if (previousHandle === null || previousHandle === "" || changedAt === null) return false;
  return now.getTime() - changedAt.getTime() < HANDLE_HOLD_MS;
}

