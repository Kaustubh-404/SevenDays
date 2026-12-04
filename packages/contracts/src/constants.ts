// Shared timing and limit constants. Times are durations in milliseconds.
export const DAY_MS = 24 * 3600 * 1000;
export const HOUR_MS = 3600 * 1000;
export const CURSE_DAYS = 7;
export const CURSE_MS = CURSE_DAYS * DAY_MS;
export const PASS_INVITE_TTL_MS = 7 * DAY_MS;
export const GHOST_LINK_TTL_MS = 30 * DAY_MS;
export const BOND_INVITE_TTL_MS = 7 * DAY_MS;
export const BOND_REQUEST_TTL_MS = 30 * DAY_MS;
export const REREQUEST_AFTER_DECLINE_MS = 7 * DAY_MS;
export const GHOST_REPLY_WINDOW_MS = 30 * DAY_MS;
export const MAX_PASSES = 3;
export const MAX_GHOST_LINKS = 3;
export const MAX_ACTIVE_BONDS = 150;
export const MAX_OUTGOING_PENDING = 50;
export const HANDLE_CHANGE_EVERY_MS = 30 * DAY_MS;
export const HANDLE_HOLD_MS = 30 * DAY_MS;
export const WHISPER_TTL_MS = 30 * DAY_MS;
export const UNWANTED_REPORTS_DISABLE = 2;
export const GHOST_LINKS_DISABLED_MS = 30 * DAY_MS;
export const POLAROID_AUTOHIDE_REPORTS = 3;
export const PROFILE_SEARCH_HIDE_REPORTS = 3;
export const SUMMON_RISE_EVERY_MS = 7 * DAY_MS;
export const SUMMON_MAX_RISES = 3;
export const SEARCH_PAD_MS = 150;
/** Reminder days (§6.4): D1, D3, D6 at 19:00 local. */
export const REMINDER_DAYS = [1, 3, 6] as const;
export const REMINDER_HOUR_LOCAL = 19;
