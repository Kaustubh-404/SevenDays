// Error codes and HTTP statuses (§13.1.4). Reducers return these codes unchanged; routes map them to HTTP.
import { z } from "zod";

export const ERROR_STATUS = {
  invalid_handle_input: 400,
  not_your_turn: 400,
  round_not_sealed: 400,
  not_confirmable: 400,
  unauthenticated: 401,
  forbidden: 403,
  handle_required: 403,
  not_bonded: 403,
  blocked: 403,
  age_required: 403,
  not_room_member: 403,
  ghost_links_disabled: 403,
  not_found: 404,
  already_claimed: 409,
  already_cursed: 409,
  room_full: 409,
  version_conflict: 409,
  handle_taken: 409,
  bond_exists: 409,
  already_confirmed: 409,
  pass_limit: 409,
  bond_limit: 409,
  invite_expired: 410,
  room_expired: 410,
  summon_expired: 410,
  link_expired: 410,
  payload_too_large: 413,
  unsupported_media_type: 415,
  invalid_request: 422,
  illegal_transition: 422,
  self_claim: 422,
  own_room: 422,
  illegal_move: 422,
  column_full: 422,
  option_past: 422,
  pii_detected: 422,
  caption_has_url: 422,
  handle_invalid: 422,
  handle_change_too_soon: 422,
  rate_limited: 429,
  internal: 500,
  ai_unavailable: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;
export const ERROR_CODES = Object.keys(ERROR_STATUS) as ErrorCode[];
export const ErrorCodeSchema = z.enum(ERROR_CODES as [ErrorCode, ...ErrorCode[]]);

/** Human, safe-to-show default messages. Copy IDs (§17.12) are used by the UI where they exist. */
export const ERROR_MESSAGE: Record<ErrorCode, string> = {
  invalid_handle_input: "That doesn't look like a handle.",
  not_your_turn: "It's not your turn yet.",
  round_not_sealed: "Both envelopes need sealing first.",
  not_confirmable: "That plan can't be confirmed.",
  unauthenticated: "Please start again.",
  forbidden: "That isn't yours to change.",
  handle_required: "Claim a Haunt first.",
  not_bonded: "You can only do that with your bonds.",
  blocked: "That isn't possible.",
  age_required: "Please confirm you're 18 or older.",
  not_room_member: "You're not in this game.",
  ghost_links_disabled: "Candle links are paused for this tape.",
  not_found: "No one by that name haunts here.",
  already_claimed: "This tape already found its person. Start your own.",
  already_cursed: "You already have a tape running. Finish that one first.",
  room_full: "This game already has two players.",
  version_conflict: "The game moved on. Refreshing.",
  handle_taken: "That name is haunted already.",
  bond_exists: "You're already bonded (or a request is pending).",
  already_confirmed: "This plan is already confirmed.",
  pass_limit: "3 copies per tape.",
  bond_limit: "That's the limit for now.",
  invite_expired: "This tape wore out. Start a fresh one.",
  room_expired: "This tape wore out after 7 days.",
  summon_expired: "This plan went back to its grave.",
  link_expired: "This light has gone out, but they still remembered you.",
  payload_too_large: "That's too big to develop.",
  unsupported_media_type: "That photo type won't develop. Try a JPG or PNG.",
  invalid_request: "Something in that request wasn't right.",
  illegal_transition: "That step isn't available right now.",
  self_claim: "You can't curse yourself. Pass it to a friend.",
  own_room: "Send this link to your friend.",
  illegal_move: "That move isn't allowed.",
  column_full: "That column is full.",
  option_past: "That time has already passed.",
  pii_detected: "That looks like a number, email or link. We stripped it to protect you.",
  caption_has_url: "Captions can't contain links.",
  handle_invalid: "That handle can't be used.",
  handle_change_too_soon: "You can change your handle once every 30 days.",
  rate_limited: "Too much static. Try again in a bit.",
  internal: "The tape jammed. Try again.",
  ai_unavailable: "The drafting helper is resting. Here are some starters.",
};

export const ErrorBody = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    details: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), issue: z.string() })).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBody>;

/** Reducer result contract (§10.4). */
export type ReducerOk<S, E = never> = { ok: true; state: S; effects: E[] };
export type ReducerErr = { ok: false; code: ErrorCode };
export type ReducerResult<S, E = never> = ReducerOk<S, E> | ReducerErr;
export const ok = <S, E = never>(state: S, effects: E[] = []): ReducerOk<S, E> => ({ ok: true, state, effects });
export const err = (code: ErrorCode): ReducerErr => ({ ok: false, code });
