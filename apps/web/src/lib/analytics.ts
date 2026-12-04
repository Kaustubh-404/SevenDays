"use client";
// Privacy-safe analytics: Umami custom events (no ids, no text) + the 3 whitelisted first-party client events.
import { api } from "./api";

type UmamiEvent =
  | "tape_play" | "insert_tape" | "claim" | "pass_created" | "ghost_named" | "draft_ok" | "draft_template"
  | "ghost_sent" | "lift" | "ghost_link_added" | "haunt_claimed" | "bond_formed" | "game_started"
  | "game_finished" | "polaroid_posted" | "summon_confirmed" | "demo_complete";

export function track(name: UmamiEvent) {
  try {
    (window as unknown as { umami?: { track: (n: string) => void } }).umami?.track(name);
  } catch {
    /* analytics never breaks the product */
  }
}

export function reportClientEvent(
  type: "tape_opened" | "bot_game" | "demo_complete",
  meta: { channel?: "whatsapp" | "sms" | "copy" | "share" | "direct"; game_kind?: "swls" | "rw" | "coffin" | "tot" | "track" } = {},
) {
  void api.post("/api/events", { type, meta }, { auth: "none" });
}
