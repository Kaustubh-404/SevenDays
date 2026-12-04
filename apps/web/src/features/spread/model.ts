// The client-side Spread store (§7.1, §7.2): decodes the columnar `/api/chain` payload, applies Realtime
// `node_added` / `node_updated` events (deduped by id) and `since` polling rows, and derives the numbers the
// rail, the cards and the list view need. Pure TypeScript: no React, no network.
//
// Short ids are 10 base62 chars from the top 59 bits of a uuid (spec-decisions #9). Fixture uuids that differ only
// in their last digits (the seeded demo reel) share one short id, so the store keeps a unique local `key` per row
// and resolves an ambiguous parent id by generation and time.
import type { ChainResponse, SpreadNode, StatsDto } from "@sd/contracts";

export type StateCode = SpreadNode["s"];
export type EdgeCode = SpreadNode["e"];

export type SNode = {
  /** Unique local key: the short id, or `id~n` when two rows share a short id. */
  key: string;
  id: string;
  p: string | null;
  d: number;
  s: StateCode;
  e: EdgeCode;
  t: number;
  lt: number | null;
  rp: 0 | 1 | 2;
  v: 0 | 1;
  demo: 0 | 1;
  /** Resolved parent key (null for roots, or when the parent isn't in the projection). */
  pk: string | null;
};

const STATES: ReadonlySet<string> = new Set(["r", "w", "m", "l", "x", "rw", "b"]);
const EDGES: ReadonlySet<string> = new Set(["o", "p", "g", "d"]);

const lvl = (n: unknown): 0 | 1 | 2 => (n === 2 ? 2 : n === 1 ? 1 : 0);
const bit = (n: unknown): 0 | 1 => (n === 1 ? 1 : 0);

/** Columns → rows. Rows with an unknown state/edge code or a malformed id are skipped (never thrown). */
export function decodeColumns(cols: ChainResponse["cols"]): SpreadNode[] {
  const out: SpreadNode[] = [];
  const n = cols.id.length;
  for (let i = 0; i < n; i++) {
    const id = cols.id[i];
    const s = cols.s[i];
    const e = cols.e[i];
    const t = cols.t[i];
    if (
      typeof id !== "string" ||
      id.length !== 10 ||
      !s ||
      !STATES.has(s) ||
      !e ||
      !EDGES.has(e) ||
      typeof t !== "number"
    )
      continue;
    const p = cols.p[i];
    const lt = cols.lt[i];
    out.push({
      id,
      p: typeof p === "string" && p.length === 10 ? p : null,
      d: Math.max(0, Math.trunc(cols.d[i] ?? 0)),
      s: s as StateCode,
      e: e as EdgeCode,
      t,
      lt: typeof lt === "number" ? lt : null,
      rp: lvl(cols.rp[i]),
      v: bit(cols.v[i]),
      demo: bit(cols.demo[i]),
    });
  }
  return out;
}

/** A Realtime `node_updated` payload. */
export type NodePatch = { id: string; s: StateCode; lt: number | null; rp: 0 | 1 | 2; v: 0 | 1 };

export class SpreadStore {
  private byKey = new Map<string, SNode>();
  private byId = new Map<string, string[]>();
  private dirty = true;
  private cache: SNode[] = [];
  /** Bumped on every change; React memoises on it. */
  version = 0;

  get size(): number {
    return this.byKey.size;
  }

  clear(): void {
    this.byKey.clear();
    this.byId.clear();
    this.touch();
  }

  private touch(): void {
    this.dirty = true;
    this.version++;
  }

  /**
   * Adds a row, or updates it when the same node is already known (dedupe by id; the same parent and creation time
   * mark the same node, anything else a short-id collision). Returns the key and whether it was new.
   */
  upsert(row: SpreadNode): { key: string; added: boolean } {
    const keys = this.byId.get(row.id) ?? [];
    for (const k of keys) {
      const cur = this.byKey.get(k);
      // Realtime rows carry created_at and /api/chain carries cursed_at: allow a few seconds between them.
      if (cur && Math.abs(cur.t - row.t) <= 5 && cur.p === row.p) {
        const changed =
          cur.s !== row.s ||
          cur.lt !== row.lt ||
          cur.rp !== row.rp ||
          cur.v !== row.v ||
          cur.d !== row.d ||
          cur.demo !== row.demo;
        if (changed) {
          cur.s = row.s;
          cur.lt = row.lt;
          cur.rp = row.rp;
          cur.v = row.v;
          cur.d = row.d;
          cur.demo = row.demo;
          this.touch();
        }
        return { key: k, added: false };
      }
    }
    const key = keys.length === 0 ? row.id : `${row.id}~${keys.length}`;
    this.byKey.set(key, {
      key,
      id: row.id,
      p: row.p,
      d: row.d,
      s: row.s,
      e: row.e,
      t: row.t,
      lt: row.lt,
      rp: row.rp,
      v: row.v,
      demo: row.demo,
      pk: null,
    });
    this.byId.set(row.id, [...keys, key]);
    this.touch();
    return { key, added: true };
  }

