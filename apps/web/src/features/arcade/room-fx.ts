"use client";
// A tiny per-room signal between a board and the room header: H6's last step ("then the bond candle in the header
// grows") fires `growCandle(roomId)`; RoomChrome reads `useCandleGrown(roomId)`. Local UI state only, never sent.
import { useSyncExternalStore } from "react";

const grown = new Set<string>();
const listeners = new Set<() => void>();

export function growCandle(roomId: string): void {
  if (grown.has(roomId)) return;
  grown.add(roomId);
  listeners.forEach((l) => l());
}

export function useCandleGrown(roomId: string): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => grown.has(roomId),
    () => false,
  );
}
