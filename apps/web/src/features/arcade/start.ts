"use client";
// Starting a room (FR-ENGINE-003/008/015, §10.5.5 step 1). Catch-up games get a fresh 256-bit key that is saved in
// IndexedDB under roomKeys[roomId] and travels only in the link's `#k=` fragment.
import type { RoomCreateResponse, RoomKind } from "@sd/contracts";
import { isE2EKind } from "@sd/contracts";
import { generateRoomKey } from "@sd/games";
import { api } from "@/lib/api";
import { saveRoomKey } from "@/lib/ghosts";
import { apiDeck, viewerLocale } from "./core";

export type StartResult =
  | { ok: true; roomId: string; url: string; status: string; e2e: boolean }
  | { ok: false; code: string; message: string };

// one key per intent, so a retried POST (same clientRef) never orphans a link that was already shared
const keysByRef = new Map<string, string>();

export async function startRoom(opts: {
  kind: RoomKind;
  clientRef: string;
  bondId?: string | null;
  rematchOf?: string;
}): Promise<StartResult> {
  const r = await api.post<RoomCreateResponse>("/api/rooms", {
    kind: opts.kind,
    bondId: opts.bondId ?? null,
    deck: apiDeck(viewerLocale()),
    clientRef: opts.clientRef,
    ...(opts.rematchOf ? { rematchOf: opts.rematchOf } : {}),
  });
  if (!r.ok) return { ok: false, code: r.code, message: r.message };
  const e2e = isE2EKind(opts.kind);
  if (!e2e) return { ok: true, roomId: r.data.roomId, url: r.data.url, status: r.data.status, e2e };
  const key = keysByRef.get(opts.clientRef) ?? generateRoomKey();
  keysByRef.set(opts.clientRef, key);
  await saveRoomKey(r.data.roomId, key);
  return {
    ok: true,
    roomId: r.data.roomId,
    url: `${r.data.url}#k=${key}`,
    status: r.data.status,
    e2e,
  };
}

export const roomHref = (roomId: string) => `/arcade?room=${roomId}`;
