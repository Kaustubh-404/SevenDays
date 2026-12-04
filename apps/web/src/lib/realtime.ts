"use client";
// Realtime subscriptions (§12.10, §13.6). Sockets open only on /spread, /haunt, /g/[token] and /demo, and close when
// the tab is hidden. Private topics need the user's JWT (setAuth).
import type { RealtimeChannel } from "@supabase/supabase-js";
import { SPREAD_TOPIC, roomTopic, userTopic } from "@sd/contracts";
import { currentToken, getSupa } from "./supabase/client";

type Handler = (event: string, payload: Record<string, unknown>) => void;
type Status = "live" | "down";

type Presence = { key: string; payload: Record<string, unknown>; onSync: (keys: string[]) => void };

async function open(topic: string, isPrivate: boolean, onMsg: Handler, onStatus?: (s: Status) => void, presence?: Presence): Promise<RealtimeChannel> {
  if (isPrivate) {
    const t = await currentToken();
    if (t) await (await getSupa()).realtime.setAuth(t);
  }
  const ch = (await getSupa()).channel(topic, {
    config: { private: isPrivate, ...(presence ? { presence: { key: presence.key } } : {}) },
  });
  ch.on("broadcast", { event: "*" }, (m) => onMsg(String(m.event), (m.payload ?? {}) as Record<string, unknown>));
  if (presence) ch.on("presence", { event: "sync" }, () => presence.onSync(Object.keys(ch.presenceState())));
  ch.subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      onStatus?.("live");
      // presence is tracked once on join, never per move (20 presence msgs/s limit, §12.10)
      if (presence) await ch.track(presence.payload);
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") onStatus?.("down");
  });
  return ch;
}

/** Send a client broadcast on an open channel (stretch Tracking game only; RLS allows it for realtime rooms). */
export function broadcast(ch: RealtimeChannel | null, event: string, payload: Record<string, unknown>) {
  if (ch) void ch.send({ type: "broadcast", event, payload });
}

/** Subscribe while the page is visible; reconnect on visibility. Returns an unsubscribe function. */
export function subscribe(
  kind: "spread" | "room" | "user",
  id: string | null,
  onMsg: Handler,
  onStatus?: (s: Status) => void,
  presence?: Presence,
  onChannel?: (ch: RealtimeChannel | null) => void,
): () => void {
  let ch: RealtimeChannel | null = null;
  let closed = false;
  const topic = kind === "spread" ? SPREAD_TOPIC : kind === "room" ? roomTopic(id!) : userTopic(id!);
  const start = async () => {
    if (ch || closed) return;
    ch = await open(topic, kind !== "spread", onMsg, onStatus, presence);
    onChannel?.(ch);
  };
  const stop = () => {
    if (ch) {
      const c = ch;
      void getSupa().then((s) => s.removeChannel(c));
    }
    ch = null;
    onChannel?.(null);
  };
  const onVis = () => (document.visibilityState === "hidden" ? stop() : void start());
  document.addEventListener("visibilitychange", onVis);
  void start();
  return () => {
    closed = true;
    document.removeEventListener("visibilitychange", onVis);
    stop();
  };
}

