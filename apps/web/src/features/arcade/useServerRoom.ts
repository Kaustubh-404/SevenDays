"use client";
// Server room adapter (§10.5.5): GET the viewer projection, subscribe to `room:<id>` (state_changed → refetch;
// presence tracked once on join), poll every 4 s while Realtime is down, and send moves with optimistic
// concurrency (a 409 refetches silently and replays the intent if it's still legal).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { Move, RoomProjection } from "@sd/contracts";
import {
  decryptAs,
  encryptPayload,
  importRoomKey,
  type Envelope,
  type Seat,
  type SealPhase,
} from "@sd/games";
import { api } from "@/lib/api";
import { broadcast as rtBroadcast, subscribe } from "@/lib/realtime";
import { getRoomKey } from "@/lib/ghosts";
import {
  stillLegal,
  viewerLocale,
  type ArcadeView,
  type GameAdapter,
  type MoveResult,
  type SeatInfo,
} from "./core";

export function toView(p: RoomProjection): ArcadeView {
  const seat = (s: Seat): SeatInfo => {
    const d = p.seats.find((x) => x.seat === s);
    return {
      seat: s,
      handle: d?.handle ?? null,
      displayName: d?.displayName ?? null,
      costumeId: d?.costumeId ?? null,
      isYou: d ? d.isYou : p.yourSeat === s,
      joined: d?.joined ?? false,
      bot: false,
    };
  };
  return {
    roomId: p.roomId,
    seed: p.roomId,
    kind: p.kind,
    mode: p.mode,
    status: p.status,
    version: p.version,
    e2e: p.e2e,
    yourSeat: p.yourSeat,
    seats: [seat(0), seat(1)],
    phase: p.phase,
    round: p.round,
    turnSeat: p.turnSeat,
    public: p.public,
    yours: p.yours,
    theirs: p.theirs,
    winnerSeat: p.winnerSeat,
    expiresAt: p.expiresAt,
    lastMoveAt: p.lastMoveAt,
    canClaimForfeit: p.canClaimForfeit,
    canNudge: p.canNudge,
    bonded: p.bonded,
  };
}

export type RoomKeyState =
  { status: "loading" } | { status: "missing" } | { status: "ready"; key: CryptoKey; raw: string };

/** The room key from IndexedDB (FR-ENGINE-009). */
export function useRoomKey(roomId: string | null, e2e: boolean, refresh = 0): RoomKeyState {
  const [state, setState] = useState<{ id: string | null; s: RoomKeyState }>({
    id: null,
    s: { status: "loading" },
  });
  const want = roomId && e2e ? `${roomId}|${refresh}` : null;
  useEffect(() => {
    if (!want || !roomId) return;
    let live = true;
    void (async () => {
      const raw = await getRoomKey(roomId).catch(() => null);
      if (!raw) {
        if (live) setState({ id: want, s: { status: "missing" } });
        return;
      }
      try {
        const key = await importRoomKey(raw);
        if (live) setState({ id: want, s: { status: "ready", key, raw } });
      } catch {
        if (live) setState({ id: want, s: { status: "missing" } });
      }
    })();
    return () => {
      live = false;
    };
  }, [want, roomId]);
  if (!want) return { status: "missing" };
  return state.id === want ? state.s : { status: "loading" };
}

export type ServerRoom =
  | { status: "loading" }
  | { status: "error"; code: string; message: string }
  | { status: "ready"; view: ArcadeView };

type Listener = (event: string, payload: Record<string, unknown>) => void;

/**
 * Drive one server room. `key` is required for E2E rooms before boards can seal or open envelopes.
 * `link` is the URL the opponent can use to come back (nudges, share lines).
 */
