"use client";
// /g/[token] (§17.2.15) and /arcade?room=<id> ("by id" mode for rooms you're already in).
// 1. Read `#k=` and save it under roomKeys[roomId] immediately (before any redirect; FR-ENGINE-009).
// 2. Needs a session + Haunt; otherwise explain and send to /haunt/claim?next=/g/<token>.
// 3. GET the projection (members) or show the join screen; Join = POST /api/rooms/join {token}. By id:
//    POST /api/rooms/join {roomId}, which only works for existing members.
// 4. E2E rooms without a key on this device → CP-GAME-07.
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Lock } from "@/components/shared/icons";
import type { CostumeId, RoomJoinResponse, RoomKind, RoomProjection } from "@sd/contracts";
import { ROOM_KINDS } from "@sd/contracts";
import { importRoomKey } from "@sd/games";
import { CostumeAvatar, GameBox } from "@/components/objects";
import { ErrorState, PrimaryButton } from "@/components/shared";
import { api } from "@/lib/api";
import { saveRoomKey } from "@/lib/ghosts";
import { useMe } from "@/lib/hooks/useMe";
import { useFeatureT, useT } from "@/lib/i18n";
import { readFragment } from "@/lib/share";
import { gameName } from "./core";
import { RoomView } from "./RoomView";
import { useRoomKey, useServerRoom } from "./useServerRoom";
import { ARCADE_STRINGS } from "./strings";

type RoomLinkInfo = {
  roomId: string;
  kind: string;
  status: string;
  e2e: boolean;
  host: { handle: string; costumeId: string } | null;
};
export type GameRoomPageProps = { token: string; room: RoomLinkInfo | null } | { byId: string };

const noop = () => () => {};
function useOrigin(): string {
  return useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => process.env.NEXT_PUBLIC_SITE_URL ?? "",
  );
}
const isKind = (k: string): k is RoomKind => (ROOM_KINDS as readonly string[]).includes(k);

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8 lg:px-8">{children}</div>
  );
}

function Loading() {
  const ft = useFeatureT(ARCADE_STRINGS);
  return (
    <Shell>
      <p role="status" className="text-xl text-bone-dim">
        {ft("loading")}
      </p>
    </Shell>
  );
}

function Crumbled({ title, body }: { title?: string; body?: string }) {
  const ft = useFeatureT(ARCADE_STRINGS);
  return (
    <Shell>
      <ErrorState
        headingLevel={1}
        title={title ?? ft("crumbled")}
        body={body ?? ft("crumbledBody")}
        action={
          <Link href="/arcade" className="key key-lantern no-underline">
            {ft("toArcade")}
          </Link>
        }
      />
    </Shell>
  );
}

/** Missing key fragment on an E2E room (CP-GAME-07). */
function KeyMissing() {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  return (
    <Shell>
      <section
        role="alert"
        className="paper-card on-paper flex flex-col items-center gap-3 px-6 py-8 text-center"
        data-testid="key-missing"
      >
        <Lock aria-hidden="true" className="size-8 text-ink" />
        <h1 className="text-xl text-ink">{ft("keyLocked")}</h1>
        <p className="measure text-base text-ink-soft">{t("CP-GAME-07")}</p>
        <Link href="/arcade" className="ink-link text-ink">
          {ft("toArcade")}
        </Link>
      </section>
    </Shell>
  );
}

/** A member's live room. */
function LiveRoom({ roomId, e2e, linkBase }: { roomId: string; e2e: boolean; linkBase: string }) {
  const key = useRoomKey(roomId, e2e);
  const keyReady = !e2e || key.status === "ready";
  const link = e2e ? (key.status === "ready" ? `${linkBase}#k=${key.raw}` : null) : linkBase;
  const { room, adapter, refetch, live } = useServerRoom(roomId, {
    key: key.status === "ready" ? key.key : null,
    link,
  });
  const ft = useFeatureT(ARCADE_STRINGS);
  if (e2e && key.status === "missing") return <KeyMissing />;
  if (room.status === "error") {
    if (room.code === "not_room_member" || room.code === "not_found")
      return <Crumbled title={ft("notMember")} />;
    if (room.code === "room_expired") return <Crumbled title={ft("roomWorn")} />;
    return <Crumbled title={ft("errorGeneric")} body={room.message} />;
  }
  if (room.status === "loading" || !adapter || !keyReady) return <Loading />;
  return <RoomView adapter={adapter} live={live} onChanged={() => void refetch()} />;
}

type Gate =
  | { s: "loading" }
  | { s: "join" }
  | { s: "member"; roomId: string; e2e: boolean }
  | { s: "error"; title: string; body?: string };