  /** Applies a `node_updated` event to every row with that short id. Returns false if the id is unknown. */
  patch(p: NodePatch): boolean {
    const keys = this.byId.get(p.id);
    if (!keys) return false;
    for (const k of keys) {
      const cur = this.byKey.get(k);
      if (!cur) continue;
      cur.s = p.s;
      cur.lt = p.lt;
      cur.rp = p.rp;
      cur.v = p.v;
    }
    this.touch();
    return true;
  }

  keysFor(id: string): readonly string[] {
    return this.byId.get(id) ?? [];
  }

  get(key: string): SNode | undefined {
    return this.byKey.get(key);
  }

  /** Every row with its parent resolved. Cached until the next change. */
  nodes(): SNode[] {
    if (!this.dirty) return this.cache;
    const all = [...this.byKey.values()];
    for (const n of all) n.pk = this.resolveParent(n);
    this.cache = all;
    this.dirty = false;
    return all;
  }

  private resolveParent(n: SNode): string | null {
    if (n.p === null) return null;
    const keys = this.byId.get(n.p);
    if (!keys || keys.length === 0) return null;
    if (keys.length === 1) return keys[0] === n.key ? null : (keys[0] ?? null);
    // Ambiguous short id: the candidate one generation up, created before the child, latest first.
    let best: SNode | null = null;
    for (const k of keys) {
      const c = this.byKey.get(k);
      if (!c || c.key === n.key) continue;
      const fits = c.d === n.d - 1 && c.t <= n.t;
      const bestFits = best !== null && best.d === n.d - 1 && best.t <= n.t;
      if (best === null || (fits && !bestFits) || (fits === bestFits && c.t > best.t)) best = c;
    }
    return best?.key ?? null;
  }

  /** The serialisable projection (for the offline cache). */
  rows(): SpreadNode[] {
    return [...this.byKey.values()].map(({ id, p, d, s, e, t, lt, rp, v, demo }) => ({
      id,
      p,
      d,
      s,
      e,
      t,
      lt,
      rp,
      v,
      demo,
    }));
  }
}

// ── derived numbers ─────────────────────────────────────────────────────────────────────────────────────────

export type CounterKey =
  | "cursed"
  | "passed"
  | "reachedOut"
  | "lifted"
  | "repliesSelf"
  | "repliesVerified"
  | "verified"
  | "ghostsJoined"
  | "bonds"
  | "gamesFinished"
  | "maxDepth"
  | "cities";

export type Counts = Record<CounterKey, number>;

export const COUNTER_ORDER: readonly CounterKey[] = [
  "cursed",
  "passed",
  "reachedOut",
  "lifted",
  "repliesSelf",
  "repliesVerified",
  "verified",
  "ghostsJoined",
  "bonds",
  "gamesFinished",
  "maxDepth",
  "cities",
];

export function countsFromStats(s: StatsDto): Counts {
  return {
    cursed: s.cursed,
    passed: s.passed,
    reachedOut: s.reachedOut,
    lifted: s.lifted,
    repliesSelf: s.repliesSelf,
    repliesVerified: s.repliesVerified,
    verified: s.verified,
    ghostsJoined: s.ghostsJoined,
    bonds: s.bonds,
    gamesFinished: s.gamesFinished,
    maxDepth: s.maxDepth,
    cities: s.cities,
  };
}

/**
 * Counters as the projection would show them at time `at` (unix seconds), for the Rewind replay. Demo nodes never
 * count. Bonds, games and cities have no per-node time, so they roll in proportion to `fraction` towards `final`.
 */
export function countsAt(
  nodes: readonly SNode[],
  at: number,
  fraction: number,
  final: Counts | null,
): Counts {
  const c: Counts = {
    cursed: 0,
    passed: 0,
    reachedOut: 0,
    lifted: 0,
    repliesSelf: 0,
    repliesVerified: 0,
    verified: 0,
    ghostsJoined: 0,
    bonds: 0,
    gamesFinished: 0,
    maxDepth: 0,
    cities: 0,
  };
  for (const n of nodes) {
    if (n.demo === 1 || n.t > at) continue;
    c.cursed++;
    if (n.e === "p") c.passed++;
    if (n.e === "g") c.ghostsJoined++;
    if (n.d > c.maxDepth) c.maxDepth = n.d;
    if (n.lt !== null && n.lt <= at) {
      c.lifted++;
      c.reachedOut++;
      if (n.rp === 1) c.repliesSelf++;
      if (n.rp === 2) c.repliesVerified++;
      if (n.v === 1) c.verified++;
    }
  }
  const f = Math.max(0, Math.min(1, fraction));
  if (final) {
    c.bonds = Math.round(final.bonds * f);
    c.gamesFinished = Math.round(final.gamesFinished * f);
    c.cities = Math.round(final.cities * f);
    if (f >= 1) return { ...final };
  }
  return c;
}

