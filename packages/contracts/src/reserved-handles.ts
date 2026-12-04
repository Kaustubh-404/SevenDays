// Reserved handles (§8.2, FR-SAFE-008). Refused at claim and change. Extend here only.
export const RESERVED_HANDLES: readonly string[] = [
  "admin", "administrator", "root", "support", "help", "staff", "mod", "moderator",
  "aws", "amazon", "anthropic", "claude", "whatsapp", "meta", "instagram",
  "seven_days", "sevendays", "the_tape", "thetape", "kavya", "demo", "demo_ghost", "bot", "ghost",
  "haunt", "system",
  "null", "undefined", "api", "www", "about", "privacy", "safety", "terms", "settings", "login",
  "signup", "me", "you", "everyone",
  // impersonation-prone variants
  "official", "team", "seven.days", "sevendays_official", "the.tape", "security", "trust", "safety_team",
  "kavya_demo", "arjun_demo", "meera_demo", "sam_demo", "rohan_demo",
];

const RESERVED = new Set(RESERVED_HANDLES);
/** True when the handle is reserved, or impersonates staff/brands with separators or suffixes. */
export function isReservedHandle(handle: string): boolean {
  const h = handle.toLowerCase();
  if (RESERVED.has(h)) return true;
  const squashed = h.replace(/[._]/g, "");
  if (RESERVED.has(squashed)) return true;
  return /^(admin|support|staff|moderator|sevendays|thetape|anthropic|claude|whatsapp)/.test(squashed);
}