export function GameRoomPage(props: GameRoomPageProps) {
  const { t } = useT();
  const ft = useFeatureT(ARCADE_STRINGS);
  const { me, loading } = useMe();
  const origin = useOrigin();
  const token = "token" in props ? props.token : null;
  const info = "token" in props ? props.room : null;
  const byId = "byId" in props ? props.byId : null;
  const roomId = info?.roomId ?? byId;
  const [fragmentSaved, setFragmentSaved] = useState(false);
  const [gate, setGate] = useState<Gate>({ s: "loading" });
  const [joining, setJoining] = useState(false);
  const hasHaunt = Boolean(me?.profile);

  // 1. the key travels only in the fragment: save it before anything else can navigate away
  useEffect(() => {
    let live = true;
    void (async () => {
      const k = readFragment("k");
      if (k && roomId) {
        try {
          await importRoomKey(k); // a valid 32-byte key only
          await saveRoomKey(roomId, k);
        } catch {
          /* a broken fragment is ignored; returning devices still have their stored key */
        }
      }
      if (live) setFragmentSaved(true);
    })();
    return () => {
      live = false;
    };
  }, [roomId]);

  // 3. member? GET has no side effects. By id, a non-member GET falls back to POST /api/rooms/join {roomId}, which
  //    only ever succeeds for existing members (decision #11); members never spend the join quota on a reopen.
  useEffect(() => {
    if (!fragmentSaved || loading || !hasHaunt || !roomId) return;
    let live = true;
    const done = (g: Gate) => {
      if (live) setGate(g);
    };
    const get = () => api.get<RoomProjection>(`/api/rooms/${roomId}`, { auth: "token" });
    void get().then(async (first) => {
      let r = first;
      if (!r.ok && r.code === "not_room_member" && byId) {
        const j = await api.post<RoomJoinResponse>("/api/rooms/join", { roomId: byId });
        if (!j.ok) {
          done(
            j.code === "not_found"
              ? { s: "error", title: ft("notMember") }
              : { s: "error", title: ft("errorGeneric"), body: j.message },
          );
          return;
        }
        r = await get();
      }
      if (r.ok) done({ s: "member", roomId: r.data.roomId, e2e: r.data.e2e });
      else if (r.code === "not_room_member")
        done(byId ? { s: "error", title: ft("notMember") } : { s: "join" });
      else if (r.code === "not_found")
        done({ s: "error", title: ft("crumbled"), body: ft("crumbledBody") });
      else done({ s: "error", title: ft("errorGeneric"), body: r.message });
    });
    return () => {
      live = false;
    };
  }, [fragmentSaved, loading, hasHaunt, roomId, byId, ft]);

  const join = async () => {
    if (!token) return;
    setJoining(true);
    const r = await api.post<RoomJoinResponse>("/api/rooms/join", { token });
    setJoining(false);
    if (r.ok) {
      setGate({ s: "member", roomId: r.data.roomId, e2e: info?.e2e ?? false });
      return;
    }
    if (r.code === "room_full") setGate({ s: "error", title: ft("roomFull") });
    else if (r.code === "own_room")
      setGate({ s: "error", title: ft("ownRoom"), body: ft("ownRoomBody") });
    else if (r.code === "room_expired")
      setGate({ s: "error", title: ft("roomWorn"), body: t("CP-ERR-02") });
    else if (r.code === "not_found")
      setGate({ s: "error", title: ft("crumbled"), body: ft("crumbledBody") });
    else if (r.code === "rate_limited") setGate({ s: "error", title: t("CP-ERR-05") });
    else setGate({ s: "error", title: ft("errorGeneric"), body: r.message });
  };

  if ("token" in props && !info) return <Crumbled />;
  if (!roomId) return <Crumbled />;
  const kind = info && isKind(info.kind) ? info.kind : null;
  const linkBase = token ? `${origin}/g/${token}` : `${origin}/arcade?room=${roomId}`;

  if (!fragmentSaved || loading) return <Loading />;

  // join screen pieces (also shown before a Haunt exists)
  const joinHeader = kind ? (
    <div className="flex flex-col items-center gap-3 text-center">
      {info?.host ? (
        <CostumeAvatar
          costumeId={info.host.costumeId as CostumeId}
          size={72}
          handle={info.host.handle}
        />
      ) : null}
      <h1 className="text-2xl text-bone">
        {info?.host
          ? ft("joinTitle", { handle: `@${info.host.handle}`, game: gameName(kind) })
          : ft("joinTitleAnon", { game: gameName(kind) })}
      </h1>
      <GameBox title={gameName(kind)} meta={ft("players")} className="pointer-events-none" />
      <p className="measure text-base text-bone">{ft(`rules_${kind}`)}</p>
    </div>
  ) : null;

  if (!hasHaunt) {
    if (info && info.status === "expired")
      return <Crumbled title={ft("roomWorn")} body={t("CP-ERR-02")} />;
    const next = token ? `/g/${token}` : `/arcade?room=${roomId}`;
    return (
      <Shell>
        {joinHeader}
        <section className="flex flex-col items-center gap-3 text-center">
          <p className="measure mx-auto text-base text-bone">{ft("needHauntJoin")}</p>
          <Link
            href={`/haunt/claim?next=${encodeURIComponent(next)}`}
            className="key key-lantern no-underline"
            data-testid="claim-haunt"
          >
            {ft("claimHaunt")}
          </Link>
        </section>
      </Shell>
    );
  }

  if (gate.s === "loading") return <Loading />;
  if (gate.s === "error")
    return <Crumbled title={gate.title} {...(gate.body ? { body: gate.body } : {})} />;
  if (gate.s === "member")
    return <LiveRoom roomId={gate.roomId} e2e={gate.e2e} linkBase={linkBase} />;

  // gate.s === "join"
  if (info && info.status === "expired")
    return <Crumbled title={ft("roomWorn")} body={t("CP-ERR-02")} />;
  if (info && (info.status === "finished" || info.status === "abandoned"))
    return <Crumbled title={ft("roomEnded")} />;
  if (info && info.status === "active") return <Crumbled title={ft("roomFull")} />;
  return (
    <Shell>
      {joinHeader}
      <div className="flex flex-col items-center gap-2">
        <PrimaryButton
          block
          busy={joining}
          onClick={() => void join()}
          data-testid="join-room"
          className="max-w-sm"
        >
          {ft("join")}
        </PrimaryButton>
        <p className="text-sm text-bone-dim">{ft("joinHint")}</p>
      </div>
    </Shell>
  );
}