export function useServerRoom(
  roomId: string,
  opts: { key: CryptoKey | null; link: string | null },
) {
  const [room, setRoom] = useState<ServerRoom>({ status: "loading" });
  const [live, setLive] = useState(false);
  const [present, setPresent] = useState<string[]>([]);
  const viewRef = useRef<ArcadeView | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const listeners = useRef(new Set<Listener>());
  const inflight = useRef<Promise<ArcadeView | null> | null>(null);

  const apply = useCallback((p: RoomProjection) => {
    const v = toView(p);
    const cur = viewRef.current;
    // never go backwards (a slow GET can land after a newer move response)
    if (cur && cur.roomId === v.roomId && cur.version > v.version) return cur;
    viewRef.current = v;
    setRoom({ status: "ready", view: v });
    return v;
  }, []);

  const refetch = useCallback((): Promise<ArcadeView | null> => {
    if (inflight.current) return inflight.current;
    const p = (async () => {
      const r = await api.get<RoomProjection>(`/api/rooms/${roomId}`, { auth: "token" });
      if (r.ok) return apply(r.data);
      if (!viewRef.current) setRoom({ status: "error", code: r.code, message: r.message });
      return null;
    })();
    inflight.current = p;
    void p.finally(() => {
      inflight.current = null;
    });
    return p;
  }, [roomId, apply]);

  // first load
  useEffect(() => {
    viewRef.current = null;
    void refetch();
  }, [refetch]);

  const yourSeat = room.status === "ready" ? room.view.yourSeat : null;
  const isRealtimeKind = room.status === "ready" && room.view.mode === "realtime";

  // live channel: state_changed → refetch; presence once on join; Tracking broadcasts to listeners
  useEffect(() => {
    if (yourSeat === null) return;
    const unsub = subscribe(
      "room",
      roomId,
      (event, payload) => {
        if (event === "state_changed") {
          const v = Number(payload.version);
          const cur = viewRef.current?.version ?? -1;
          if (!Number.isFinite(v) || v > cur || payload.status !== viewRef.current?.status)
            void refetch();
          return;
        }
        listeners.current.forEach((l) => l(event, payload));
      },
      (s) => setLive(s === "live"),
      {
        key: `seat${yourSeat}`,
        payload: { seat: yourSeat, ready: true },
        onSync: (keys) => setPresent(keys),
      },
      (ch) => {
        channelRef.current = ch;
        if (!ch) setLive(false);
      },
    );
    return unsub;
  }, [roomId, yourSeat, refetch]);

  // Realtime down → poll every 4 s (§17.2.15). Realtime rooms rely on the channel itself.
  useEffect(() => {
    if (live || yourSeat === null || isRealtimeKind) return;
    const t = setInterval(() => void refetch(), 4000);
    return () => clearInterval(t);
  }, [live, yourSeat, isRealtimeKind, refetch]);

  const send = useCallback(
    async (move: Move): Promise<MoveResult> => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const v = viewRef.current;
        if (!v) return { ok: false, code: "network", message: "" };
        const r = await api.post<RoomProjection>(`/api/rooms/${roomId}/move`, {
          version: v.version,
          move,
        });
        if (r.ok) {
          apply(r.data);
          return { ok: true };
        }
        if (r.code === "version_conflict") {
          const fresh = await refetch();
          if (!fresh || !stillLegal(fresh, move))
            return { ok: false, code: r.code, message: r.message, silent: true };
          continue;
        }
        if (r.code === "room_expired" || r.code === "illegal_move" || r.code === "not_your_turn")
          void refetch();
        return { ok: false, code: r.code, message: r.message };
      }
      return { ok: false, code: "version_conflict", message: "", silent: true };
    },
    [roomId, apply, refetch],
  );

  const key = opts.key;
  const seal = useCallback(
    async (phase: SealPhase, round: number, payload: unknown): Promise<MoveResult> => {
      const v = viewRef.current;
      if (!v || !key) return { ok: false, code: "no_key", message: "" };
      let env: Envelope;
      try {
        env = await encryptPayload(key, payload, {
          roomId: v.roomId,
          round,
          phase,
          seat: v.yourSeat,
        });
      } catch {
        return {
          ok: false,
          code: "payload_too_large",
          message: "That's too long to seal. Trim it a little.",
        };
      }
      return send({ type: "seal", phase, round, env });
    },
    [key, send],
  );

  const open = useCallback(
    async <T>(
      env: Envelope,
      phase: SealPhase,
      round: number,
      seat: Seat,
      schema: { parse(x: unknown): T },
    ): Promise<T> => {
      if (!key) throw new Error("no key");
      return decryptAs(key, env, { roomId, round, phase, seat }, schema);
    },
    [key, roomId],
  );

  const view = room.status === "ready" ? room.view : null;
  const partnerOnline = yourSeat !== null && present.includes(`seat${yourSeat === 0 ? 1 : 0}`);
  const locale = useMemo(() => viewerLocale(), []);

  const adapter = useMemo<GameAdapter | null>(() => {
    if (!view) return null;
    return {
      source: "server",
      view,
      locale,
      key,
      send,
      seal,
      open,
      link: opts.link,
      botLine: null,
      realtime: {
        live,
        partnerOnline,
        broadcast: (event, payload) => rtBroadcast(channelRef.current, event, payload),
        onMessage: (h) => {
          listeners.current.add(h);
          return () => {
            listeners.current.delete(h);
          };
        },
      },
    };
  }, [view, locale, key, send, seal, open, opts.link, live, partnerOnline]);

  return { room, adapter, refetch, live, partnerOnline };
}
