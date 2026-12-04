import { ERROR_MESSAGE, ERROR_STATUS, type ErrorCode } from "@sd/contracts";

/** Throw from anywhere in a route; the wrapper turns it into the §13.1.4 error body. */
export class ApiError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly details?: { path: (string | number)[]; issue: string }[],
    public readonly extraHeaders?: Record<string, string>,
  ) {
    super(code);
  }
  get status(): number {
    return ERROR_STATUS[this.code];
  }
}
export const fail = (code: ErrorCode, details?: ApiError["details"]): never => {
  throw new ApiError(code, details);
};
export function errorBody(code: ErrorCode, details?: ApiError["details"]) {
  return { error: { code, message: ERROR_MESSAGE[code], ...(details ? { details } : {}) } };
}
/** Map a Postgres error raised by our triggers/RPCs (`raise exception '<code>'`) to an API error code. */
export function pgErrorCode(e: { message?: string; code?: string } | null | undefined): ErrorCode | null {
  if (!e) return null;
  const m = e.message ?? "";
  const known: ErrorCode[] = [
    "pass_limit", "option_past", "already_confirmed", "summon_expired", "forbidden", "not_bonded",
    "already_claimed", "already_cursed", "room_full", "version_conflict",
  ];
  for (const k of known) if (m.includes(k)) return k;
  if (m.includes("too_many_tags") || m.includes("too_many_options") || m.includes("too_many_invitees") || m.includes("too_few_options"))
    return "invalid_request";
  if (e.code === "23505") return "invalid_request";
  return null;
}
