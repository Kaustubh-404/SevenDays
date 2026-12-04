"use client";
// The Spread data feed (§7.1, §7.2, §7.7, FR-SPREAD-001/003/008):
//   1. GET /api/chain (columnar; follows nextCursor) + GET /api/stats;
//   2. live: Realtime channel `spread` (node_added / node_updated / stats), deduped by id; stats broadcasts are
//      throttled server-side, so /api/stats is refetched ~2 s after node events;
//   3. Realtime down (or not up within 5 s): poll /api/chain?since=<nextSince> + /api/stats every 5 s, with the
//      banner "Live feed lost — refreshing every few seconds"; on reconnect, one catch-up `since` fetch;
//   4. /api/chain failing: the last cached projection from IndexedDB with "Showing the spread from {time}".
import { useCallback, useEffect, useRef, useState } from "react";
import {
  NodeAddedMsg,
  NodeUpdatedMsg,
  statsFromRow,
  type ChainResponse,
  type SpreadNode,
  type StatsDto,
} from "@sd/contracts";
import { api } from "@/lib/api";
import { subscribe } from "@/lib/realtime";
import { cacheSpread, cachedSpread } from "@/lib/ghosts";
import { SpreadStore, decodeColumns } from "./model";

export type FeedPhase = "loading" | "ready" | "cached" | "error";
export type LiveState = "off" | "connecting" | "live" | "polling";

export type FeedOpts = {
  /** Subscribe to Realtime (and fall back to polling). The demo uses a snapshot only. */
  live: boolean;
  /** Called with the keys of nodes that arrived live (for the burn-in animation). */
  onBorn?: (keys: string[]) => void;
};

type CachePayload = { v: 1; rows: SpreadNode[]; stats: StatsDto | null; since: string | null };

const POLL_MS = 5000;
const WATCHDOG_MS = 5000;
const STATS_DEBOUNCE_MS = 2000;
const CACHE_EVERY_MS = 15_000;

const laterIso = (a: string | null, b: string | null): string | null =>
  a === null ? b : b === null ? a : a > b ? a : b;

function isCachePayload(x: unknown): x is CachePayload {
  return (
    typeof x === "object" &&
    x !== null &&
    (x as { v?: unknown }).v === 1 &&
    Array.isArray((x as { rows?: unknown }).rows)
  );
}

