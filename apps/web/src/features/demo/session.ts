"use client";
// The demo's server side (FR-DEMO-002, FR-DEMO-006): one demo node per run via POST /api/curse/demo (edge 'demo',
// is_demo — never counted). The demo never blocks: if the visitor already has a real tape we keep their node for
// "your candle" but never advance it; if the API is down or rate-limited the demo carries on locally.
//
// A node can only lift from `summoned`, and `warm` needs one pass (T4), so a fresh demo node is prepared in the
// background: pass (the link is never shown) → warm → summon. "I sent it" then posts `reached_out`.
import type { NodeResponse, MeResponse } from "@sd/contracts";
import { api } from "@/lib/api";
import { ensureSession } from "@/lib/supabase/client";
import { addLocalNodeId, deleteGhost } from "@/lib/ghosts";
import { refreshMe } from "@/lib/hooks/useMe";

export type DemoNode = {
  /** The node uuid, or null when the demo runs fully local. */
  id: string | null;
  /** True for a node in the demo partition that this run may advance. */
  demo: boolean;
  /** Resolves when pass → warm → summon finished (or failed). */
  prepared: Promise<void>;
};

const KEY = "sd.demo";
type Saved = { nodeId: string };

export function readSaved(): Saved | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Saved>;
    return typeof v.nodeId === "string" ? { nodeId: v.nodeId } : null;
  } catch {
    return null;
  }
}

function save(v: Saved | null) {
  try {
    if (v) sessionStorage.setItem(KEY, JSON.stringify(v));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the demo still works */
  }
}

/** `?reset=1`: forget this browser's demo state (the next run starts a fresh demo node). */
export function resetDemoState() {
  const prev = readSaved();
  if (prev?.nodeId) void deleteGhost(prev.nodeId);
  save(null);
}

const post = (path: string, body: Record<string, unknown>) =>
  api.post<NodeResponse>(path, { ...body, clientEventId: crypto.randomUUID() });

async function prepare(nodeId: string, passesUsed: number, state: string): Promise<void> {
  if (state === "received" && passesUsed === 0) await post("/api/curse/pass", { nodeId });
  if (state === "received") await post("/api/curse/advance", { nodeId, event: "warm" });
  if (state === "received" || state === "warmed")
    await post("/api/curse/advance", { nodeId, event: "summon" });
}

/** Called on "Accept the tape". Never throws. */
export async function startDemoNode(): Promise<DemoNode> {
  const local: DemoNode = { id: null, demo: false, prepared: Promise.resolve() };
  try {
    await ensureSession();
  } catch {
    return local;
  }
  const r = await api.post<NodeResponse>("/api/curse/demo", {
    ageOk: true,
    clientEventId: crypto.randomUUID(),
  });
  if (r.ok) {
    const node = r.data.node;
    save({ nodeId: node.id });
    void addLocalNodeId(node.id).catch(() => {});
    const prepared = prepare(node.id, node.passesUsed, node.state).catch(() => {});
    return { id: node.id, demo: true, prepared };
  }
  if (r.code === "already_cursed") {
    // A real tape is running: show *that* candle, never touch it.
    const me: MeResponse | null = await refreshMe().catch(() => null);
    return { id: me?.activeNode?.id ?? null, demo: false, prepared: Promise.resolve() };
  }
  // Rate-limited or offline: reuse this browser's last demo node for "your candle" (read-only), or go local.
  const saved = readSaved();
  return { id: saved?.nodeId ?? null, demo: false, prepared: Promise.resolve() };
}

/** "I sent it": lift the demo node (only ever a demo node this run created). */
export async function liftDemoNode(node: DemoNode | null): Promise<void> {
  if (!node || !node.demo || !node.id) return;
  await node.prepared;
  await post("/api/curse/advance", { nodeId: node.id, event: "reached_out" });
}
