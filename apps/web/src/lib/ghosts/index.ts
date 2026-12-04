"use client";
// The ONLY code that reads or writes ghost names, numbers, memories, friend labels and room keys (§15.4 layer 2).
// Values are `LocalOnly<T>`; they live in IndexedDB on this device and never sync. Every stored name, number and label
// is also registered with the @sd/privacy registry so lib/api.ts can refuse any request that would carry one.
// This module MUST NOT import lib/api.ts.
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { clearSecrets, localOnly, registerSecret, type LocalOnly } from "@sd/privacy";

export type GhostRecord = {
  nodeId: string;
  name: LocalOnly<string>;
  /** The name came from the server (a bond's own display name via "Send them a tape"), so it is not a secret and is
   *  not registered with the network scanner — otherwise visiting that bond's profile would be blocked. */
  knownToServer?: boolean;
  phone: LocalOnly<string> | null;
  memory: LocalOnly<string> | null;
  savedAt: number;
};
export type PendingEvent = {
  clientEventId: string;
  path: string;
  body: Record<string, unknown>;
  tries: number;
  nextAt: number;
};

interface SevenDaysDB extends DBSchema {
  ghosts: { key: string; value: GhostRecord };
  labels: { key: string; value: { inviteId: string; label: LocalOnly<string> } };
  localNodeIds: { key: string; value: { nodeId: string; at: number } };
  roomKeys: { key: string; value: { roomId: string; key: LocalOnly<string>; at: number } };
  pendingEvents: { key: string; value: PendingEvent };
  /** Not personal: the last anonymised Spread projection, for the offline / API-down state (§7.7). */
  spreadCache: { key: string; value: { key: string; at: number; payload: unknown } };
  /** Not personal: last-known Haunt lists for the offline shell (E2E-21). */
  hauntCache: { key: string; value: { key: string; at: number; payload: unknown } };
}

let dbp: Promise<IDBPDatabase<SevenDaysDB>> | null = null;
function idb(): Promise<IDBPDatabase<SevenDaysDB>> {
  if (!dbp) {
    dbp = openDB<SevenDaysDB>("seven-days", 2, {
      upgrade(db) {
        for (const s of ["ghosts", "labels", "localNodeIds", "roomKeys", "pendingEvents", "spreadCache", "hauntCache"] as const) {
          if (!db.objectStoreNames.contains(s)) {
            const keyPath =
              s === "ghosts" || s === "localNodeIds" ? "nodeId" : s === "labels" ? "inviteId" : s === "roomKeys" ? "roomId"
              : s === "pendingEvents" ? "clientEventId" : "key";
            db.createObjectStore(s, { keyPath });
          }
        }
      },
    });
  }
  return dbp;
}

let hydrated = false;
/** Load every stored secret into the network registry. Call once on app start (before any API call). */
export async function hydrateRegistry(): Promise<void> {
  if (hydrated || typeof indexedDB === "undefined") return;
  hydrated = true;
  const db = await idb();
  for (const g of await db.getAll("ghosts")) {
    if (!g.knownToServer) registerSecret("name", g.name);
    if (g.phone) registerSecret("phone", g.phone);
    if (g.memory) registerSecret("memory", g.memory);
  }
  for (const l of await db.getAll("labels")) registerSecret("label", l.label);
}

// ── ghosts ─────────────────────────────────────────────────────────────────────────────────────────────────────
export async function saveGhost(
  nodeId: string,
  g: { name: string; phone?: string | null; memory?: string | null; knownToServer?: boolean },
) {
  const rec: GhostRecord = {
    nodeId,
    name: localOnly(g.name.trim()),
    ...(g.knownToServer ? { knownToServer: true } : {}),
    phone: g.phone ? localOnly(g.phone.trim()) : null,
    memory: g.memory ? localOnly(g.memory.trim()) : null,
    savedAt: Date.now(),
  };
  if (!rec.knownToServer) registerSecret("name", rec.name);
  if (rec.phone) registerSecret("phone", rec.phone);
  if (rec.memory) registerSecret("memory", rec.memory);
  await (await idb()).put("ghosts", rec);
  return rec;
}
export async function getGhost(nodeId: string): Promise<GhostRecord | null> {
  return (await (await idb()).get("ghosts", nodeId)) ?? null;
}
/** Forget one ghost (demo reset, "Pick a different ghost"). The registry keeps its tokens until reload: fails closed. */
export async function deleteGhost(nodeId: string): Promise<void> {
  await (await idb()).delete("ghosts", nodeId);
}
export async function latestGhost(): Promise<GhostRecord | null> {
  const all = await (await idb()).getAll("ghosts");
  return all.sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;
}

// ── pass labels ────────────────────────────────────────────────────────────────────────────────────────────────
export async function saveLabel(inviteId: string, label: string) {
  if (!label.trim()) return;
  const v = localOnly(label.trim());
  registerSecret("label", v);
  await (await idb()).put("labels", { inviteId, label: v });
}
export async function getLabels(): Promise<Map<string, string>> {
  const all = await (await idb()).getAll("labels");
  return new Map(all.map((l) => [l.inviteId, l.label as string]));
}

// ── own node ids ("Find my candle") ────────────────────────────────────────────────────────────────────────────
export async function addLocalNodeId(nodeId: string) {
  await (await idb()).put("localNodeIds", { nodeId, at: Date.now() });
}
export async function getLocalNodeIds(): Promise<string[]> {
  const all = await (await idb()).getAll("localNodeIds");
  return all.sort((a, b) => b.at - a.at).map((x) => x.nodeId);
}

// ── room keys (FR-ENGINE-009) ──────────────────────────────────────────────────────────────────────────────────
export async function saveRoomKey(roomId: string, key: string) {
  await (await idb()).put("roomKeys", { roomId, key: localOnly(key), at: Date.now() });
}
export async function getRoomKey(roomId: string): Promise<string | null> {
  const r = await (await idb()).get("roomKeys", roomId);
  return r ? (r.key as string) : null;
}

// ── offline queue (§6.6) ───────────────────────────────────────────────────────────────────────────────────────
export async function queueEvent(e: Omit<PendingEvent, "tries" | "nextAt">) {
  await (await idb()).put("pendingEvents", { ...e, tries: 0, nextAt: Date.now() });
}
export async function pendingEvents(): Promise<PendingEvent[]> {
  return (await idb()).getAll("pendingEvents");
}
export async function updatePending(e: PendingEvent) {
  await (await idb()).put("pendingEvents", e);
}
export async function removePending(clientEventId: string) {
  await (await idb()).delete("pendingEvents", clientEventId);
}

// ── caches (non-personal) ──────────────────────────────────────────────────────────────────────────────────────
export async function cacheSpread(payload: unknown) {
  await (await idb()).put("spreadCache", { key: "spread", at: Date.now(), payload });
}
export async function cachedSpread(): Promise<{ at: number; payload: unknown } | null> {
  return (await (await idb()).get("spreadCache", "spread")) ?? null;
}
export async function cacheHaunt(key: string, payload: unknown) {
  await (await idb()).put("hauntCache", { key, at: Date.now(), payload });
}
export async function cachedHaunt(key: string): Promise<{ at: number; payload: unknown } | null> {
  return (await (await idb()).get("hauntCache", key)) ?? null;
}

/** Delete my Haunt / reset: wipe every local store (the tape remembers nothing). */
export async function clearAllLocal() {
  const db = await idb();
  for (const s of ["ghosts", "labels", "localNodeIds", "roomKeys", "pendingEvents", "spreadCache", "hauntCache"] as const) {
    await db.clear(s);
  }
  clearSecrets();
}