export function useSpreadFeed(opts: FeedOpts) {
  // A stable, mutable store (read during render through `version`).
  const [store] = useState(() => new SpreadStore());
  const [version, setVersion] = useState(0);
  const [stats, setStats] = useState<StatsDto | null>(null);
  const [phase, setPhase] = useState<FeedPhase>("loading");
  const [live, setLive] = useState<LiveState>(opts.live ? "connecting" : "off");
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const bornRef = useRef(opts.onBorn);
  useEffect(() => {
    bornRef.current = opts.onBorn;
  });
  const liveWanted = opts.live;

  useEffect(() => {
    let cancelled = false;
    let since: string | null = null;
    let pollTimer: number | null = null;
    let statsTimer: number | null = null;
    let watchdog: number | null = null;
    let flushTimer: number | null = null;
    let lastCache = 0;
    let liveState: LiveState = liveWanted ? "connecting" : "off";
    let statsSnap: StatsDto | null = null;
    const born: string[] = [];

    const setLiveState = (s: LiveState) => {
      liveState = s;
      if (!cancelled) setLive(s);
    };
    const persist = (force = false) => {
      const now = Date.now();
      if (!force && now - lastCache < CACHE_EVERY_MS) return;
      lastCache = now;
      const payload: CachePayload = { v: 1, rows: store.rows(), stats: statsSnap, since };
      void cacheSpread(payload).catch(() => {});
    };
    const flush = () => {
      if (flushTimer !== null) return;
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        if (cancelled) return;
        setVersion(store.version);
        if (born.length > 0) bornRef.current?.(born.splice(0));
        persist();
      }, 120);
    };
    const loadStats = async () => {
      const r = await api.get<StatsDto>("/api/stats", { auth: "none" });
      if (!cancelled && r.ok) {
        statsSnap = r.data;
        setStats(r.data);
      }
    };
    const scheduleStats = () => {
      if (statsTimer !== null) window.clearTimeout(statsTimer);
      statsTimer = window.setTimeout(() => {
        statsTimer = null;
        void loadStats();
      }, STATS_DEBOUNCE_MS);
    };
    const ingest = (rows: readonly SpreadNode[], animate: boolean) => {
      let changed = false;
      for (const row of rows) {
        const before = store.version;
        const { key, added } = store.upsert(row);
        if (added && animate) born.push(key);
        if (store.version !== before) changed = true;
      }
      return changed;
    };
    const fetchSince = async (): Promise<boolean> => {
      const path = since ? `/api/chain?since=${encodeURIComponent(since)}` : "/api/chain";
      const r = await api.get<ChainResponse>(path, { auth: "none" });
      if (cancelled || !r.ok) return false;
      if (ingest(decodeColumns(r.data.cols), true)) flush();
      since = laterIso(since, r.data.nextSince);
      return true;
    };
    const stopPolling = () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      pollTimer = null;
    };
    const startPolling = () => {
      if (cancelled || pollTimer !== null) return;
      setLiveState("polling");
      pollTimer = window.setInterval(() => {
        void fetchSince();
        void loadStats();
      }, POLL_MS);
    };

    const loadAll = async (): Promise<boolean> => {
      let cursor: string | null = null;
      let first = true;
      do {
        const path: string = cursor
          ? `/api/chain?cursor=${encodeURIComponent(cursor)}`
          : "/api/chain";
        const r = await api.get<ChainResponse>(path, { auth: "none" });
        if (cancelled) return false;
        if (!r.ok) {
          if (first) return false;
          break; // a later page failed: keep what we have
        }
        ingest(decodeColumns(r.data.cols), false);
        since = laterIso(since, r.data.nextSince);
        cursor = r.data.nextCursor;
        first = false;
      } while (cursor);
      return true;
    };

    const onMsg = (event: string, payload: Record<string, unknown>) => {
      if (event === "node_added") {
        const m = NodeAddedMsg.safeParse(payload);
        if (!m.success) return;
        if (ingest([m.data], true)) flush();
        scheduleStats();
      } else if (event === "node_updated") {
        const m = NodeUpdatedMsg.safeParse(payload);
        if (!m.success) return;
        if (store.patch(m.data)) flush();
        else void fetchSince(); // an update for a node we haven't seen yet
        scheduleStats();
      } else if (event === "stats") {
        statsSnap = statsFromRow(payload);
        setStats(statsSnap);
      }
    };
    const onStatus = (s: "live" | "down") => {
      if (cancelled) return;
      if (s === "live") {
        if (watchdog !== null) window.clearTimeout(watchdog);
        watchdog = null;
        const wasPolling = pollTimer !== null;
        stopPolling();
        setLiveState("live");
        if (wasPolling) void fetchSince(); // catch up on what we missed
      } else {
        startPolling();
      }
    };

    let unsub: (() => void) | null = null;
    void (async () => {
      setPhase("loading");
      const [ok] = await Promise.all([loadAll(), loadStats()]);
      if (cancelled) return;
      if (ok) {
        setVersion(store.version);
        setPhase("ready");
        setCachedAt(null);
        persist(true);
        if (liveWanted) {
          unsub = subscribe("spread", null, onMsg, onStatus);
          watchdog = window.setTimeout(() => {
            if (liveState !== "live") startPolling();
          }, WATCHDOG_MS);
        }
        return;
      }
      const cached = await cachedSpread().catch(() => null);
      if (cancelled) return;
      if (cached && isCachePayload(cached.payload)) {
        store.clear();
        ingest(cached.payload.rows, false);
        since = cached.payload.since;
        if (cached.payload.stats) {
          statsSnap = cached.payload.stats;
          setStats(cached.payload.stats);
        }
        setVersion(store.version);
        setCachedAt(cached.at);
        setPhase("cached");
      } else {
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      unsub?.();
      stopPolling();
      for (const t of [statsTimer, watchdog, flushTimer]) if (t !== null) window.clearTimeout(t);
    };
  }, [attempt, liveWanted, store]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { store, version, stats, phase, live, cachedAt, retry };
}