/** Reach-outs by local weekday (Monday first) × hour, from `lt` (the lift time) in the viewer's time zone. */
export function reachOutHeatmap(nodes: readonly SNode[]): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const n of nodes) {
    if (n.demo === 1 || n.lt === null) continue;
    const dt = new Date(n.lt * 1000);
    const row = (dt.getDay() + 6) % 7;
    const r = grid[row];
    if (r) r[dt.getHours()] = (r[dt.getHours()] ?? 0) + 1;
  }
  return grid;
}

/** Children lists by resolved parent key. */
export function childrenIndex(nodes: readonly SNode[]): Map<string, string[]> {
  const kids = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.pk === null) continue;
    const list = kids.get(n.pk);
    if (list) list.push(n.key);
    else kids.set(n.pk, [n.key]);
  }
  return kids;
}

export type Lineage = { ancestors: string[]; descendants: string[]; generations: number };

/** Ancestors up to the root and every descendant of `key`; `generations` = how far the tape travelled past it. */
export function lineageOf(
  nodes: readonly SNode[],
  key: string,
  kids = childrenIndex(nodes),
): Lineage {
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const self = byKey.get(key);
  const ancestors: string[] = [];
  let cur = self?.pk ?? null;
  const seen = new Set<string>([key]);
  while (cur !== null && !seen.has(cur)) {
    seen.add(cur);
    ancestors.push(cur);
    cur = byKey.get(cur)?.pk ?? null;
  }
  const descendants: string[] = [];
  let generations = 0;
  const stack: [string, number][] = [[key, 0]];
  while (stack.length > 0) {
    const [k, depth] = stack.pop()!;
    for (const c of kids.get(k) ?? []) {
      if (seen.has(c)) continue;
      seen.add(c);
      descendants.push(c);
      if (depth + 1 > generations) generations = depth + 1;
      stack.push([c, depth + 1]);
    }
  }
  return { ancestors, descendants, generations };
}

/** True when the node or any ancestor joined through a ghost link (`e = 'g'`). */
export function isGhostBorn(nodes: readonly SNode[], key: string): boolean {
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  let cur: string | null = key;
  const seen = new Set<string>();
  while (cur !== null && !seen.has(cur)) {
    seen.add(cur);
    const n = byKey.get(cur);
    if (!n) return false;
    if (n.e === "g") return true;
    cur = n.pk;
  }
  return false;
}

export type NodeStatus =
  "pending" | "reached" | "replied_self" | "replied_verified" | "lapsed" | "broken";

export function statusOf(n: Pick<SNode, "s" | "rp">): NodeStatus {
  if (n.s === "b") return "broken";
  if (n.s === "x") return "lapsed";
  if (n.rp === 2) return "replied_verified";
  if (n.rp === 1) return "replied_self";
  if (n.s === "l") return "reached";
  return "pending";
}

/** The newest non-demo, non-broken node (TV mode follows it). */
export function newestTip(nodes: readonly SNode[]): SNode | null {
  let best: SNode | null = null;
  for (const n of nodes) {
    if (n.demo === 1 || n.s === "b") continue;
    if (best === null || n.t > best.t) best = n;
  }
  return best;
}

/** "hh:mm" in the viewer's time zone (the rail's "as of"), or null. */
export const hhmm = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/**
 * The deepest real chain (H7 opening), as keys from its seed to its deepest tip: the non-demo, unbroken node with
 * the greatest generation (ties: the earliest), walked up through resolved parents. Empty when there are no real
 * nodes. Pure.
 */
export function deepestChain(nodes: readonly SNode[]): string[] {
  const byKey = new Map<string, SNode>();
  let tip: SNode | null = null;
  for (const n of nodes) {
    byKey.set(n.key, n);
    if (n.demo === 1 || n.s === "b") continue;
    if (tip === null || n.d > tip.d || (n.d === tip.d && n.t < tip.t)) tip = n;
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (
    let cur: SNode | undefined = tip ?? undefined;
    cur && !seen.has(cur.key);
    cur = cur.pk ? byKey.get(cur.pk) : undefined
  ) {
    seen.add(cur.key);
    if (cur.demo === 1) break;
    out.push(cur.key);
  }
  return out.reverse();
}
