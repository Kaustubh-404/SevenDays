"use client";
// Offline-safe curse events (§6.6): "I sent it" while offline is queued with its clientEventId and retried with
// backoff; the server dedupes by clientEventId (FR-CURSE-020).
import { api } from "./api";
import { pendingEvents, queueEvent, removePending, updatePending } from "./ghosts";

export async function postOrQueue<T>(path: string, body: Record<string, unknown> & { clientEventId: string }) {
  const res = await api.post<T>(path, body);
  if (!res.ok && res.code === "network") {
    await queueEvent({ clientEventId: body.clientEventId, path, body });
    return { queued: true as const };
  }
  return { queued: false as const, res };
}

let flushing = false;
export async function flushQueue(): Promise<number> {
  if (flushing || typeof navigator !== "undefined" && !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const e of await pendingEvents()) {
      if (e.nextAt > Date.now()) continue;
      const res = await api.post(e.path, e.body);
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        await removePending(e.clientEventId);
        sent++;
      } else {
        const tries = e.tries + 1;
        await updatePending({ ...e, tries, nextAt: Date.now() + Math.min(300_000, 2 ** tries * 1000) });
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}

export function startQueueFlusher() {
  if (typeof window === "undefined") return () => {};
  const tick = () => void flushQueue();
  window.addEventListener("online", tick);
  const t = window.setInterval(tick, 15_000);
  tick();
  return () => {
    window.removeEventListener("online", tick);
    window.clearInterval(t);
  };
}
